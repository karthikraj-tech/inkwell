import type { ObjectId } from "mongodb";
import mongoose from "mongoose";
import { jsonError } from "@/lib/api-response";
import { connectToDatabase } from "@/lib/db";
import { lookupAuthorNames } from "@/lib/posts";
import type { AuthenticatedUser } from "@/lib/security";
import { type CommentDocument, CommentModel } from "@/models/comment.model";
import { PostModel } from "@/models/post.model";

export const DELETED_COMMENT_PLACEHOLDER = "[Comment deleted]";
export const HIDDEN_COMMENT_PLACEHOLDER = "[Comment hidden]";

export interface CommentAuthorSummary {
  id: string;
  name: string;
}

export interface CommentDTO {
  id: string;
  postId: string;
  parentId: string | null;
  author: CommentAuthorSummary | null;
  content: string | null;
  placeholder: string | null;
  isEdited: boolean;
  isHidden: boolean;
  hiddenByRole: "AUTHOR" | "ADMIN" | null;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CommentThreadDTO extends CommentDTO {
  replies: CommentDTO[];
  replyCount: number;
  hasMoreReplies: boolean;
}

export interface PaginatedCommentsResult {
  items: CommentThreadDTO[];
  page: number;
  limit: number;
  replyLimit: number;
  total: number;
  totalPages: number;
}

interface GroupedReplyBucket {
  _id: mongoose.Types.ObjectId;
  total: number;
  replies: CommentDocument[];
}

type CommentLike = {
  _id: mongoose.Types.ObjectId;
  postId: mongoose.Types.ObjectId;
  authorId: mongoose.Types.ObjectId;
  parentId?: mongoose.Types.ObjectId | null;
  content: string;
  isEdited: boolean;
  isHidden: boolean;
  hiddenByRole?: "AUTHOR" | "ADMIN" | null;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Serializes a comment while guaranteeing deleted or hidden text is never leaked
 * to unauthorized viewers.
 */
export function serializeComment(
  comment: CommentLike | CommentDocument,
  authorNames: Map<string, string>,
  options: { canSeeHidden: boolean },
): CommentDTO {
  const base = {
    id: comment._id.toString(),
    postId: comment.postId.toString(),
    parentId: comment.parentId ? comment.parentId.toString() : null,
    isEdited: comment.isDeleted ? false : comment.isEdited,
    isHidden: comment.isHidden,
    hiddenByRole: comment.isHidden ? (comment.hiddenByRole ?? null) : null,
    isDeleted: comment.isDeleted,
    createdAt: comment.createdAt.toISOString(),
    updatedAt: comment.updatedAt.toISOString(),
  };

  if (comment.isDeleted) {
    return {
      ...base,
      author: null,
      content: null,
      placeholder: DELETED_COMMENT_PLACEHOLDER,
    };
  }

  const authorIdStr = comment.authorId.toString();
  const author: CommentAuthorSummary = {
    id: authorIdStr,
    name: authorNames.get(authorIdStr) ?? "Unknown user",
  };

  if (comment.isHidden && !options.canSeeHidden) {
    return {
      ...base,
      author,
      content: null,
      placeholder: HIDDEN_COMMENT_PLACEHOLDER,
    };
  }

  return {
    ...base,
    author,
    content: comment.content,
    placeholder: comment.isHidden ? HIDDEN_COMMENT_PLACEHOLDER : null,
  };
}

/**
 * Shared read service for listing paginated comments and bounded 1-level replies
 * on a PUBLISHED post. Used by both GET /api/posts/[id]/comments and Server Components.
 * Returns null if the post does not exist or is not PUBLISHED.
 */
export async function queryPostComments(
  postObjectId: ObjectId,
  viewer: AuthenticatedUser | null,
  params: { page: number; limit: number; replyLimit: number },
): Promise<PaginatedCommentsResult | null> {
  const { page, limit, replyLimit } = params;

  await connectToDatabase();

  const post = await PostModel.findById(postObjectId, {
    status: 1,
    isHidden: 1,
    authorId: 1,
  }).lean();

  if (!post || post.status !== "PUBLISHED" || post.isHidden) {
    return null;
  }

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

  const replyBuckets = new Map<
    string,
    { replies: CommentDocument[]; total: number }
  >();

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

  return {
    items,
    page,
    limit,
    replyLimit,
    total,
    totalPages,
  };
}

export function commentNotFoundResponse(): ReturnType<typeof jsonError> {
  return jsonError(404, "NOT_FOUND", "Comment not found.");
}
