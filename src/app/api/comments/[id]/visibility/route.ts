import mongoose from "mongoose";
import { jsonError, jsonSuccess } from "@/lib/api-response";
import { commentNotFoundResponse, serializeComment } from "@/lib/comments";
import { connectToDatabase } from "@/lib/db";
import {
  lookupAuthorNames,
  parseJsonBody,
  validationErrorResponse,
} from "@/lib/posts";
import {
  assertTrustedOrigin,
  parseObjectId,
  requireUser,
} from "@/lib/security";
import { CommentModel } from "@/models/comment.model";
import { ModerationLogModel } from "@/models/moderation-log.model";
import { PostModel } from "@/models/post.model";
import { updateCommentVisibilitySchema } from "@/schemas/comment.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * PATCH /api/comments/[id]/visibility
 * Hides or unhides a comment. Allowed for the post author or an Admin.
 * A post author CANNOT unhide a comment that was hidden by an Admin.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const originError = assertTrustedOrigin(request);
  if (originError) {
    return originError;
  }

  const authResult = await requireUser(request);
  if (!authResult.ok) {
    return authResult.response;
  }

  const { id } = await params;
  const commentObjectId = parseObjectId(id);
  if (!commentObjectId) {
    return jsonError(400, "INVALID_ID", "Invalid comment ID.");
  }

  const bodyResult = await parseJsonBody(request);
  if (!bodyResult.ok) {
    return bodyResult.response;
  }

  const parsed = updateCommentVisibilitySchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, 400);
  }

  await connectToDatabase();

  const existing = await CommentModel.findById(commentObjectId).lean();
  if (!existing) {
    return commentNotFoundResponse();
  }

  const post = await PostModel.findById(existing.postId, {
    status: 1,
    isHidden: 1,
    authorId: 1,
  }).lean();
  if (!post || post.status !== "PUBLISHED") {
    return commentNotFoundResponse();
  }

  const isPostAuthor = post.authorId.toString() === authResult.user.id;
  const isAdmin = authResult.user.role === "ADMIN";

  if (post.isHidden && !isAdmin) {
    return commentNotFoundResponse();
  }

  if (!isPostAuthor && !isAdmin) {
    return jsonError(
      403,
      "FORBIDDEN",
      "Only the post author or an Admin can hide or unhide comments.",
    );
  }

  if (existing.isDeleted) {
    return jsonError(
      409,
      "CONFLICT",
      "Deleted comments cannot be hidden or unhidden.",
    );
  }

  const isHidden = parsed.data.isHidden;

  // Enforce Admin precedence: a post author cannot unhide a comment hidden by an Admin.
  if (
    existing.isHidden &&
    !isHidden &&
    existing.hiddenByRole === "ADMIN" &&
    !isAdmin
  ) {
    return jsonError(
      403,
      "FORBIDDEN",
      "Only an Admin can restore a comment hidden by an Admin.",
    );
  }

  const nextHiddenByRole = isHidden
    ? isAdmin
      ? "ADMIN"
      : "AUTHOR"
    : null;

  const updated = await CommentModel.findOneAndUpdate(
    {
      _id: new mongoose.Types.ObjectId(commentObjectId),
      isDeleted: false,
    },
    {
      $set: {
        isHidden,
        hiddenBy: isHidden ? new mongoose.Types.ObjectId(authResult.user.id) : null,
        hiddenByRole: nextHiddenByRole,
        hiddenAt: isHidden ? new Date() : null,
      },
    },
    {
      returnDocument: "after",
      runValidators: true,
    },
  ).lean();

  if (!updated) {
    return jsonError(
      409,
      "CONFLICT",
      "Comment could not be updated. Refresh and try again.",
    );
  }

  if (isAdmin) {
    await ModerationLogModel.create({
      actorId: new mongoose.Types.ObjectId(authResult.user.id),
      action: isHidden ? "HIDE_COMMENT" : "RESTORE_COMMENT",
      targetType: "COMMENT",
      targetId: new mongoose.Types.ObjectId(commentObjectId),
      reportId: null,
      note: "",
    });
  }

  const authorNames = await lookupAuthorNames([updated.authorId]);
  return jsonSuccess({
    comment: serializeComment(updated, authorNames, { canSeeHidden: true }),
  });
}
