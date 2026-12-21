import { redirect } from "next/navigation";
import { EmptyState } from "@/components/EmptyState";
import { Pagination } from "@/components/Pagination";
import { PostCard } from "@/components/PostCard";
import { SiteHeader } from "@/components/SiteHeader";
import { queryUserBookmarks } from "@/lib/posts";
import { getCurrentUser } from "@/lib/security";
import { paginationQuerySchema } from "@/schemas/extra.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

interface BookmarksPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstString(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function BookmarksPage({
  searchParams,
}: BookmarksPageProps) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const rawParams = await searchParams;
  const parsed = paginationQuerySchema.safeParse({
    page: firstString(rawParams.page),
    limit: "10",
  });
  const filters = parsed.success ? parsed.data : { page: 1, limit: 10 };

  const result = await queryUserBookmarks(user.id, filters);

  return (
    <div>
      <SiteHeader user={user} />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <header className="mb-8">
          <h1 className="font-serif text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
            My Bookmarks
          </h1>
          <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
            Your private reading list of saved posts. Only you can see this page.
          </p>
        </header>

        {result.items.length === 0 ? (
          <EmptyState
            title="No bookmarks yet"
            description="Open any published post and click Bookmark to save it for later."
            actionLabel="Browse feed"
            actionHref="/"
          />
        ) : (
          <div className="space-y-4">
            {result.items.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        )}

        <Pagination
          basePath="/bookmarks"
          page={result.page}
          totalPages={result.totalPages}
        />
      </main>
    </div>
  );
}
