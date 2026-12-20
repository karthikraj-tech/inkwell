"use client";

import Link from "next/link";
import { useState } from "react";
import { ReportButton } from "@/components/ReportButton";
import { useToast } from "@/components/Toast";

interface PostEngagementBarProps {
  postId: string;
  isSignedIn: boolean;
  isAuthor: boolean;
  initialLikeCount: number;
  initialLiked: boolean;
  initialBookmarked: boolean;
}

export function PostEngagementBar({
  postId,
  isSignedIn,
  isAuthor,
  initialLikeCount,
  initialLiked,
  initialBookmarked,
}: PostEngagementBarProps) {
  const toast = useToast();
  const [likeCount, setLikeCount] = useState(initialLikeCount);
  const [liked, setLiked] = useState(initialLiked);
  const [bookmarked, setBookmarked] = useState(initialBookmarked);
  const [likePending, setLikePending] = useState(false);
  const [bookmarkPending, setBookmarkPending] = useState(false);

  async function handleToggleLike() {
    if (!isSignedIn) {
      toast.info("Sign in to like posts.");
      return;
    }
    setLikePending(true);
    try {
      const response = await fetch(`/api/posts/${postId}/like`, {
        method: liked ? "DELETE" : "PUT",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        toast.error(data?.error?.message ?? "Could not update like.");
        return;
      }
      setLiked(Boolean(data.liked));
      setLikeCount(Number(data.likeCount ?? likeCount));
    } catch {
      toast.error("Network error while updating like.");
    } finally {
      setLikePending(false);
    }
  }

  async function handleToggleBookmark() {
    if (!isSignedIn) {
      toast.info("Sign in to bookmark posts.");
      return;
    }
    setBookmarkPending(true);
    try {
      const response = await fetch(`/api/posts/${postId}/bookmark`, {
        method: bookmarked ? "DELETE" : "PUT",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        toast.error(data?.error?.message ?? "Could not update bookmark.");
        return;
      }
      setBookmarked(Boolean(data.bookmarked));
      toast.success(
        data.bookmarked ? "Saved to your bookmarks." : "Removed from bookmarks.",
      );
    } catch {
      toast.error("Network error while updating bookmark.");
    } finally {
      setBookmarkPending(false);
    }
  }

  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-4 py-3 dark:border-stone-800 dark:bg-stone-900">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={likePending}
          aria-pressed={liked}
          onClick={handleToggleLike}
          className={`rounded-lg border px-3.5 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            liked
              ? "border-teal-700 bg-teal-700 text-white hover:bg-teal-800"
              : "border-stone-300 bg-white text-stone-800 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100 dark:hover:bg-stone-700"
          }`}
        >
          {liked ? "Liked" : "Like"} · {likeCount}
        </button>

        <button
          type="button"
          disabled={bookmarkPending}
          aria-pressed={bookmarked}
          onClick={handleToggleBookmark}
          className={`rounded-lg border px-3.5 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            bookmarked
              ? "border-teal-700 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-500 dark:bg-teal-950 dark:text-teal-200"
              : "border-stone-300 bg-white text-stone-800 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100 dark:hover:bg-stone-700"
          }`}
        >
          {bookmarked ? "Bookmarked" : "Bookmark"}
        </button>
      </div>

      <div className="flex items-center gap-3">
        {isSignedIn && !isAuthor ? (
          <ReportButton targetType="POST" targetId={postId} label="Report post" />
        ) : !isSignedIn ? (
          <Link
            href="/login"
            className="text-xs font-medium text-teal-700 underline underline-offset-2 hover:text-teal-900 dark:text-teal-400"
          >
            Sign in to engage
          </Link>
        ) : null}
      </div>
    </div>
  );
}
