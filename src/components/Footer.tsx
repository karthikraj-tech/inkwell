import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-xs text-stone-500 sm:px-6 dark:text-stone-400">
        <p>Inkwell — Thoughtful writing &amp; focused discussion.</p>
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/" className="hover:text-teal-700 dark:hover:text-teal-400">
            Feed
          </Link>
          <Link
            href="/dashboard"
            className="hover:text-teal-700 dark:hover:text-teal-400"
          >
            My Posts
          </Link>
          <Link
            href="/feed.xml"
            className="hover:text-teal-700 dark:hover:text-teal-400"
          >
            RSS Feed
          </Link>
          <Link
            href="/sitemap.xml"
            className="hover:text-teal-700 dark:hover:text-teal-400"
          >
            Sitemap
          </Link>
        </div>
      </div>
    </footer>
  );
}
