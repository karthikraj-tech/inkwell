"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { CommentForm } from "@/components/CommentForm";
import { CommentItem } from "@/components/CommentItem";
import { ErrorBanner } from "@/components/ErrorBanner";
import { useToast } from "@/components/Toast";
import type { PaginatedCommentsResult } from "@/lib/comments";

interface CommentSectionProps {
  postId: string;
  postAuthorId: string;
  currentUser: {
    id: string;
    name: string;
    role: "USER" | "ADMIN";
  } | null;
  initialComments: PaginatedCommentsResult;
}

export function CommentSection({
  postId,
  postAuthorId,
  currentUser,
  initialComments,
}: CommentSectionProps) {
  const toast = useToast();
  const [data, setData] = useState<PaginatedCommentsResult>(initialComments);
  const [loadingPage, setLoadingPage] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const canModerate =
    currentUser !== null &&
    (currentUser.role === "ADMIN" || currentUser.id === postAuthorId);

  const fetchCommentsPage = useCallback(
    async (page: number, replyLimit = data.replyLimit) => {
      setLoadingPage(true);
      setLoadError(null);
      try {
        const res = await fetch(
          `/api/posts/${postId}/comments?page=${page}&limit=${data.limit}&replyLimit=${replyLimit}`,
        );
        const json = await res.json().catch(() => null);
        if (!res.ok || !json) {
          setLoadError(json?.error?.message ?? "Could not load comments.");
          return;
        }
        setData(json as PaginatedCommentsResult);
      } catch {
        setLoadError("Network error while loading comments.");
      } finally {
        setLoadingPage(false);
      }
    },
    [postId, data.limit, data.replyLimit],
  );

  async function handleCreate(
    content: string,
    parentId: string | null = null,
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`/api/posts/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, parentId }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        const message =
          json?.error?.message ?? "Could not post comment. Please try again.";
        toast.error(message);
        return { ok: false, error: message };
      }
      toast.success(parentId ? "Reply posted." : "Comment posted.");
      await fetchCommentsPage(data.page);
      return { ok: true };
    } catch {
      const message = "Network error while posting comment.";
      toast.error(message);
      return { ok: false, error: message };
    }
  }

  async function handleEdit(
    commentId: string,
    content: string,
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`/api/comments/${commentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        const message = json?.error?.message ?? "Could not update comment.";
        toast.error(message);
        return { ok: false, error: message };
      }
      toast.success("Comment updated.");
      await fetchCommentsPage(data.page);
      return { ok: true };
    } catch {
      const message = "Network error while updating comment.";
      toast.error(message);
      return { ok: false, error: message };
    }
  }

  async function handleDelete(commentId: string): Promise<boolean> {
    try {
      const res = await fetch(`/api/comments/${commentId}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(json?.error?.message ?? "Could not delete comment.");
        return false;
      }
      toast.success(
        json?.placeholder
          ? "Comment text removed (placeholder kept for replies)."
          : "Comment deleted.",
      );
      await fetchCommentsPage(data.page);
      return true;
    } catch {
      toast.error("Network error while deleting comment.");
      return false;
    }
  }

  async function handleToggleVisibility(
    commentId: string,
    nextHidden: boolean,
  ): Promise<void> {
    try {
      const res = await fetch(`/api/comments/${commentId}/visibility`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isHidden: nextHidden }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        toast.error(json?.error?.message ?? "Could not update visibility.");
        return;
      }
      toast.success(nextHidden ? "Comment hidden." : "Comment restored.");
      await fetchCommentsPage(data.page);
    } catch {
      toast.error("Network error while updating visibility.");
    }
  }

  return (
    <section
      id="comments"
      aria-labelledby="comments-heading"
      className="mt-12 border-t border-stone-200 pt-8"
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <h2
          id="comments-heading"
          className="font-serif text-2xl font-bold text-stone-900"
        >
          Comments{" "}
          <span className="text-base font-normal text-stone-500">
            ({data.total})
          </span>
        </h2>
      </div>

      {currentUser ? (
        <div className="mb-8 rounded-xl border border-stone-200 bg-stone-50 p-4">
          <CommentForm
            id="new-comment"
            label={`Comment as ${currentUser.name}`}
            placeholder="Share your thoughts on this post..."
            submitLabel="Post comment"
            onSubmit={(content) => handleCreate(content, null)}
          />
        </div>
      ) : (
        <div className="mb-8 rounded-xl border border-stone-200 bg-white p-4 text-sm text-stone-600">
          <Link
            href="/login"
            className="font-semibold text-teal-700 underline underline-offset-2 hover:text-teal-900"
          >
            Sign in
          </Link>{" "}
          or{" "}
          <Link
            href="/register"
            className="font-semibold text-teal-700 underline underline-offset-2 hover:text-teal-900"
          >
            register
          </Link>{" "}
          to join the conversation.
        </div>
      )}

      {loadError ? (
        <div className="mb-4">
          <ErrorBanner message={loadError} />
        </div>
      ) : null}

      {loadingPage ? (
        <div className="space-y-3" aria-busy="true">
          <div className="h-24 animate-pulse rounded-lg bg-stone-200/70" />
          <div className="h-24 animate-pulse rounded-lg bg-stone-200/70" />
        </div>
      ) : data.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white px-4 py-8 text-center text-sm text-stone-600">
          No comments yet. Start the discussion above.
        </div>
      ) : (
        <div className="space-y-5">
          {data.items.map((thread) => (
            <div key={thread.id} className="space-y-2.5">
              <CommentItem
                comment={thread}
                currentUserId={currentUser?.id ?? null}
                currentUserRole={currentUser?.role}
                canModerate={canModerate}
                isTopLevel
                hasReplies={thread.replyCount > 0}
                onReply={(parentId, content) => handleCreate(content, parentId)}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onToggleVisibility={handleToggleVisibility}
              />

              {thread.replies.length > 0 ? (
                <div className="ml-4 space-y-2 border-l-2 border-stone-200 pl-3 sm:ml-8 sm:pl-4">
                  {thread.replies.map((reply) => (
                    <CommentItem
                      key={reply.id}
                      comment={reply}
                      currentUserId={currentUser?.id ?? null}
                      currentUserRole={currentUser?.role}
                      canModerate={canModerate}
                      isTopLevel={false}
                      onEdit={handleEdit}
                      onDelete={handleDelete}
                      onToggleVisibility={handleToggleVisibility}
                    />
                  ))}
                  {thread.hasMoreReplies ? (
                    <button
                      type="button"
                      disabled={loadingPage}
                      onClick={() =>
                        fetchCommentsPage(
                          data.page,
                          Math.min(50, data.replyLimit + 20),
                        )
                      }
                      className="text-xs font-medium text-teal-700 underline underline-offset-2 hover:text-teal-900 disabled:opacity-50"
                    >
                      Load more replies ({thread.replyCount - thread.replies.length}{" "}
                      remaining)
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {data.totalPages > 1 ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-4 text-sm">
          <p className="text-stone-600">
            Page <strong className="text-stone-900">{data.page}</strong> of{" "}
            <strong className="text-stone-900">{data.totalPages}</strong>
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={loadingPage || data.page <= 1}
              onClick={() => fetchCommentsPage(data.page - 1)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={loadingPage || data.page >= data.totalPages}
              onClick={() => fetchCommentsPage(data.page + 1)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
