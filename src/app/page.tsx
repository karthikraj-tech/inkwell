import { EmptyState } from "@/components/EmptyState";
import { FeedControls } from "@/components/FeedControls";
import { Pagination } from "@/components/Pagination";
import { PostCard } from "@/components/PostCard";
import { SiteHeader } from "@/components/SiteHeader";
import { queryPublicPosts, queryPublishedTags } from "@/lib/posts";
import { getCurrentUser } from "@/lib/security";
import { listPostsQuerySchema } from "@/schemas/post.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstString(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const rawParams = await searchParams;
  const parsed = listPostsQuerySchema.safeParse({
    q: firstString(rawParams.q),
    tag: firstString(rawParams.tag),
    sort: firstString(rawParams.sort),
    page: firstString(rawParams.page),
    limit: firstString(rawParams.limit) ?? "6",
  });

  const filters = parsed.success
    ? parsed.data
    : { q: undefined, tag: undefined, sort: "newest" as const, page: 1, limit: 6 };

  const [user, feed, availableTags] = await Promise.all([
    getCurrentUser().catch(() => null),
    queryPublicPosts(filters),
    queryPublishedTags(12),
  ]);

  const hasActiveFilters = Boolean(filters.q || filters.tag);

  return (
    <div>
      <SiteHeader user={user} />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <header className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700">
            The Inkwell Journal
          </p>
          <h1 className="mt-2 font-serif text-3xl font-bold tracking-tight text-stone-900 sm:text-4xl">
            Ideas, guides, and conversations.
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-stone-600 sm:text-base">
            Explore published stories on software, databases, and design. Sign
            in to write your own post or join the discussion.
          </p>
        </header>

        <FeedControls
          key={filters.q ?? ""}
          q={filters.q ?? ""}
          tag={filters.tag ?? ""}
          sort={filters.sort}
          availableTags={availableTags}
        />

        <section className="mt-8" aria-label="Published posts">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
            <p>
              Showing <strong className="text-stone-800">{feed.items.length}</strong>{" "}
              of <strong className="text-stone-800">{feed.total}</strong>{" "}
              {feed.total === 1 ? "published post" : "published posts"}
              {filters.tag ? (
                <>
                  {" "}
                  in <span className="font-medium text-teal-700">#{filters.tag}</span>
                </>
              ) : null}
              {filters.q ? (
                <>
                  {" "}
                  matching <span className="font-medium text-stone-800">&ldquo;{filters.q}&rdquo;</span>
                </>
              ) : null}
            </p>
          </div>

          {feed.items.length === 0 ? (
            <EmptyState
              title={
                hasActiveFilters
                  ? "No matching posts found"
                  : "No published posts yet"
              }
              description={
                hasActiveFilters
                  ? "Try clearing your search or choosing a different topic tag."
                  : user
                    ? "Be the first to publish a story on Inkwell."
                    : "Check back soon, or register an account to write the first post."
              }
              actionLabel={
                hasActiveFilters
                  ? "Clear filters"
                  : user
                    ? "Write a post"
                    : "Register"
              }
              actionHref={
                hasActiveFilters ? "/" : user ? "/posts/new" : "/register"
              }
            />
          ) : (
            <div className="space-y-4">
              {feed.items.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </div>
          )}

          <Pagination
            basePath="/"
            page={feed.page}
            totalPages={feed.totalPages}
            searchParams={{
              q: filters.q,
              tag: filters.tag,
              sort: filters.sort === "oldest" ? "oldest" : undefined,
            }}
          />
        </section>
      </main>
    </div>
  );
}
