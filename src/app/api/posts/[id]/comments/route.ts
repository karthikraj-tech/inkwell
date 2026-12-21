import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { jsonError, jsonSuccess } from "@/lib/api-response";
import {
  queryPostComments,
  serializeComment,
} from "@/lib/comments";
import { connectToDatabase } from "@/lib/db";
import {
  parseJsonBody,
  postNotFoundResponse,
  validationErrorResponse,
} from "@/lib/posts";
import {
  COMMENT_CREATE_RATE_LIMIT,
  checkRateLimit,
} from "@/lib/rate-limit";
import {
  assertTrustedOrigin,
  getCurrentUser,
  parseObjectId,
  requireUser,
} from "@/lib/security";
import { CommentModel } from "@/models/comment.model";
import { PostModel } from "@/models/post.model";
import {
  createCommentSchema,
  listCommentsQuerySchema,
} from "@/schemas/comment.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/posts/[id]/comments
 * Lists paginated top-level comments and a bounded slice of replies for a PUBLISHED post.
 * Hidden and deleted text is never sent to unauthorized viewers.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  const postObjectId = parseObjectId(id);
  if (!postObjectId) {
    return jsonError(400, "INVALID_ID", "Invalid post ID.");
  }

  const url = new URL(request.url);
  const rawQuery: Record<string, string> = {};
  for (const [key, value] of url.searchParams.entries()) {
    rawQuery[key] = value;
  }

  const parsed = listCommentsQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, 400);
  }

  const viewer = await getCurrentUser(request.headers);
  const result = await queryPostComments(postObjectId, viewer, parsed.data);

  if (!result) {
    return postNotFoundResponse();
  }

  return jsonSuccess(result);
}

/**
 * POST /api/posts/[id]/comments
 * Creates a top-level comment or a 1-level reply on a PUBLISHED post.
 * Rate-limited per authenticated user on the server.
 */
export async function POST(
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

  const rateLimit = await checkRateLimit(
    `comment:create:${authResult.user.id}`,
    COMMENT_CREATE_RATE_LIMIT,
  );
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: {
          code: "RATE_LIMITED",
          message: "Too many comments. Please wait before posting again.",
        },
      },
      {
        status: 429,
        headers: {
          "Retry-After": rateLimit.retryAfterSeconds.toString(),
        },
      },
    );
  }

  const { id } = await params;
  const postObjectId = parseObjectId(id);
  if (!postObjectId) {
    return jsonError(400, "INVALID_ID", "Invalid post ID.");
  }

  const bodyResult = await parseJsonBody(request);
  if (!bodyResult.ok) {
    return bodyResult.response;
  }

  const parsed = createCommentSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, 400);
  }

  await connectToDatabase();

  const post = await PostModel.findById(postObjectId, {
    status: 1,
    isHidden: 1,
  }).lean();

  if (!post || post.status !== "PUBLISHED" || post.isHidden) {
    return postNotFoundResponse();
  }

  let parentObjectId: mongoose.Types.ObjectId | null = null;
  if (parsed.data.parentId !== null) {
    parentObjectId = new mongoose.Types.ObjectId(parsed.data.parentId);
    const parent = await CommentModel.findById(parentObjectId).lean();
    if (!parent) {
      return jsonError(404, "NOT_FOUND", "Parent comment not found.");
    }
    if (parent.postId.toString() !== postObjectId.toString()) {
      return jsonError(
        400,
        "INVALID_PARENT",
        "Parent comment must belong to the same post.",
      );
    }
    if (parent.parentId !== null) {
      return jsonError(
        400,
        "INVALID_PARENT",
        "Replies can only be one level deep.",
      );
    }
    if (parent.isDeleted) {
      return jsonError(
        409,
        "CONFLICT",
        "Cannot reply to a deleted comment.",
      );
    }
    if (parent.isHidden) {
      return jsonError(
        409,
        "CONFLICT",
        "Cannot reply to a hidden comment.",
      );
    }
  }

  const created = await CommentModel.create({
    postId: new mongoose.Types.ObjectId(postObjectId),
    authorId: new mongoose.Types.ObjectId(authResult.user.id),
    parentId: parentObjectId,
    content: parsed.data.content,
    isEdited: false,
    isHidden: false,
    isDeleted: false,
  });

  const authorNames = new Map([[authResult.user.id, authResult.user.name]]);
  return jsonSuccess(
    {
      comment: serializeComment(created, authorNames, { canSeeHidden: true }),
    },
    201,
  );
}
