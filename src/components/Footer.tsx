import Link from "next/link";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-stone-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-xs text-stone-500 sm:px-6">
        <p>Inkwell — Thoughtful writing &amp; focused discussion.</p>
        <div className="flex items-center gap-4">
          <Link href="/" className="hover:text-teal-700">
            Feed
          </Link>
          <Link href="/dashboard" className="hover:text-teal-700">
            My Posts
          </Link>
        </div>
      </div>
    </footer>
  );
}
