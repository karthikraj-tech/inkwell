import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { jsonError, jsonSuccess } from "@/lib/api-response";
import {
  type CommentThreadDTO,
  serializeComment,
} from "@/lib/comments";
import { connectToDatabase } from "@/lib/db";
import {
  lookupAuthorNames,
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
import { type CommentDocument, CommentModel } from "@/models/comment.model";
import { PostModel } from "@/models/post.model";
import {
  createCommentSchema,
  listCommentsQuerySchema,
} from "@/schemas/comment.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface GroupedReplyBucket {
  _id: mongoose.Types.ObjectId;
  total: number;
  replies: CommentDocument[];
}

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

  const { page, limit, replyLimit } = parsed.data;

  await connectToDatabase();

  const post = await PostModel.findById(postObjectId, {
    status: 1,
    authorId: 1,
  }).lean();

  if (!post || post.status !== "PUBLISHED") {
    return postNotFoundResponse();
  }

  const viewer = await getCurrentUser(request.headers);
  const canSeeHidden =
    viewer !== null &&
    (viewer.role === "ADMIN" || viewer.id === post.authorId.toString());

  const skip = (page - 1) * limit;
  const topLevelFilter = {
    postId: new mongoose.Types.ObjectId(postObjectId),
    parentId: null,
  };

  const [topLevelComments, total] = await Promise.all([
    CommentModel.find(topLevelFilter)
      .sort({ createdAt: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    CommentModel.countDocuments(topLevelFilter),
  ]);

  const replyBuckets = new Map<string, { replies: CommentDocument[]; total: number }>();

  if (topLevelComments.length > 0) {
    const parentIds = topLevelComments.map((comment) => comment._id);
    const grouped = await CommentModel.aggregate<GroupedReplyBucket>([
      {
        $match: {
          postId: new mongoose.Types.ObjectId(postObjectId),
          parentId: { $in: parentIds },
        },
      },
      { $sort: { createdAt: 1, _id: 1 } },
      {
        $group: {
          _id: "$parentId",
          total: { $sum: 1 },
          replies: { $push: "$$ROOT" },
        },
      },
      {
        $project: {
          total: 1,
          replies: { $slice: ["$replies", replyLimit] },
        },
      },
    ]);

    for (const bucket of grouped) {
      replyBuckets.set(bucket._id.toString(), {
        total: bucket.total,
        replies: bucket.replies,
      });
    }
  }

  const authorIds: mongoose.Types.ObjectId[] = [];
  for (const comment of topLevelComments) {
    if (!comment.isDeleted) {
      authorIds.push(comment.authorId);
    }
    const bucket = replyBuckets.get(comment._id.toString());
    if (bucket) {
      for (const reply of bucket.replies) {
        if (!reply.isDeleted) {
          authorIds.push(reply.authorId);
        }
      }
    }
  }

  const authorNames = await lookupAuthorNames(authorIds);

  const items: CommentThreadDTO[] = topLevelComments.map((comment) => {
    const bucket = replyBuckets.get(comment._id.toString());
    const replyDocs = bucket?.replies ?? [];
    const replyCount = bucket?.total ?? 0;

    return {
      ...serializeComment(comment, authorNames, { canSeeHidden }),
      replies: replyDocs.map((reply) =>
        serializeComment(reply, authorNames, { canSeeHidden }),
      ),
      replyCount,
      hasMoreReplies: replyCount > replyDocs.length,
    };
  });

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return jsonSuccess({
    items,
    page,
    limit,
    replyLimit,
    total,
    totalPages,
  });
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

  const rateLimit = checkRateLimit(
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
  }).lean();

  if (!post || post.status !== "PUBLISHED") {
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
