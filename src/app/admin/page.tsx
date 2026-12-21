import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminModerationDashboard } from "@/components/AdminModerationDashboard";
import { SiteHeader } from "@/components/SiteHeader";
import { getAdminModerationData } from "@/lib/moderation";
import { getCurrentUser } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  // Server-side ADMIN verification reading the fresh role from MongoDB.
  if (user.role !== "ADMIN") {
    return (
      <div>
        <SiteHeader user={user} />
        <main className="mx-auto max-w-xl px-4 py-16 text-center">
          <p className="text-sm font-semibold uppercase tracking-widest text-teal-700 dark:text-teal-400">
            403
          </p>
          <h1 className="mt-2 font-serif text-2xl font-bold text-stone-900 dark:text-stone-100">
            Admin access required
          </h1>
          <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
            You do not have permission to view the moderation dashboard.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
          >
            Back to feed
          </Link>
        </main>
      </div>
    );
  }

  const initialData = await getAdminModerationData("OPEN");

  return (
    <div>
      <SiteHeader user={user} />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <header className="mb-8">
          <h1 className="font-serif text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
            Moderation Dashboard
          </h1>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Review user reports, hide or restore content, and inspect the audit
            log.
          </p>
        </header>

        <AdminModerationDashboard initialData={initialData} />
      </main>
    </div>
  );
}
