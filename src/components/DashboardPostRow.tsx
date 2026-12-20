"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/Toast";
import type { PostSummaryDTO } from "@/lib/posts";

function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function DashboardPostRow({ post }: { post: PostSummaryDTO }) {
  const router = useRouter();
  const toast = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    "delete" | "toggle" | null
  >(null);

  const isPublished = post.status === "PUBLISHED";

  async function handleToggleStatus() {
    setPendingAction("toggle");
    const nextStatus = isPublished ? "DRAFT" : "PUBLISHED";
    try {
      const response = await fetch(`/api/posts/${post.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version: post.version,
          status: nextStatus,
        }),
      });
      const data = await response.json().catch(() => null);
      if (response.status === 409) {
        toast.error("Post changed in another tab. Reloading dashboard.");
        router.refresh();
        return;
      }
      if (!response.ok) {
        toast.error(data?.error?.message ?? "Could not update post status.");
        return;
      }
      toast.success(
        nextStatus === "PUBLISHED" ? "Post published." : "Post moved to draft.",
      );
      router.refresh();
    } catch {
      toast.error("Network error while updating post status.");
    } finally {
      setPendingAction(null);
    }
  }

  async function handleDelete() {
    setPendingAction("delete");
    try {
      const response = await fetch(`/api/posts/${post.id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        toast.error(data?.error?.message ?? "Could not delete post.");
        return;
      }
      toast.success("Post deleted.");
      setConfirmOpen(false);
      router.refresh();
    } catch {
      toast.error("Network error while deleting post.");
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <article className="flex flex-col gap-4 rounded-xl border border-stone-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`rounded-full px-2.5 py-0.5 font-medium ${
              isPublished
                ? "border border-teal-200 bg-teal-50 text-teal-800"
                : "border border-stone-200 bg-stone-100 text-stone-700"
            }`}
          >
            {isPublished ? "Published" : "Draft"}
          </span>
          {post.isHidden ? (
            <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 font-medium text-red-800">
              Hidden by Admin
            </span>
          ) : null}
          <span className="text-stone-500">
            Updated {formatShortDate(post.updatedAt)}
          </span>
          <span className="text-stone-400">v{post.version}</span>
        </div>

        <h2 className="mt-2 truncate font-serif text-lg font-bold text-stone-900">
          <Link
            href={`/posts/${post.slug}`}
            className="hover:text-teal-700"
          >
            {post.title}
          </Link>
        </h2>

        <p className="mt-1 line-clamp-2 break-words text-sm text-stone-600">
          {post.excerpt}
        </p>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Link
          href={`/posts/${post.slug}`}
          className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100"
        >
          View
        </Link>
        <Link
          href={`/posts/${post.slug}/edit`}
          className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100"
        >
          Edit
        </Link>
        <button
          type="button"
          disabled={pendingAction !== null || post.isHidden}
          onClick={handleToggleStatus}
          title={
            post.isHidden
              ? "Hidden by Admin — only an Admin can restore this post."
              : undefined
          }
          className="rounded-lg border border-teal-700/30 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pendingAction === "toggle"
            ? "Updating..."
            : isPublished
              ? "Unpublish"
              : "Publish"}
        </button>
        <button
          type="button"
          disabled={pendingAction !== null}
          onClick={() => setConfirmOpen(true)}
          className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Delete
        </button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Delete this post?"
        description={`"${post.title}" and all of its comments will be permanently removed.`}
        confirmLabel="Delete post"
        pending={pendingAction === "delete"}
        onConfirm={handleDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </article>
  );
}
