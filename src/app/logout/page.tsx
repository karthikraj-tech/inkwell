import Link from "next/link";
import { LogoutButton } from "@/components/LogoutButton";
import { getCurrentUser } from "@/lib/security";

export const dynamic = "force-dynamic";

export default async function LogoutPage() {
  const user = await getCurrentUser();

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-12">
      <div className="w-full max-w-md rounded-lg border border-zinc-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-semibold text-zinc-900">Sign out</h1>
        {user ? (
          <div className="mt-3 space-y-4">
            <p className="text-sm text-zinc-600">
              You are signed in as{" "}
              <span className="font-medium text-zinc-900">{user.name}</span> (
              {user.email}) with role{" "}
              <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-xs text-zinc-800">
                {user.role}
              </span>
              .
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <LogoutButton />
              <Link
                href="/"
                className="text-sm font-medium text-zinc-700 underline hover:text-zinc-900"
              >
                Back to home
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-4">
            <p className="text-sm text-zinc-600">You are currently signed out.</p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/login"
                className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100"
              >
                Register
              </Link>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
