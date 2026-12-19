import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col">
      <SiteHeader user={null} />
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-16 text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-teal-700">
          404
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-stone-900">
          Page not found
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-stone-600">
          The page or post you are looking for does not exist, may have been
          removed, or is currently a private draft.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/"
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800"
          >
            Back to feed
          </Link>
          <Link
            href="/dashboard"
            className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 transition-colors hover:bg-stone-100"
          >
            My Posts
          </Link>
        </div>
      </main>
    </div>
  );
}
