"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/Toast";

interface DeletePostButtonProps {
  postId: string;
  postTitle: string;
  redirectTo: string;
}

export function DeletePostButton({
  postId,
  postTitle,
  redirectTo,
}: DeletePostButtonProps) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function handleDelete() {
    setPending(true);
    try {
      const response = await fetch(`/api/posts/${postId}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        toast.error(data?.error?.message ?? "Could not delete post.");
        return;
      }
      toast.success("Post deleted.");
      setOpen(false);
      router.push(redirectTo);
      router.refresh();
    } catch {
      toast.error("Network error while deleting post.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() => setOpen(true)}
        className="rounded-lg border border-red-200 bg-white px-3.5 py-1.5 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        Delete
      </button>
      <ConfirmDialog
        open={open}
        title="Delete this post?"
        description={`"${postTitle}" and all of its comments will be permanently removed.`}
        confirmLabel="Delete post"
        pending={pending}
        onConfirm={handleDelete}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
