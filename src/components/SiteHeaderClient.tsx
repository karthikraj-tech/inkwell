"use client";

import Link from "next/link";
import { useState } from "react";
import { LogoutButton } from "@/components/LogoutButton";

interface SiteHeaderClientProps {
  user: {
    name: string;
    role: "USER" | "ADMIN";
  } | null;
}

export function SiteHeaderClient({ user }: SiteHeaderClientProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="border-b border-stone-200 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 text-xl font-bold tracking-tight text-stone-900"
          onClick={() => setMenuOpen(false)}
        >
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 rounded-full bg-teal-700"
          />
          <span>Inkwell</span>
        </Link>

        {/* Desktop navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-4 text-sm sm:flex"
        >
          <Link
            href="/"
            className="font-medium text-stone-700 transition-colors hover:text-teal-700"
          >
            Feed
          </Link>
          {user ? (
            <>
              <Link
                href="/dashboard"
                className="font-medium text-stone-700 transition-colors hover:text-teal-700"
              >
                My Posts
              </Link>
              <Link
                href="/posts/new"
                className="rounded-lg bg-teal-700 px-3.5 py-1.5 font-medium text-white transition-colors hover:bg-teal-800"
              >
                Write
              </Link>
              <span className="max-w-[140px] truncate text-stone-500">
                {user.name}
                {user.role === "ADMIN" ? " · Admin" : ""}
              </span>
              <LogoutButton className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-800 transition-colors hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-60" />
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 font-medium text-stone-800 transition-colors hover:bg-stone-100"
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

        {/* Mobile menu toggle (360px friendly) */}
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav"
          className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-800 hover:bg-stone-100 sm:hidden"
        >
          {menuOpen ? "Close" : "Menu"}
        </button>
      </div>

      {menuOpen ? (
        <nav
          id="mobile-nav"
          aria-label="Mobile navigation"
          className="border-t border-stone-200 bg-white px-4 py-3 sm:hidden"
        >
          <div className="flex flex-col gap-2.5 text-sm">
            <Link
              href="/"
              onClick={() => setMenuOpen(false)}
              className="rounded-md px-2 py-1.5 font-medium text-stone-800 hover:bg-stone-100"
            >
              Feed
            </Link>
            {user ? (
              <>
                <Link
                  href="/dashboard"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-md px-2 py-1.5 font-medium text-stone-800 hover:bg-stone-100"
                >
                  My Posts
                </Link>
                <Link
                  href="/posts/new"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-lg bg-teal-700 px-3 py-2 text-center font-medium text-white hover:bg-teal-800"
                >
                  Write a post
                </Link>
                <div className="mt-1 flex items-center justify-between gap-2 border-t border-stone-200 pt-2.5">
                  <span className="min-w-0 truncate text-xs text-stone-600">
                    {user.name} ({user.role})
                  </span>
                  <LogoutButton className="shrink-0 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100 disabled:opacity-60" />
                </div>
              </>
            ) : (
              <div className="flex flex-col gap-2 pt-1">
                <Link
                  href="/login"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-lg border border-stone-300 px-3 py-2 text-center font-medium text-stone-800 hover:bg-stone-100"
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
