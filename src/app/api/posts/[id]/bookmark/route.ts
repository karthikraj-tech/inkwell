import mongoose from "mongoose";
import { jsonError, jsonSuccess } from "@/lib/api-response";
import { connectToDatabase } from "@/lib/db";
import {
  isDuplicateKeyError,
  postNotFoundResponse,
} from "@/lib/posts";
import {
  assertTrustedOrigin,
  parseObjectId,
  requireUser,
} from "@/lib/security";
import { BookmarkModel } from "@/models/bookmark.model";
import { PostModel } from "@/models/post.model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function ensureVisiblePublishedPost(postObjectId: mongoose.Types.ObjectId) {
  return PostModel.exists({
    _id: postObjectId,
    status: "PUBLISHED",
    isHidden: { $ne: true },
  });
}

/**
 * PUT /api/posts/[id]/bookmark
 * Idempotently bookmarks a visible published post for the signed-in user.
 */
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const originError = assertTrustedOrigin(request);
  if (originError) return originError;

  const authResult = await requireUser(request);
  if (!authResult.ok) return authResult.response;

  const { id } = await params;
  const postObjectId = parseObjectId(id);
  if (!postObjectId) {
    return jsonError(400, "INVALID_ID", "Invalid post ID.");
  }

  await connectToDatabase();
  const targetPostId = new mongoose.Types.ObjectId(postObjectId);
  if (!(await ensureVisiblePublishedPost(targetPostId))) {
    return postNotFoundResponse();
  }

  const userObjectId = new mongoose.Types.ObjectId(authResult.user.id);
  try {
    await BookmarkModel.updateOne(
      { userId: userObjectId, postId: targetPostId },
      { $setOnInsert: { userId: userObjectId, postId: targetPostId } },
      { upsert: true },
    );
  } catch (error: unknown) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }
  }

  return jsonSuccess({ bookmarked: true });
}

/**
 * DELETE /api/posts/[id]/bookmark
 * Idempotently removes a bookmark for the signed-in user.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const originError = assertTrustedOrigin(request);
  if (originError) return originError;

  const authResult = await requireUser(request);
  if (!authResult.ok) return authResult.response;

  const { id } = await params;
  const postObjectId = parseObjectId(id);
  if (!postObjectId) {
    return jsonError(400, "INVALID_ID", "Invalid post ID.");
  }

  await connectToDatabase();
  const targetPostId = new mongoose.Types.ObjectId(postObjectId);
  if (!(await ensureVisiblePublishedPost(targetPostId))) {
    return postNotFoundResponse();
  }

  const userObjectId = new mongoose.Types.ObjectId(authResult.user.id);
  await BookmarkModel.deleteOne({ userId: userObjectId, postId: targetPostId });

  return jsonSuccess({ bookmarked: false });
}
