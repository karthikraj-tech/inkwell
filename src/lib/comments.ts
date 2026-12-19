import type mongoose from "mongoose";
import { jsonError } from "@/lib/api-response";
import type { CommentDocument } from "@/models/comment.model";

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
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CommentThreadDTO extends CommentDTO {
  replies: CommentDTO[];
  replyCount: number;
  hasMoreReplies: boolean;
}

type CommentLike = {
  _id: mongoose.Types.ObjectId;
  postId: mongoose.Types.ObjectId;
  authorId: mongoose.Types.ObjectId;
  parentId?: mongoose.Types.ObjectId | null;
  content: string;
  isEdited: boolean;
  isHidden: boolean;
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

export function commentNotFoundResponse(): ReturnType<typeof jsonError> {
  return jsonError(404, "NOT_FOUND", "Comment not found.");
}
