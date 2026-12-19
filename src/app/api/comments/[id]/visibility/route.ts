import mongoose from "mongoose";
import { jsonError, jsonSuccess } from "@/lib/api-response";
import {
  commentNotFoundResponse,
  serializeComment,
} from "@/lib/comments";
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
import { PostModel } from "@/models/post.model";
import { updateCommentVisibilitySchema } from "@/schemas/comment.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * PATCH /api/comments/[id]/visibility
 * Hides or unhides a comment. Allowed for the post author or an Admin.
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
    authorId: 1,
  }).lean();
  if (!post) {
    return commentNotFoundResponse();
  }

  const isPostAuthor = post.authorId.toString() === authResult.user.id;
  const isAdmin = authResult.user.role === "ADMIN";

  if (post.status !== "PUBLISHED") {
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
  const updated = await CommentModel.findOneAndUpdate(
    {
      _id: new mongoose.Types.ObjectId(commentObjectId),
      isDeleted: false,
    },
    {
      $set: {
        isHidden,
        hiddenBy: isHidden ? new mongoose.Types.ObjectId(authResult.user.id) : null,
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

  const authorNames = await lookupAuthorNames([updated.authorId]);
  return jsonSuccess({
    comment: serializeComment(updated, authorNames, { canSeeHidden: true }),
  });
}
