import Link from "next/link";
import { LogoutButton } from "@/components/LogoutButton";
import { SiteHeader } from "@/components/SiteHeader";
import { getCurrentUser } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function LogoutPage() {
  const user = await getCurrentUser();

  return (
    <div>
      <SiteHeader user={user} />
      <main className="mx-auto max-w-md px-4 py-12 sm:py-16">
        <div className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs">
          <h1 className="font-serif text-2xl font-bold text-stone-900">
            Sign out
          </h1>
          {user ? (
            <div className="mt-3 space-y-4">
              <p className="text-sm leading-relaxed text-stone-600">
                You are signed in as{" "}
                <strong className="text-stone-900">{user.name}</strong> (
                {user.email}) with role{" "}
                <span className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-xs text-stone-800">
                  {user.role}
                </span>
                .
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <LogoutButton />
                <Link
                  href="/"
                  className="text-sm font-medium text-teal-700 underline underline-offset-2 hover:text-teal-900"
                >
                  Back to feed
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-3 space-y-4">
              <p className="text-sm text-stone-600">
                You are currently signed out.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/login"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-100"
                >
                  Register
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
