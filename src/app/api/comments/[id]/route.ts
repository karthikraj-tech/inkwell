import mongoose from "mongoose";
import { jsonError, jsonSuccess } from "@/lib/api-response";
import {
  commentNotFoundResponse,
  serializeComment,
} from "@/lib/comments";
import { connectToDatabase, getMongoClient } from "@/lib/db";
import {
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
import { ReportModel } from "@/models/report.model";
import { updateCommentSchema } from "@/schemas/comment.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * PATCH /api/comments/[id]
 * Edits a comment's text and marks isEdited = true.
 * Allowed ONLY for the comment author (not the post author or Admin).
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

  const parsed = updateCommentSchema.safeParse(bodyResult.data);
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
  }).lean();
  if (!post || post.status !== "PUBLISHED" || post.isHidden) {
    return commentNotFoundResponse();
  }

  if (existing.authorId.toString() !== authResult.user.id) {
    return jsonError(
      403,
      "FORBIDDEN",
      "Only the comment author can edit this comment.",
    );
  }

  if (existing.isDeleted) {
    return jsonError(409, "CONFLICT", "Deleted comments cannot be edited.");
  }

  if (existing.isHidden) {
    return jsonError(409, "CONFLICT", "Hidden comments cannot be edited.");
  }

  const updated = await CommentModel.findOneAndUpdate(
    {
      _id: new mongoose.Types.ObjectId(commentObjectId),
      authorId: new mongoose.Types.ObjectId(authResult.user.id),
      isDeleted: false,
      isHidden: false,
    },
    {
      $set: {
        content: parsed.data.content,
        isEdited: true,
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

  const authorNames = new Map([[authResult.user.id, authResult.user.name]]);
  return jsonSuccess({
    comment: serializeComment(updated, authorNames, { canSeeHidden: false }),
  });
}

/**
 * DELETE /api/comments/[id]
 * Deletes a comment inside a MongoDB transaction.
 * Allowed ONLY for the comment author.
 * If the comment has replies, its text is wiped and replaced with a deleted placeholder.
 */
export async function DELETE(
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

  await connectToDatabase();

  const existing = await CommentModel.findById(commentObjectId).lean();
  if (!existing) {
    return commentNotFoundResponse();
  }

  if (existing.authorId.toString() !== authResult.user.id) {
    const post = await PostModel.findById(existing.postId, {
      status: 1,
      isHidden: 1,
    }).lean();
    if (!post || post.status !== "PUBLISHED" || post.isHidden) {
      return commentNotFoundResponse();
    }
    return jsonError(
      403,
      "FORBIDDEN",
      "Only the comment author can delete this comment.",
    );
  }

  const client = await getMongoClient();
  const session = client.startSession();
  let placeholder = false;
  let found = true;

  try {
    await session.withTransaction(async () => {
      const current = await CommentModel.findById(commentObjectId)
        .session(session)
        .lean();

      if (!current) {
        found = false;
        return;
      }

      if (current.isDeleted) {
        placeholder = true;
        return;
      }

      const hasReplies = await CommentModel.exists({
        parentId: new mongoose.Types.ObjectId(commentObjectId),
      }).session(session);

      if (hasReplies) {
        await CommentModel.updateOne(
          { _id: new mongoose.Types.ObjectId(commentObjectId) },
          {
            $set: {
              content: "",
              isDeleted: true,
              deletedAt: new Date(),
              isHidden: false,
              hiddenBy: null,
              hiddenByRole: null,
              hiddenAt: null,
            },
          },
          { session },
        );
        placeholder = true;
        return;
      }

      await CommentModel.deleteOne(
        { _id: new mongoose.Types.ObjectId(commentObjectId) },
        { session },
      );
      await ReportModel.deleteMany(
        {
          targetType: "COMMENT",
          targetId: new mongoose.Types.ObjectId(commentObjectId),
        },
        { session },
      );
      placeholder = false;

      // Clean up orphaned [deleted] parent if this was its last remaining reply.
      if (current.parentId) {
        const parent = await CommentModel.findById(current.parentId, {
          isDeleted: 1,
        })
          .session(session)
          .lean();

        if (parent?.isDeleted) {
          const remainingReplies = await CommentModel.exists({
            parentId: current.parentId,
          }).session(session);
          if (!remainingReplies) {
            await CommentModel.deleteOne({ _id: current.parentId }, { session });
            await ReportModel.deleteMany(
              { targetType: "COMMENT", targetId: current.parentId },
              { session },
            );
          }
        }
      }
    });
  } finally {
    await session.endSession();
  }

  if (!found) {
    return commentNotFoundResponse();
  }

  return jsonSuccess({
    deleted: true,
    placeholder,
    id: commentObjectId.toString(),
  });
}
