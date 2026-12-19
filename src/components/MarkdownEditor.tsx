"use client";

import { useRouter } from "next/navigation";
import { type KeyboardEvent, useEffect, useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ErrorBanner } from "@/components/ErrorBanner";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { useToast } from "@/components/Toast";
import type { PostDetailDTO } from "@/lib/posts";
import type { PostStatus } from "@/models/post.model";

interface MarkdownEditorProps {
  mode: "create" | "edit";
  initialPost?: PostDetailDTO;
}

interface Snapshot {
  title: string;
  content: string;
  excerpt: string;
  coverImageUrl: string;
  tags: string[];
}

const TAG_REGEX = /^[a-z0-9-]+$/;

function makeSnapshot(values: Snapshot): string {
  return JSON.stringify(values);
}

export function MarkdownEditor({ mode, initialPost }: MarkdownEditorProps) {
  const router = useRouter();
  const toast = useToast();

  const [postId, setPostId] = useState<string | null>(initialPost?.id ?? null);
  const [slug, setSlug] = useState<string | null>(initialPost?.slug ?? null);
  const [status, setStatus] = useState<PostStatus>(
    initialPost?.status ?? "DRAFT",
  );
  const [version, setVersion] = useState<number>(initialPost?.version ?? 1);

  const [title, setTitle] = useState(initialPost?.title ?? "");
  const [content, setContent] = useState(initialPost?.content ?? "");
  const [excerpt, setExcerpt] = useState(initialPost?.excerpt ?? "");
  const [coverImageUrl, setCoverImageUrl] = useState(
    initialPost?.coverImageUrl ?? "",
  );
  const [tags, setTags] = useState<string[]>(initialPost?.tags ?? []);
  const [tagInput, setTagInput] = useState("");
  const [tagError, setTagError] = useState<string | null>(null);

  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    makeSnapshot({
      title: initialPost?.title ?? "",
      content: initialPost?.content ?? "",
      excerpt: initialPost?.excerpt ?? "",
      coverImageUrl: initialPost?.coverImageUrl ?? "",
      tags: initialPost?.tags ?? [],
    }),
  );

  const [activeTab, setActiveTab] = useState<"write" | "preview">("write");
  const [submitting, setSubmitting] = useState<PostStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [reloadingLatest, setReloadingLatest] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [confirmReloadOpen, setConfirmReloadOpen] = useState(false);

  const currentSnapshot = useMemo(
    () => makeSnapshot({ title, content, excerpt, coverImageUrl, tags }),
    [title, content, excerpt, coverImageUrl, tags],
  );
  const isDirty = currentSnapshot !== savedSnapshot;

  useEffect(() => {
    if (!isDirty) return;
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  function addTagFromInput() {
    setTagError(null);
    const cleaned = tagInput.trim().toLowerCase().replace(/^#+/, "");
    if (!cleaned) return;

    if (tags.includes(cleaned)) {
      setTagInput("");
      return;
    }
    if (tags.length >= 5) {
      setTagError("You can add at most 5 tags.");
      return;
    }
    if (cleaned.length > 30 || !TAG_REGEX.test(cleaned)) {
      setTagError("Tags may use only lowercase letters, numbers, and hyphens.");
      return;
    }

    setTags((prev) => [...prev, cleaned]);
    setTagInput("");
  }

  function handleTagKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addTagFromInput();
    }
  }

  function removeTag(target: string) {
    setTags((prev) => prev.filter((item) => item !== target));
    setTagError(null);
  }

  async function savePost(targetStatus: PostStatus) {
    setError(null);
    setConflictMessage(null);

    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    if (trimmedTitle.length < 3) {
      setError("Title must be at least 3 characters.");
      return;
    }
    if (!trimmedContent) {
      setError("Post content cannot be empty.");
      return;
    }

    setSubmitting(targetStatus);
    try {
      const payload: Record<string, unknown> = {
        title: trimmedTitle,
        content: trimmedContent,
        coverImageUrl: coverImageUrl.trim() || null,
        tags,
        status: targetStatus,
      };
      if (excerpt.trim()) {
        payload.excerpt = excerpt.trim();
      } else if (postId) {
        payload.excerpt = "";
      }

      const isCreating = !postId;
      const endpoint = isCreating ? "/api/posts" : `/api/posts/${postId}`;
      const method = isCreating ? "POST" : "PATCH";
      if (!isCreating) {
        payload.version = version;
      }

      const response = await fetch(endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => null);

      if (response.status === 409) {
        // Keep the user's typed text intact and clearly explain the conflict.
        setConflictMessage(
          data?.error?.message ??
            "This post was updated in another tab or session. Your typed text has been kept below so you can copy it or load the latest version.",
        );
        toast.error("Version conflict — your edits were kept.");
        return;
      }

      if (!response.ok) {
        const fieldDetails = data?.error?.details
          ? Object.values(data.error.details as Record<string, string[]>)
              .flat()
              .join(" ")
          : "";
        const message =
          fieldDetails ||
          data?.error?.message ||
          "Could not save post. Please check your inputs and try again.";
        setError(message);
        toast.error(message);
        return;
      }

      const saved = data.post as PostDetailDTO;
      setPostId(saved.id);
      setSlug(saved.slug);
      setStatus(saved.status);
      setVersion(saved.version);
      setExcerpt(saved.excerpt);
      setCoverImageUrl(saved.coverImageUrl ?? "");
      setTags(saved.tags);
      setSavedSnapshot(
        makeSnapshot({
          title: saved.title,
          content: saved.content,
          excerpt: saved.excerpt,
          coverImageUrl: saved.coverImageUrl ?? "",
          tags: saved.tags,
        }),
      );
      setTitle(saved.title);
      setContent(saved.content);

      const label =
        targetStatus === "PUBLISHED"
          ? isCreating || status === "DRAFT"
            ? "Post published!"
            : "Changes published!"
          : status === "PUBLISHED"
            ? "Post moved back to draft."
            : "Draft saved.";
      toast.success(label);

      if (isCreating) {
        router.replace(`/posts/${saved.slug}/edit`);
        router.refresh();
      } else if (slug && slug !== saved.slug) {
        router.replace(`/posts/${saved.slug}/edit`);
        router.refresh();
      } else {
        router.refresh();
      }
    } catch {
      const message = "Network error while saving. Your typed text is still here.";
      setError(message);
      toast.error(message);
    } finally {
      setSubmitting(null);
    }
  }

  async function handleLoadLatest() {
    if (!postId) return;
    setReloadingLatest(true);
    setError(null);
    try {
      const response = await fetch(`/api/posts/${postId}`);
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.post) {
        setError(data?.error?.message ?? "Could not load the latest version.");
        return;
      }
      const latest = data.post as PostDetailDTO;
      setTitle(latest.title);
      setContent(latest.content);
      setExcerpt(latest.excerpt);
      setCoverImageUrl(latest.coverImageUrl ?? "");
      setTags(latest.tags);
      setStatus(latest.status);
      setSlug(latest.slug);
      setVersion(latest.version);
      setSavedSnapshot(
        makeSnapshot({
          title: latest.title,
          content: latest.content,
          excerpt: latest.excerpt,
          coverImageUrl: latest.coverImageUrl ?? "",
          tags: latest.tags,
        }),
      );
      setConflictMessage(null);
      setConfirmReloadOpen(false);
      toast.info(`Loaded latest version (v${latest.version}).`);
    } catch {
      setError("Network error while loading the latest version.");
    } finally {
      setReloadingLatest(false);
    }
  }

  function handleCancelClick() {
    if (isDirty) {
      setConfirmCancelOpen(true);
      return;
    }
    router.push("/dashboard");
  }

  const isBusy = submitting !== null || reloadingLatest;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
        <div className="min-w-0">
          <h1 className="font-serif text-2xl font-bold text-stone-900 sm:text-3xl">
            {mode === "create" && !postId ? "Write a new post" : "Edit post"}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`rounded-full px-2.5 py-0.5 font-medium ${
                status === "PUBLISHED"
                  ? "bg-teal-50 text-teal-800 border border-teal-200"
                  : "bg-stone-100 text-stone-700 border border-stone-200"
              }`}
            >
              {status === "PUBLISHED" ? "Published" : "Draft"}
            </span>
            {postId ? (
              <span className="text-stone-500">Version {version}</span>
            ) : null}
            {isDirty ? (
              <span className="font-medium text-amber-700">Unsaved changes</span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={handleCancelClick}
            className="rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-800 transition-colors hover:bg-stone-100 disabled:opacity-60"
          >
            Back to dashboard
          </button>
          {slug && status === "PUBLISHED" ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => router.push(`/posts/${slug}`)}
              className="rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-teal-700 transition-colors hover:bg-teal-50 disabled:opacity-60"
            >
              View post
            </button>
          ) : null}
        </div>
      </div>

      {conflictMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <p className="font-semibold">Update conflict (409)</p>
          <p className="mt-1 leading-relaxed">{conflictMessage}</p>
          <p className="mt-2 text-xs text-amber-900">
            Your text is still in the editor below. Copy anything you want to
            keep before loading the latest saved version.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setConfirmReloadOpen(true)}
              className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-60"
            >
              Load latest version
            </button>
            <button
              type="button"
              onClick={() => setConflictMessage(null)}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-amber-900 underline"
            >
              Dismiss notice
            </button>
          </div>
        </div>
      ) : null}

      {error ? <ErrorBanner message={error} /> : null}

      <div className="space-y-5 rounded-xl border border-stone-200 bg-white p-4 sm:p-6">
        <div>
          <label
            htmlFor="editor-title"
            className="block text-sm font-medium text-stone-800"
          >
            Title
          </label>
          <input
            id="editor-title"
            type="text"
            required
            maxLength={150}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="A clear, engaging headline"
            className="mt-1 w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2.5 text-base font-medium text-stone-900 focus:border-teal-700 focus:bg-white"
          />
          {status === "PUBLISHED" ? (
            <p className="mt-1 text-xs text-stone-500">
              Note: changing the title of a published post keeps its URL slug
              fixed so shared links do not break.
            </p>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="editor-excerpt"
              className="block text-sm font-medium text-stone-800"
            >
              Excerpt <span className="font-normal text-stone-500">(optional)</span>
            </label>
            <input
              id="editor-excerpt"
              type="text"
              maxLength={300}
              value={excerpt}
              onChange={(e) => setExcerpt(e.target.value)}
              placeholder="Short summary for the home feed"
              className="mt-1 w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-900 focus:border-teal-700 focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="editor-cover"
              className="block text-sm font-medium text-stone-800"
            >
              Cover image HTTPS URL{" "}
              <span className="font-normal text-stone-500">(optional)</span>
            </label>
            <input
              id="editor-cover"
              type="url"
              maxLength={2048}
              value={coverImageUrl}
              onChange={(e) => setCoverImageUrl(e.target.value)}
              placeholder="https://images.example.com/cover.jpg"
              className="mt-1 w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-900 focus:border-teal-700 focus:bg-white"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="editor-tags"
            className="block text-sm font-medium text-stone-800"
          >
            Tags <span className="font-normal text-stone-500">(up to 5)</span>
          </label>
          <div className="mt-1 flex flex-col gap-2 sm:flex-row">
            <input
              id="editor-tags"
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={handleTagKeyDown}
              placeholder="e.g. nextjs (press Enter)"
              className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-900 focus:border-teal-700 focus:bg-white"
            />
            <button
              type="button"
              onClick={addTagFromInput}
              disabled={tags.length >= 5}
              className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Add tag
            </button>
          </div>
          {tagError ? (
            <p className="mt-1 text-xs text-red-700" role="alert">
              {tagError}
            </p>
          ) : null}
          {tags.length > 0 ? (
            <ul className="mt-2.5 flex flex-wrap gap-2" aria-label="Selected tags">
              {tags.map((item) => (
                <li
                  key={item}
                  className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-900"
                >
                  <span>#{item}</span>
                  <button
                    type="button"
                    onClick={() => removeTag(item)}
                    aria-label={`Remove tag ${item}`}
                    className="rounded-full px-1 text-teal-700 hover:bg-teal-100 hover:text-teal-950"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="editor-content"
              className="text-sm font-medium text-stone-800"
            >
              Markdown content
            </label>
            <div
              role="tablist"
              aria-label="Editor view"
              className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-0.5 text-xs font-medium"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "write"}
                onClick={() => setActiveTab("write")}
                className={`rounded-md px-3 py-1.5 transition-colors ${
                  activeTab === "write"
                    ? "bg-white text-stone-900 shadow-xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                Write
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "preview"}
                onClick={() => setActiveTab("preview")}
                className={`rounded-md px-3 py-1.5 transition-colors ${
                  activeTab === "preview"
                    ? "bg-white text-stone-900 shadow-xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                Preview
              </button>
            </div>
          </div>

          {activeTab === "write" ? (
            <textarea
              id="editor-content"
              required
              rows={16}
              maxLength={50000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your post in Markdown. Raw HTML is ignored for safety."
              className="w-full rounded-lg border border-stone-300 bg-stone-50 p-3 font-mono text-sm leading-relaxed text-stone-900 focus:border-teal-700 focus:bg-white"
            />
          ) : (
            <div className="min-h-[16rem] rounded-lg border border-stone-200 bg-stone-50 p-4 sm:p-6">
              {content.trim() ? (
                <MarkdownRenderer content={content} />
              ) : (
                <p className="text-sm italic text-stone-500">
                  Nothing to preview yet. Switch to Write to add content.
                </p>
              )}
            </div>
          )}
          <p className="mt-1.5 text-xs text-stone-500">
            Supports headings, lists, links, blockquotes, code blocks, and
            tables. Raw HTML is disabled, and image URLs must use HTTPS.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-stone-200 pt-4">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => savePost("DRAFT")}
            className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 transition-colors hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting === "DRAFT"
              ? "Saving..."
              : status === "PUBLISHED"
                ? "Unpublish to draft"
                : "Save draft"}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => savePost("PUBLISHED")}
            className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting === "PUBLISHED"
              ? "Publishing..."
              : status === "PUBLISHED"
                ? "Save changes"
                : "Publish"}
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmCancelOpen}
        title="Leave with unsaved changes?"
        description="You have unsaved edits in this post. Leaving now will discard them."
        confirmLabel="Discard and leave"
        cancelLabel="Keep editing"
        onConfirm={() => {
          setConfirmCancelOpen(false);
          router.push("/dashboard");
        }}
        onCancel={() => setConfirmCancelOpen(false)}
      />

      <ConfirmDialog
        open={confirmReloadOpen}
        title="Load latest saved version?"
        description="Loading the latest version from the server will replace the text currently in the editor."
        confirmLabel="Replace with latest"
        cancelLabel="Keep my text"
        destructive={false}
        pending={reloadingLatest}
        onConfirm={handleLoadLatest}
        onCancel={() => setConfirmReloadOpen(false)}
      />
    </div>
  );
}
