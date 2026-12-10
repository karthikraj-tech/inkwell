import Link from "next/link";
import { LogoutButton } from "@/components/LogoutButton";
import { getCurrentUser } from "@/lib/security";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getCurrentUser().catch(() => null);

  return (
    <div className="min-h-screen bg-zinc-50">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <Link href="/" className="text-xl font-bold tracking-tight text-zinc-900">
            Inkwell
          </Link>
          <nav className="flex flex-wrap items-center gap-3 text-sm">
            {user ? (
              <>
                <span className="text-zinc-600">
                  Signed in as{" "}
                  <strong className="text-zinc-900">{user.name}</strong> (
                  {user.role})
                </span>
                <Link
                  href="/logout"
                  className="text-zinc-700 underline hover:text-zinc-900"
                >
                  Logout screen
                </Link>
                <LogoutButton />
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 font-medium text-zinc-900 hover:bg-zinc-100"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  className="rounded-md bg-zinc-900 px-3 py-1.5 font-medium text-white hover:bg-zinc-700"
                >
                  Register
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-12">
        <section className="rounded-lg border border-zinc-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-semibold text-zinc-900">
            Welcome to Inkwell
          </h1>
          <p className="mt-2 text-sm text-zinc-600">
            Authentication and authorization (Phase 2) are active. Posts and
            comments will be added in Phases 3–5.
          </p>
        </section>
      </main>
    </div>
  );
}
