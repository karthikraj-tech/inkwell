"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";

interface FeedControlsProps {
  q: string;
  tag: string;
  sort: "newest" | "oldest";
  availableTags: string[];
}

export function FeedControls({
  q,
  tag,
  sort,
  availableTags,
}: FeedControlsProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [searchInput, setSearchInput] = useState(q);

  function navigateWithParams(next: {
    q?: string;
    tag?: string;
    sort?: "newest" | "oldest";
  }) {
    const params = new URLSearchParams();
    const resolvedQ = (next.q ?? q).trim();
    const resolvedTag = (next.tag ?? tag).trim();
    const resolvedSort = next.sort ?? sort;

    if (resolvedQ) params.set("q", resolvedQ);
    if (resolvedTag) params.set("tag", resolvedTag);
    if (resolvedSort === "oldest") params.set("sort", "oldest");

    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `/?${qs}` : "/");
    });
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigateWithParams({ q: searchInput });
  }

  const hasFilters = Boolean(q || tag || sort === "oldest");

  return (
    <section
      aria-label="Filter and search posts"
      className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5"
    >
      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        <div className="min-w-0 flex-1">
          <label
            htmlFor="feed-search"
            className="block text-xs font-semibold uppercase tracking-wide text-stone-600"
          >
            Search posts
          </label>
          <input
            id="feed-search"
            name="q"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by keyword, topic, or tag..."
            className="mt-1 w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:border-teal-700 focus:bg-white"
          />
        </div>

        <div className="w-full sm:w-40">
          <label
            htmlFor="feed-sort"
            className="block text-xs font-semibold uppercase tracking-wide text-stone-600"
          >
            Sort
          </label>
          <select
            id="feed-sort"
            value={sort}
            disabled={isPending}
            onChange={(e) =>
              navigateWithParams({
                sort: e.target.value === "oldest" ? "oldest" : "newest",
              })
            }
            className="mt-1 w-full rounded-lg border border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-900 focus:border-teal-700 focus:bg-white disabled:opacity-60"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={isPending}
            className="flex-1 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none"
          >
            {isPending ? "Searching..." : "Search"}
          </button>
          {hasFilters ? (
            <button
              type="button"
              disabled={isPending}
              onClick={() => {
                setSearchInput("");
                startTransition(() => router.push("/"));
              }}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-100 disabled:opacity-60"
            >
              Clear
            </button>
          ) : null}
        </div>
      </form>

      {availableTags.length > 0 ? (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
          <span className="text-xs font-medium text-stone-500">Topics:</span>
          <button
            type="button"
            disabled={isPending}
            onClick={() => navigateWithParams({ tag: "" })}
            className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
              !tag
                ? "bg-teal-700 text-white"
                : "border border-stone-200 bg-stone-50 text-stone-700 hover:border-teal-700/40 hover:text-teal-800"
            }`}
          >
            All
          </button>
          {availableTags.map((item) => {
            const active = tag === item;
            return (
              <button
                key={item}
                type="button"
                disabled={isPending}
                onClick={() => navigateWithParams({ tag: active ? "" : item })}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "bg-teal-700 text-white"
                    : "border border-stone-200 bg-stone-50 text-stone-700 hover:border-teal-700/40 hover:text-teal-800"
                }`}
              >
                #{item}
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
