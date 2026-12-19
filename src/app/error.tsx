"use client";

import Link from "next/link";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-teal-700">
        Something went wrong
      </p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-stone-900">
        We hit an unexpected error
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-stone-600">
        Please try reloading this view. If the problem continues, head back to
        the home feed.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 transition-colors hover:bg-stone-100"
        >
          Go home
        </Link>
      </div>
    </main>
  );
}
