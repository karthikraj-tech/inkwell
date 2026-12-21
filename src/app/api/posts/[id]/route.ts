import mongoose from "mongoose";
import { jsonError, jsonSuccess } from "@/lib/api-response";
import { connectToDatabase, getMongoClient } from "@/lib/db";
import { deriveExcerptFromMarkdown } from "@/lib/markdown";
import {
  getPostForViewerById,
  isSlugDuplicateError,
  parseJsonBody,
  postNotFoundResponse,
  serializePostDetail,
  validationErrorResponse,
} from "@/lib/posts";
import {
  assertTrustedOrigin,
  getCurrentUser,
  parseObjectId,
  requireUser,
} from "@/lib/security";
import { buildUniqueSlug, slugifyTitle } from "@/lib/slug";
import { BookmarkModel } from "@/models/bookmark.model";
import { CommentModel } from "@/models/comment.model";
import { LikeModel } from "@/models/like.model";
import { PostModel } from "@/models/post.model";
import { ReportModel } from "@/models/report.model";
import { updatePostSchema } from "@/schemas/post.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SLUG_ATTEMPTS = 8;

/**
 * GET /api/posts/[id]
 * Fetches a single post by ObjectId. Published posts are public; drafts are visible
 * only to their author (others receive 404).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  const objectId = parseObjectId(id);
  if (!objectId) {
    return jsonError(400, "INVALID_ID", "Invalid post ID.");
  }

  const viewer = await getCurrentUser(request.headers);
  const post = await getPostForViewerById(objectId, viewer);
  if (!post) {
    return postNotFoundResponse();
  }

  return jsonSuccess({ post });
}

/**
 * PATCH /api/posts/[id]
 * Author-only update (including publish and unpublish) with atomic version check.
 * Published slugs stay unchanged when the title changes.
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
  const objectId = parseObjectId(id);
  if (!objectId) {
    return jsonError(400, "INVALID_ID", "Invalid post ID.");
  }

  const bodyResult = await parseJsonBody(request);
  if (!bodyResult.ok) {
    return bodyResult.response;
  }

  const parsed = updatePostSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, 400);
  }

  await connectToDatabase();

  const existing = await PostModel.findById(objectId).lean();
  if (!existing) {
    return postNotFoundResponse();
  }

  if (existing.authorId.toString() !== authResult.user.id) {
    // Hide draft and Admin-hidden post existence from non-moderators; return 403 for published posts.
    if (
      existing.status === "DRAFT" ||
      (existing.isHidden && authResult.user.role !== "ADMIN")
    ) {
      return postNotFoundResponse();
    }
    return jsonError(
      403,
      "FORBIDDEN",
      "Only the post author can edit this post.",
    );
  }

  const input = parsed.data;
  const baseUpdate: Record<string, unknown> = {};

  if (input.title !== undefined) {
    baseUpdate.title = input.title;
  }
  if (input.content !== undefined) {
    baseUpdate.content = input.content;
  }
  if (input.excerpt !== undefined) {
    const effectiveContent = input.content ?? existing.content;
    const effectiveTitle = input.title ?? existing.title;
    baseUpdate.excerpt =
      input.excerpt.length > 0
        ? input.excerpt
        : deriveExcerptFromMarkdown(effectiveContent) || effectiveTitle;
  }
  if (input.coverImageUrl !== undefined) {
    baseUpdate.coverImageUrl = input.coverImageUrl;
  }
  if (input.tags !== undefined) {
    baseUpdate.tags = input.tags;
  }
  if (input.status !== undefined) {
    baseUpdate.status = input.status;
    if (input.status === "PUBLISHED" && !existing.publishedAt) {
      baseUpdate.publishedAt = new Date();
    }
  }

  const shouldRegenerateSlug =
    existing.status === "DRAFT" &&
    existing.publishedAt === null &&
    input.title !== undefined &&
    input.title !== existing.title;

  const baseSlug = shouldRegenerateSlug ? slugifyTitle(input.title!) : existing.slug;
  const maxAttempts = shouldRegenerateSlug ? MAX_SLUG_ATTEMPTS : 1;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const updateFields = shouldRegenerateSlug
      ? { ...baseUpdate, slug: buildUniqueSlug(baseSlug, attempt) }
      : baseUpdate;

    try {
      const updated = await PostModel.findOneAndUpdate(
        {
          _id: new mongoose.Types.ObjectId(objectId),
          authorId: new mongoose.Types.ObjectId(authResult.user.id),
          version: input.version,
        },
        {
          $set: updateFields,
          $inc: { version: 1 },
        },
        {
          returnDocument: "after",
          runValidators: true,
        },
      ).lean();

      if (!updated) {
        const stillExists = await PostModel.exists({ _id: objectId });
        if (!stillExists) {
          return postNotFoundResponse();
        }
        return jsonError(
          409,
          "CONFLICT",
          "Post version is stale. Refresh the post and try again.",
        );
      }

      const authorNames = new Map([[authResult.user.id, authResult.user.name]]);
      return jsonSuccess({ post: serializePostDetail(updated, authorNames) });
    } catch (error: unknown) {
      if (
        shouldRegenerateSlug &&
        isSlugDuplicateError(error) &&
        attempt < maxAttempts - 1
      ) {
        continue;
      }
      if (isSlugDuplicateError(error)) {
        return jsonError(
          409,
          "CONFLICT",
          "Could not generate a unique slug. Please try again.",
        );
      }
      throw error;
    }
  }

  return jsonError(
    409,
    "CONFLICT",
    "Could not update post due to a conflict. Please try again.",
  );
}

/**
 * DELETE /api/posts/[id]
 * Deletes a post and its comments inside a MongoDB transaction.
 * Allowed for the post author or an ADMIN.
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
  const objectId = parseObjectId(id);
  if (!objectId) {
    return jsonError(400, "INVALID_ID", "Invalid post ID.");
  }

  await connectToDatabase();

  const existing = await PostModel.findById(objectId).lean();
  if (!existing) {
    return postNotFoundResponse();
  }

  const isAuthor = existing.authorId.toString() === authResult.user.id;
  const isAdmin = authResult.user.role === "ADMIN";
  if (!isAuthor && !isAdmin) {
    if (existing.status === "DRAFT" || existing.isHidden) {
      return postNotFoundResponse();
    }
    return jsonError(
      403,
      "FORBIDDEN",
      "Only the post author or an Admin can delete this post.",
    );
  }

  const client = await getMongoClient();
  const session = client.startSession();
  let deleted = false;

  try {
    await session.withTransaction(async () => {
      const postResult = await PostModel.deleteOne(
        { _id: new mongoose.Types.ObjectId(objectId) },
        { session },
      );
      if (postResult.deletedCount === 0) {
        deleted = false;
        return;
      }
      deleted = true;
      const targetPostId = new mongoose.Types.ObjectId(objectId);
      await CommentModel.deleteMany({ postId: targetPostId }, { session });
      await LikeModel.deleteMany({ postId: targetPostId }, { session });
      await BookmarkModel.deleteMany({ postId: targetPostId }, { session });
      await ReportModel.deleteMany({ postId: targetPostId }, { session });
    });
  } finally {
    await session.endSession();
  }

  if (!deleted) {
    return postNotFoundResponse();
  }

  return jsonSuccess({
    deleted: true,
    id: objectId.toString(),
  });
}
