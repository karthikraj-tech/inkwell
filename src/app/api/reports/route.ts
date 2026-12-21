import mongoose from "mongoose";
import { jsonError, jsonSuccess } from "@/lib/api-response";
import { connectToDatabase } from "@/lib/db";
import {
  isDuplicateKeyError,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/posts";
import {
  assertTrustedOrigin,
  requireUser,
} from "@/lib/security";
import { CommentModel } from "@/models/comment.model";
import { PostModel } from "@/models/post.model";
import { ReportModel } from "@/models/report.model";
import { createReportSchema } from "@/schemas/extra.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/reports
 * Reports a visible published post or non-deleted comment.
 * Unique compound index enforces one report per user per target.
 */
export async function POST(request: Request): Promise<Response> {
  const originError = assertTrustedOrigin(request);
  if (originError) return originError;

  const authResult = await requireUser(request);
  if (!authResult.ok) return authResult.response;

  const bodyResult = await parseJsonBody(request);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = createReportSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, 400);
  }

  const { targetType, targetId, reason, details } = parsed.data;
  const targetObjectId = new mongoose.Types.ObjectId(targetId);

  await connectToDatabase();

  let postId: mongoose.Types.ObjectId;
  if (targetType === "POST") {
    const post = await PostModel.findOne(
      { _id: targetObjectId, status: "PUBLISHED", isHidden: { $ne: true } },
      { _id: 1 },
    ).lean();
    if (!post) {
      return jsonError(404, "NOT_FOUND", "Post not found.");
    }
    postId = post._id;
  } else {
    const comment = await CommentModel.findOne(
      { _id: targetObjectId, isDeleted: false, isHidden: false },
      { _id: 1, postId: 1 },
    ).lean();
    if (!comment) {
      return jsonError(404, "NOT_FOUND", "Comment not found.");
    }
    const parentPost = await PostModel.findOne(
      { _id: comment.postId, status: "PUBLISHED", isHidden: { $ne: true } },
      { _id: 1 },
    ).lean();
    if (!parentPost) {
      return jsonError(404, "NOT_FOUND", "Comment not found.");
    }
    postId = parentPost._id;
  }

  try {
    const created = await ReportModel.create({
      targetType,
      targetId: targetObjectId,
      postId,
      reporterId: new mongoose.Types.ObjectId(authResult.user.id),
      reason,
      details,
      status: "OPEN",
    });

    return jsonSuccess(
      {
        report: {
          id: created._id.toString(),
          targetType: created.targetType,
          targetId: created.targetId.toString(),
          reason: created.reason,
          status: created.status,
          createdAt: created.createdAt.toISOString(),
        },
      },
      201,
    );
  } catch (error: unknown) {
    if (isDuplicateKeyError(error)) {
      return jsonError(
        409,
        "ALREADY_REPORTED",
        "You have already reported this content.",
      );
    }
    throw error;
  }
}
