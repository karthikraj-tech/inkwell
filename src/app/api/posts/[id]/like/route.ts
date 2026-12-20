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
import { LikeModel } from "@/models/like.model";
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
 * PUT /api/posts/[id]/like
 * Idempotently likes a visible published post. Repeating is safe.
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
    await LikeModel.updateOne(
      { postId: targetPostId, userId: userObjectId },
      { $setOnInsert: { postId: targetPostId, userId: userObjectId } },
      { upsert: true },
    );
  } catch (error: unknown) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }
  }

  const likeCount = await LikeModel.countDocuments({ postId: targetPostId });
  return jsonSuccess({ liked: true, likeCount });
}

/**
 * DELETE /api/posts/[id]/like
 * Idempotently removes the current user's like. Repeating is safe.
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
  await LikeModel.deleteOne({ postId: targetPostId, userId: userObjectId });

  const likeCount = await LikeModel.countDocuments({ postId: targetPostId });
  return jsonSuccess({ liked: false, likeCount });
}
