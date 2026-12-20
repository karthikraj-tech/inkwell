"use client";

import Link from "next/link";
import { useState } from "react";
import { LogoutButton } from "@/components/LogoutButton";
import { ThemeToggle } from "@/components/ThemeToggle";

interface SiteHeaderClientProps {
  user: {
    name: string;
    role: "USER" | "ADMIN";
  } | null;
}

export function SiteHeaderClient({ user }: SiteHeaderClientProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="border-b border-stone-200 bg-white/95 backdrop-blur-xs dark:border-stone-800 dark:bg-stone-900/95">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3.5 sm:px-6">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100"
          onClick={() => setMenuOpen(false)}
        >
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 rounded-full bg-teal-700 dark:bg-teal-400"
          />
          <span>Inkwell</span>
        </Link>

        {/* Desktop navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-3.5 text-sm sm:flex"
        >
          <Link
            href="/"
            className="font-medium text-stone-700 transition-colors hover:text-teal-700 dark:text-stone-300 dark:hover:text-teal-400"
          >
            Feed
          </Link>
          {user ? (
            <>
              <Link
                href="/bookmarks"
                className="font-medium text-stone-700 transition-colors hover:text-teal-700 dark:text-stone-300 dark:hover:text-teal-400"
              >
                Bookmarks
              </Link>
              <Link
                href="/dashboard"
                className="font-medium text-stone-700 transition-colors hover:text-teal-700 dark:text-stone-300 dark:hover:text-teal-400"
              >
                My Posts
              </Link>
              {user.role === "ADMIN" ? (
                <Link
                  href="/admin"
                  className="font-medium text-teal-700 transition-colors hover:text-teal-900 dark:text-teal-400 dark:hover:text-teal-300"
                >
                  Admin
                </Link>
              ) : null}
              <Link
                href="/posts/new"
                className="rounded-lg bg-teal-700 px-3.5 py-1.5 font-medium text-white transition-colors hover:bg-teal-800"
              >
                Write
              </Link>
              <ThemeToggle />
              <LogoutButton className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-800 transition-colors hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700" />
            </>
          ) : (
            <>
              <ThemeToggle />
              <Link
                href="/login"
                className="rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 font-medium text-stone-800 transition-colors hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-teal-700 px-3.5 py-1.5 font-medium text-white transition-colors hover:bg-teal-800"
              >
                Register
              </Link>
            </>
          )}
        </nav>

        {/* Mobile actions (360px friendly) */}
        <div className="flex items-center gap-2 sm:hidden">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-800 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-200 dark:hover:bg-stone-800"
          >
            {menuOpen ? "Close" : "Menu"}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav
          id="mobile-nav"
          aria-label="Mobile navigation"
          className="border-t border-stone-200 bg-white px-4 py-3 sm:hidden dark:border-stone-800 dark:bg-stone-900"
        >
          <div className="flex flex-col gap-2 text-sm">
            <Link
              href="/"
              onClick={() => setMenuOpen(false)}
              className="rounded-md px-2 py-1.5 font-medium text-stone-800 hover:bg-stone-100 dark:text-stone-200 dark:hover:bg-stone-800"
            >
              Feed
            </Link>
            {user ? (
              <>
                <Link
                  href="/bookmarks"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-md px-2 py-1.5 font-medium text-stone-800 hover:bg-stone-100 dark:text-stone-200 dark:hover:bg-stone-800"
                >
                  Bookmarks
                </Link>
                <Link
                  href="/dashboard"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-md px-2 py-1.5 font-medium text-stone-800 hover:bg-stone-100 dark:text-stone-200 dark:hover:bg-stone-800"
                >
                  My Posts
                </Link>
                {user.role === "ADMIN" ? (
                  <Link
                    href="/admin"
                    onClick={() => setMenuOpen(false)}
                    className="rounded-md px-2 py-1.5 font-medium text-teal-700 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-950"
                  >
                    Admin Dashboard
                  </Link>
                ) : null}
                <Link
                  href="/posts/new"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-lg bg-teal-700 px-3 py-2 text-center font-medium text-white hover:bg-teal-800"
                >
                  Write a post
                </Link>
                <div className="mt-1 flex items-center justify-between gap-2 border-t border-stone-200 pt-2.5 dark:border-stone-800">
                  <span className="min-w-0 truncate text-xs text-stone-600 dark:text-stone-400">
                    {user.name} ({user.role})
                  </span>
                  <LogoutButton className="shrink-0 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100 disabled:opacity-60 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200" />
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-2 pt-1">
                <Link
                  href="/login"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-lg border border-stone-300 px-3 py-2 text-center font-medium text-stone-800 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-200"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-lg bg-teal-700 px-3 py-2 text-center font-medium text-white hover:bg-teal-800"
                >
                  Register
                </Link>
              </div>
            )}
          </div>
        </nav>
      ) : null}
    </header>
  );
}
