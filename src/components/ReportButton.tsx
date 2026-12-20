"use client";

import { type FormEvent, useState } from "react";
import { ErrorBanner } from "@/components/ErrorBanner";
import { useToast } from "@/components/Toast";
import {
  REPORT_REASONS,
  type ReportReason,
  type ReportTargetType,
} from "@/lib/report-constants";

interface ReportButtonProps {
  targetType: ReportTargetType;
  targetId: string;
  label?: string;
  className?: string;
}

const REASON_LABELS: Record<ReportReason, string> = {
  SPAM: "Spam or self-promotion",
  HARASSMENT: "Harassment or abuse",
  MISINFORMATION: "Misinformation",
  INAPPROPRIATE: "Inappropriate content",
  OTHER: "Other",
};

export function ReportButton({
  targetType,
  targetId,
  label = "Report",
  className = "rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300 dark:hover:bg-stone-800",
}: ReportButtonProps) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>("SPAM");
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reported, setReported] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType,
          targetId,
          reason,
          details: details.trim(),
        }),
      });
      const json = await response.json().catch(() => null);
      if (response.status === 409) {
        setReported(true);
        setOpen(false);
        toast.info("You have already reported this content.");
        return;
      }
      if (!response.ok) {
        setError(json?.error?.message ?? "Could not submit report.");
        return;
      }
      setReported(true);
      setOpen(false);
      setDetails("");
      toast.success("Report submitted for Admin review.");
    } catch {
      setError("Network error while submitting report.");
    } finally {
      setSubmitting(false);
    }
  }

  if (reported) {
    return (
      <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
        Reported
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={className}
      >
        {label}
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/50 p-4"
          role="presentation"
          onClick={() => {
            if (!submitting) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={`report-title-${targetId}`}
            className="w-full max-w-md rounded-xl border border-stone-200 bg-white p-6 shadow-xl dark:border-stone-700 dark:bg-stone-900"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id={`report-title-${targetId}`}
              className="text-lg font-semibold text-stone-900 dark:text-stone-100"
            >
              Report {targetType === "POST" ? "post" : "comment"}
            </h2>
            <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
              Let our moderators know why this content should be reviewed. You
              can submit one report per item.
            </p>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor={`report-reason-${targetId}`}
                  className="block text-sm font-medium text-stone-800 dark:text-stone-200"
                >
                  Reason
                </label>
                <select
                  id={`report-reason-${targetId}`}
                  value={reason}
                  onChange={(e) => setReason(e.target.value as ReportReason)}
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
                >
                  {REPORT_REASONS.map((item) => (
                    <option key={item} value={item}>
                      {REASON_LABELS[item]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor={`report-details-${targetId}`}
                  className="block text-sm font-medium text-stone-800 dark:text-stone-200"
                >
                  Details{" "}
                  <span className="font-normal text-stone-500">(optional)</span>
                </label>
                <textarea
                  id={`report-details-${targetId}`}
                  rows={3}
                  maxLength={500}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Optional context for the Admin team"
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-900 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100"
                />
              </div>

              {error ? <ErrorBanner message={error} /> : null}

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setOpen(false)}
                  className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-100 disabled:opacity-60 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? "Submitting..." : "Submit report"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
