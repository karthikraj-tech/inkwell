import mongoose from "mongoose";
import { jsonError, jsonSuccess } from "@/lib/api-response";
import { connectToDatabase, getMongoClient } from "@/lib/db";
import { parseJsonBody, validationErrorResponse } from "@/lib/posts";
import {
  assertTrustedOrigin,
  parseObjectId,
  requireAdmin,
} from "@/lib/security";
import { CommentModel } from "@/models/comment.model";
import {
  type ModerationAction,
  ModerationLogModel,
} from "@/models/moderation-log.model";
import { PostModel } from "@/models/post.model";
import { ReportModel } from "@/models/report.model";
import { adminResolveReportSchema } from "@/schemas/extra.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * PATCH /api/admin/reports/[id]
 * Admin-only moderation action: HIDE_CONTENT, RESTORE_CONTENT, or DISMISS.
 * Updates target visibility, resolves/dismisses report, and writes an audit log in a transaction.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const originError = assertTrustedOrigin(request);
  if (originError) return originError;

  const authResult = await requireAdmin(request);
  if (!authResult.ok) return authResult.response;

  const { id } = await params;
  const reportObjectId = parseObjectId(id);
  if (!reportObjectId) {
    return jsonError(400, "INVALID_ID", "Invalid report ID.");
  }

  const bodyResult = await parseJsonBody(request);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = adminResolveReportSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, 400);
  }

  await connectToDatabase();

  const client = await getMongoClient();
  const session = client.startSession();
  const adminObjectId = new mongoose.Types.ObjectId(authResult.user.id);
  let reportMissing = false;
  let updatedStatus: string = "";

  try {
    await session.withTransaction(async () => {
      const report = await ReportModel.findById(reportObjectId)
        .session(session)
        .lean();

      if (!report) {
        reportMissing = true;
        return;
      }

      const now = new Date();
      let logAction: ModerationAction;
      let logTargetType: "POST" | "COMMENT" | "REPORT";
      let logTargetId: mongoose.Types.ObjectId;

      if (parsed.data.action === "DISMISS") {
        updatedStatus = "DISMISSED";
        logAction = "DISMISS_REPORT";
        logTargetType = "REPORT";
        logTargetId = report._id;
      } else {
        const shouldHide = parsed.data.action === "HIDE_CONTENT";
        updatedStatus = "RESOLVED";
        logTargetType = report.targetType;
        logTargetId = report.targetId;

        if (report.targetType === "POST") {
          logAction = shouldHide ? "HIDE_POST" : "RESTORE_POST";
          await PostModel.updateOne(
            { _id: report.targetId },
            {
              $set: {
                isHidden: shouldHide,
                hiddenBy: shouldHide ? adminObjectId : null,
                hiddenAt: shouldHide ? now : null,
              },
            },
            { session },
          );
        } else {
          logAction = shouldHide ? "HIDE_COMMENT" : "RESTORE_COMMENT";
          await CommentModel.updateOne(
            { _id: report.targetId, isDeleted: false },
            {
              $set: {
                isHidden: shouldHide,
                hiddenBy: shouldHide ? adminObjectId : null,
                hiddenByRole: shouldHide ? "ADMIN" : null,
                hiddenAt: shouldHide ? now : null,
              },
            },
            { session },
          );
        }
      }

      await ReportModel.updateOne(
        { _id: report._id },
        {
          $set: {
            status: updatedStatus,
            reviewedBy: adminObjectId,
            reviewedAt: now,
          },
        },
        { session },
      );

      await ModerationLogModel.create(
        [
          {
            actorId: adminObjectId,
            action: logAction,
            targetType: logTargetType,
            targetId: logTargetId,
            reportId: report._id,
            note: parsed.data.note,
          },
        ],
        { session },
      );
    });
  } finally {
    await session.endSession();
  }

  if (reportMissing) {
    return jsonError(404, "NOT_FOUND", "Report not found.");
  }

  return jsonSuccess({
    ok: true,
    id: reportObjectId.toString(),
    status: updatedStatus,
  });
}
