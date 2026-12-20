import mongoose from "mongoose";
import { jsonError, jsonSuccess } from "@/lib/api-response";
import { connectToDatabase, getMongoClient } from "@/lib/db";
import {
  parseJsonBody,
  postNotFoundResponse,
  validationErrorResponse,
} from "@/lib/posts";
import {
  assertTrustedOrigin,
  parseObjectId,
  requireAdmin,
} from "@/lib/security";
import { ModerationLogModel } from "@/models/moderation-log.model";
import { PostModel } from "@/models/post.model";
import { adminPostVisibilitySchema } from "@/schemas/extra.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * PATCH /api/admin/posts/[id]/visibility
 * Admin-only endpoint to hide or restore a post directly and record a moderation log entry.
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
  const postObjectId = parseObjectId(id);
  if (!postObjectId) {
    return jsonError(400, "INVALID_ID", "Invalid post ID.");
  }

  const bodyResult = await parseJsonBody(request);
  if (!bodyResult.ok) return bodyResult.response;

  const parsed = adminPostVisibilitySchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, 400);
  }

  await connectToDatabase();
  const targetPostId = new mongoose.Types.ObjectId(postObjectId);
  const adminObjectId = new mongoose.Types.ObjectId(authResult.user.id);
  const { isHidden, note } = parsed.data;

  const client = await getMongoClient();
  const session = client.startSession();
  let found = false;

  try {
    await session.withTransaction(async () => {
      const updated = await PostModel.findByIdAndUpdate(
        targetPostId,
        {
          $set: {
            isHidden,
            hiddenBy: isHidden ? adminObjectId : null,
            hiddenAt: isHidden ? new Date() : null,
          },
        },
        { session, returnDocument: "after" },
      ).lean();

      if (!updated) {
        found = false;
        return;
      }

      found = true;
      await ModerationLogModel.create(
        [
          {
            actorId: adminObjectId,
            action: isHidden ? "HIDE_POST" : "RESTORE_POST",
            targetType: "POST",
            targetId: targetPostId,
            reportId: null,
            note,
          },
        ],
        { session },
      );
    });
  } finally {
    await session.endSession();
  }

  if (!found) {
    return postNotFoundResponse();
  }

  return jsonSuccess({
    ok: true,
    id: targetPostId.toString(),
    isHidden,
  });
}
