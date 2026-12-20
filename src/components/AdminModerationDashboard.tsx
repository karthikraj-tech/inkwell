"use client";

import Link from "next/link";
import { useState } from "react";
import { ErrorBanner } from "@/components/ErrorBanner";
import { useToast } from "@/components/Toast";
import type { AdminModerationDashboardDTO } from "@/lib/moderation";

interface AdminModerationDashboardProps {
  initialData: AdminModerationDashboardDTO;
}

export function AdminModerationDashboard({
  initialData,
}: AdminModerationDashboardProps) {
  const toast = useToast();
  const [data, setData] = useState<AdminModerationDashboardDTO>(initialData);
  const [statusFilter, setStatusFilter] = useState<"OPEN" | "ALL">("OPEN");
  const [loading, setLoading] = useState(false);
  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refresh(nextFilter: "OPEN" | "ALL" = statusFilter) {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/reports?status=${nextFilter}`);
      const json = await response.json().catch(() => null);
      if (!response.ok || !json) {
        setError(json?.error?.message ?? "Could not load moderation data.");
        return;
      }
      setData(json as AdminModerationDashboardDTO);
    } catch {
      setError("Network error while refreshing moderation dashboard.");
    } finally {
      setLoading(false);
    }
  }

  async function handleAction(
    reportId: string,
    action: "HIDE_CONTENT" | "RESTORE_CONTENT" | "DISMISS",
  ) {
    setBusyReportId(reportId);
    try {
      const response = await fetch(`/api/admin/reports/${reportId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await response.json().catch(() => null);
      if (!response.ok) {
        toast.error(json?.error?.message ?? "Could not apply moderation action.");
        return;
      }
      const message =
        action === "HIDE_CONTENT"
          ? "Content hidden and report resolved."
          : action === "RESTORE_CONTENT"
            ? "Content restored and report resolved."
            : "Report dismissed.";
      toast.success(message);
      await refresh(statusFilter);
    } catch {
      toast.error("Network error while updating report.");
    } finally {
      setBusyReportId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Open reports
          </p>
          <p className="mt-1 text-2xl font-bold text-stone-900 dark:text-stone-100">
            {data.counts.openReports}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Hidden posts
          </p>
          <p className="mt-1 text-2xl font-bold text-stone-900 dark:text-stone-100">
            {data.counts.hiddenPosts}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Hidden comments
          </p>
          <p className="mt-1 text-2xl font-bold text-stone-900 dark:text-stone-100">
            {data.counts.hiddenComments}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Moderation logs
          </p>
          <p className="mt-1 text-2xl font-bold text-stone-900 dark:text-stone-100">
            {data.counts.totalLogs}
          </p>
        </div>
      </div>

      {error ? <ErrorBanner message={error} /> : null}

      <section aria-labelledby="reports-heading">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2
            id="reports-heading"
            className="font-serif text-xl font-bold text-stone-900 dark:text-stone-100"
          >
            Reports Queue
          </h2>
          <div className="flex gap-2 text-xs">
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setStatusFilter("OPEN");
                refresh("OPEN");
              }}
              className={`rounded-full px-3 py-1 font-medium ${
                statusFilter === "OPEN"
                  ? "bg-teal-700 text-white"
                  : "border border-stone-300 bg-white text-stone-700 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300"
              }`}
            >
              Open
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setStatusFilter("ALL");
                refresh("ALL");
              }}
              className={`rounded-full px-3 py-1 font-medium ${
                statusFilter === "ALL"
                  ? "bg-teal-700 text-white"
                  : "border border-stone-300 bg-white text-stone-700 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300"
              }`}
            >
              All
            </button>
          </div>
        </div>

        {data.reports.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-600 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-400">
            No {statusFilter === "OPEN" ? "open " : ""}reports to review.
          </div>
        ) : (
          <div className="space-y-3">
            {data.reports.map((report) => {
              const isBusy = busyReportId === report.id;
              return (
                <article
                  key={report.id}
                  className="rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full border border-stone-300 bg-stone-100 px-2.5 py-0.5 font-medium text-stone-800 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200">
                      {report.targetType}
                    </span>
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-medium text-amber-900">
                      {report.reason}
                    </span>
                    <span className="text-stone-500 dark:text-stone-400">
                      Status: <strong>{report.status}</strong>
                    </span>
                    {report.targetIsHidden ? (
                      <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 font-medium text-red-800">
                        Currently hidden
                      </span>
                    ) : null}
                  </div>

                  <p className="mt-2 break-words text-sm font-medium text-stone-900 dark:text-stone-100">
                    {report.targetPreview}
                  </p>
                  {report.details ? (
                    <p className="mt-1 break-words text-xs text-stone-600 dark:text-stone-400">
                      Reporter note: {report.details}
                    </p>
                  ) : null}

                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
                    <span>Reported by {report.reporter.name}</span>
                    {report.postSlug ? (
                      <Link
                        href={`/posts/${report.postSlug}`}
                        className="font-medium text-teal-700 underline dark:text-teal-400"
                      >
                        View post
                      </Link>
                    ) : null}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAction(report.id, "HIDE_CONTENT")}
                      className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60"
                    >
                      {isBusy ? "Working..." : "Hide content"}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAction(report.id, "RESTORE_CONTENT")}
                      className="rounded-lg border border-teal-700/40 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100 disabled:opacity-60 dark:border-teal-600 dark:bg-teal-950 dark:text-teal-200"
                    >
                      Restore content
                    </button>
                    {report.status === "OPEN" ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAction(report.id, "DISMISS")}
                        className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100 disabled:opacity-60 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200"
                      >
                        Dismiss
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="mod-log-heading">
        <h2
          id="mod-log-heading"
          className="mb-3 font-serif text-xl font-bold text-stone-900 dark:text-stone-100"
        >
          Moderation Log
        </h2>
        {data.logs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-center text-sm text-stone-600 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-400">
            No moderation actions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
            <table className="w-full min-w-[480px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-stone-600 dark:border-stone-800 dark:bg-stone-800 dark:text-stone-300">
                  <th className="px-4 py-2.5 font-semibold">Action</th>
                  <th className="px-4 py-2.5 font-semibold">Target</th>
                  <th className="px-4 py-2.5 font-semibold">Admin</th>
                  <th className="px-4 py-2.5 font-semibold">When</th>
                </tr>
              </thead>
              <tbody>
                {data.logs.map((log) => (
                  <tr
                    key={log.id}
                    className="border-b border-stone-100 last:border-b-0 dark:border-stone-800"
                  >
                    <td className="px-4 py-2.5 font-mono font-medium text-stone-900 dark:text-stone-100">
                      {log.action}
                    </td>
                    <td className="px-4 py-2.5 text-stone-600 dark:text-stone-400">
                      {log.targetType} ({log.targetId.slice(-6)})
                    </td>
                    <td className="px-4 py-2.5 text-stone-700 dark:text-stone-300">
                      {log.actor.name}
                    </td>
                    <td className="px-4 py-2.5 text-stone-500 dark:text-stone-400">
                      {new Date(log.createdAt).toLocaleString("en-US")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
