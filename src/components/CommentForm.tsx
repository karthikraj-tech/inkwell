"use client";

import { type FormEvent, useState } from "react";
import { ErrorBanner } from "@/components/ErrorBanner";

interface CommentFormProps {
  id: string;
  label: string;
  placeholder: string;
  submitLabel: string;
  initialValue?: string;
  autoFocus?: boolean;
  onCancel?: () => void;
  onSubmit: (content: string) => Promise<{ ok: boolean; error?: string }>;
}

const MAX_LENGTH = 2000;

export function CommentForm({
  id,
  label,
  placeholder,
  submitLabel,
  initialValue = "",
  autoFocus = false,
  onCancel,
  onSubmit,
}: CommentFormProps) {
  const [content, setContent] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmed = content.trim();
    if (!trimmed) {
      setError("Comment cannot be empty.");
      return;
    }
    if (trimmed.length > MAX_LENGTH) {
      setError(`Comment must be ${MAX_LENGTH} characters or fewer.`);
      return;
    }

    setSubmitting(true);
    try {
      const result = await onSubmit(trimmed);
      if (!result.ok) {
        setError(result.error ?? "Could not submit comment.");
        return;
      }
      if (!initialValue) {
        setContent("");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2.5">
      <label
        htmlFor={id}
        className="block text-xs font-semibold uppercase tracking-wide text-stone-600"
      >
        {label}
      </label>
      <textarea
        id={id}
        rows={3}
        maxLength={MAX_LENGTH}
        autoFocus={autoFocus}
        value={content}
        disabled={submitting}
        onChange={(e) => setContent(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm leading-relaxed text-stone-900 placeholder:text-stone-400 focus:border-teal-700 disabled:opacity-60"
      />
      {error ? <ErrorBanner message={error} /> : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-stone-500">
          {content.length}/{MAX_LENGTH}
        </span>
        <div className="flex flex-wrap gap-2">
          {onCancel ? (
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-60"
            >
              Cancel
            </button>
          ) : null}
          <button
            type="submit"
            disabled={submitting || content.trim().length === 0}
            className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Sending..." : submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
