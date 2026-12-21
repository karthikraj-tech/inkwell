import Link from "next/link";
import { redirect } from "next/navigation";
import { ObjectId } from "mongodb";
import { DashboardPostRow } from "@/components/DashboardPostRow";
import { EmptyState } from "@/components/EmptyState";
import { Pagination } from "@/components/Pagination";
import { ProfileBioForm } from "@/components/ProfileBioForm";
import { SiteHeader } from "@/components/SiteHeader";
import { getMongoDb } from "@/lib/db";
import { queryMyPosts } from "@/lib/posts";
import { getCurrentUser } from "@/lib/security";
import { listMyPostsQuerySchema } from "@/schemas/post.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

interface DashboardPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstString(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const rawParams = await searchParams;
  const parsed = listMyPostsQuerySchema.safeParse({
    status: firstString(rawParams.status),
    page: firstString(rawParams.page),
    limit: "10",
  });

  const filters = parsed.success
    ? parsed.data
    : { status: undefined, page: 1, limit: 10 };

  const [result, userDoc] = await Promise.all([
    queryMyPosts(user.id, filters),
    getMongoDb().then((db) =>
      db
        .collection("user")
        .findOne(
          { _id: new ObjectId(user.id) },
          { projection: { bio: 1 } },
        ),
    ),
  ]);
  const initialBio = typeof userDoc?.bio === "string" ? userDoc.bio : "";

  const tabs: Array<{ label: string; value: string | undefined }> = [
    { label: "All", value: undefined },
    { label: "Drafts", value: "DRAFT" },
    { label: "Published", value: "PUBLISHED" },
  ];

  return (
    <div>
      <SiteHeader user={user} />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl font-bold tracking-tight text-stone-900">
              My Posts
            </h1>
            <p className="mt-1 text-sm text-stone-600">
              Manage your drafts and published stories.
            </p>
          </div>
          <Link
            href="/posts/new"
            className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800"
          >
            New post
          </Link>
        </div>

        <div className="mt-6">
          <ProfileBioForm initialBio={initialBio} />
        </div>

        <nav
          aria-label="Filter posts by status"
          className="mt-6 flex flex-wrap gap-2 border-b border-stone-200 pb-3 text-sm"
        >
          {tabs.map((tab) => {
            const active = filters.status === tab.value;
            const href = tab.value
              ? `/dashboard?status=${tab.value}`
              : "/dashboard";
            return (
              <Link
                key={tab.label}
                href={href}
                className={`rounded-full px-3.5 py-1.5 font-medium transition-colors ${
                  active
                    ? "bg-teal-700 text-white"
                    : "border border-stone-200 bg-white text-stone-700 hover:border-teal-700/40 hover:text-teal-800"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>

        <section className="mt-6 space-y-3" aria-label="Your posts">
          {result.items.length === 0 ? (
            <EmptyState
              title={
                filters.status === "DRAFT"
                  ? "No drafts right now"
                  : filters.status === "PUBLISHED"
                    ? "No published posts yet"
                    : "You haven't written any posts yet"
              }
              description="Start writing your first article in Markdown and save it as a draft or publish when ready."
              actionLabel="Write a post"
              actionHref="/posts/new"
            />
          ) : (
            result.items.map((post) => (
              <DashboardPostRow key={post.id} post={post} />
            ))
          )}
        </section>

        <Pagination
          basePath="/dashboard"
          page={result.page}
          totalPages={result.totalPages}
          searchParams={{ status: filters.status }}
        />
      </main>
    </div>
  );
}
