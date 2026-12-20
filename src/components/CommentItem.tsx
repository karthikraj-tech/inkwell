"use client";

import { useState } from "react";
import { CommentForm } from "@/components/CommentForm";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ReportButton } from "@/components/ReportButton";
import type { CommentDTO } from "@/lib/comments";

interface CommentItemProps {
  comment: CommentDTO;
  currentUserId: string | null;
  currentUserRole?: "USER" | "ADMIN";
  canModerate: boolean;
  isTopLevel: boolean;
  hasReplies?: boolean;
  onReply?: (
    parentId: string,
    content: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onEdit: (
    commentId: string,
    content: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  onDelete: (commentId: string) => Promise<boolean>;
  onToggleVisibility: (commentId: string, nextHidden: boolean) => Promise<void>;
}

function formatCommentDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function CommentItem({
  comment,
  currentUserId,
  currentUserRole = "USER",
  canModerate,
  isTopLevel,
  hasReplies = false,
  onReply,
  onEdit,
  onDelete,
  onToggleVisibility,
}: CommentItemProps) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    "delete" | "visibility" | null
  >(null);

  const isCommentAuthor =
    Boolean(currentUserId) &&
    comment.author !== null &&
    currentUserId === comment.author.id;

  const canReply =
    isTopLevel &&
    Boolean(currentUserId) &&
    Boolean(onReply) &&
    !comment.isDeleted &&
    !comment.isHidden;

  const canEdit = isCommentAuthor && !comment.isDeleted && !comment.isHidden;
  const canDelete = isCommentAuthor && !comment.isDeleted;
  const hiddenByAdmin = comment.isHidden && comment.hiddenByRole === "ADMIN";
  const canHideToggle =
    canModerate &&
    !comment.isDeleted &&
    !(hiddenByAdmin && currentUserRole !== "ADMIN");
  const canReport =
    Boolean(currentUserId) && !isCommentAuthor && !comment.isDeleted && !comment.isHidden;

  async function handleConfirmDelete() {
    setPendingAction("delete");
    try {
      const ok = await onDelete(comment.id);
      if (ok) {
        setDeleteDialogOpen(false);
      }
    } finally {
      setPendingAction(null);
    }
  }

  async function handleVisibilityClick() {
    setPendingAction("visibility");
    try {
      await onToggleVisibility(comment.id, !comment.isHidden);
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <div
      className={`min-w-0 rounded-lg border px-4 py-3 ${
        comment.isDeleted || (comment.isHidden && !canModerate)
          ? "border-stone-200 bg-stone-50"
          : comment.isHidden
            ? "border-amber-200 bg-amber-50/50"
            : "border-stone-200 bg-white"
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500">
        {comment.isDeleted ? (
          <span className="italic text-stone-500">Deleted comment</span>
        ) : (
          <span className="font-semibold text-stone-800">
            {comment.author?.name ?? "Unknown user"}
          </span>
        )}
        <span aria-hidden="true">·</span>
        <time dateTime={comment.createdAt}>
          {formatCommentDate(comment.createdAt)}
        </time>
        {comment.isEdited && !comment.isDeleted ? (
          <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[11px] font-medium text-stone-600">
            Edited
          </span>
        ) : null}
        {comment.isHidden ? (
          <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">
            {hiddenByAdmin ? "Hidden by Admin" : "Hidden"}
          </span>
        ) : null}
      </div>

      {editing ? (
        <div className="mt-3">
          <CommentForm
            id={`edit-comment-${comment.id}`}
            label="Edit comment"
            placeholder="Update your comment..."
            submitLabel="Save edit"
            initialValue={comment.content ?? ""}
            autoFocus
            onCancel={() => setEditing(false)}
            onSubmit={async (nextContent) => {
              const result = await onEdit(comment.id, nextContent);
              if (result.ok) {
                setEditing(false);
              }
              return result;
            }}
          />
        </div>
      ) : (
        <div className="mt-2">
          {comment.isDeleted ? (
            <p className="text-sm italic text-stone-500">
              {comment.placeholder ?? "[Comment deleted]"}
            </p>
          ) : comment.isHidden && !canModerate ? (
            <p className="text-sm italic text-stone-500">
              {comment.placeholder ?? "[Comment hidden]"}
            </p>
          ) : (
            <>
              {comment.isHidden ? (
                <p className="mb-1 text-xs font-medium text-amber-900">
                  Hidden from readers (visible only to post author &amp; Admin):
                </p>
              ) : null}
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-stone-800">
                {comment.content}
              </p>
            </>
          )}
        </div>
      )}

      {!editing && (canReply || canEdit || canDelete || canHideToggle || canReport) ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-medium">
          {canReply ? (
            <button
              type="button"
              disabled={pendingAction !== null}
              onClick={() => setReplyOpen((prev) => !prev)}
              className="text-teal-700 hover:text-teal-900 disabled:opacity-50"
            >
              {replyOpen ? "Cancel reply" : "Reply"}
            </button>
          ) : null}
          {canEdit ? (
            <button
              type="button"
              disabled={pendingAction !== null}
              onClick={() => setEditing(true)}
              className="text-stone-600 hover:text-stone-900 disabled:opacity-50"
            >
              Edit
            </button>
          ) : null}
          {canHideToggle ? (
            <button
              type="button"
              disabled={pendingAction !== null}
              onClick={handleVisibilityClick}
              className="text-amber-800 hover:text-amber-950 disabled:opacity-50"
            >
              {pendingAction === "visibility"
                ? "Updating..."
                : comment.isHidden
                  ? "Unhide"
                  : "Hide"}
            </button>
          ) : null}
          {canDelete ? (
            <button
              type="button"
              disabled={pendingAction !== null}
              onClick={() => setDeleteDialogOpen(true)}
              className="text-red-700 hover:text-red-900 disabled:opacity-50"
            >
              Delete
            </button>
          ) : null}
          {canReport ? (
            <ReportButton
              targetType="COMMENT"
              targetId={comment.id}
              label="Report"
              className="text-stone-500 hover:text-stone-800 dark:text-stone-400 dark:hover:text-stone-200"
            />
          ) : null}
        </div>
      ) : null}

      {replyOpen && onReply ? (
        <div className="mt-3 border-t border-stone-200 pt-3">
          <CommentForm
            id={`reply-${comment.id}`}
            label="Write a reply"
            placeholder="Share a thoughtful reply..."
            submitLabel="Post reply"
            autoFocus
            onCancel={() => setReplyOpen(false)}
            onSubmit={async (content) => {
              const result = await onReply(comment.id, content);
              if (result.ok) {
                setReplyOpen(false);
              }
              return result;
            }}
          />
        </div>
      ) : null}

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete this comment?"
        description={
          hasReplies
            ? "This comment has replies, so its text will be removed and replaced with a deleted placeholder to keep the replies attached."
            : "This comment will be permanently deleted."
        }
        confirmLabel="Delete comment"
        pending={pendingAction === "delete"}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteDialogOpen(false)}
      />
    </div>
  );
}
