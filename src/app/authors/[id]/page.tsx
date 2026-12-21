import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/EmptyState";
import { Pagination } from "@/components/Pagination";
import { PostCard } from "@/components/PostCard";
import { SiteHeader } from "@/components/SiteHeader";
import { queryAuthorProfile } from "@/lib/posts";
import { getCurrentUser, parseObjectId } from "@/lib/security";
import { paginationQuerySchema } from "@/schemas/extra.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

interface AuthorPageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstString(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const authorObjectId = parseObjectId(id);
  if (!authorObjectId) {
    return { title: "Author not found" };
  }
  const profile = await queryAuthorProfile(authorObjectId, {
    page: 1,
    limit: 1,
  });
  if (!profile) {
    return { title: "Author not found" };
  }
  return {
    title: profile.author.name,
    description:
      profile.author.bio ||
      `Read published posts by ${profile.author.name} on Inkwell.`,
  };
}

export default async function AuthorProfilePage({
  params,
  searchParams,
}: AuthorPageProps) {
  const { id } = await params;
  const authorObjectId = parseObjectId(id);
  if (!authorObjectId) {
    notFound();
  }

  const rawParams = await searchParams;
  const parsed = paginationQuerySchema.safeParse({
    page: firstString(rawParams.page),
    limit: "10",
  });
  const pagination = parsed.success ? parsed.data : { page: 1, limit: 10 };

  const [viewer, profile] = await Promise.all([
    getCurrentUser().catch(() => null),
    queryAuthorProfile(authorObjectId, pagination),
  ]);

  if (!profile) {
    notFound();
  }

  const joinedLabel = profile.author.joinedAt
    ? new Date(profile.author.joinedAt).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
      })
    : null;

  return (
    <div>
      <SiteHeader user={viewer} />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-6">
          <Link
            href="/"
            className="text-sm font-medium text-teal-700 hover:text-teal-900 dark:text-teal-400"
          >
            ← Back to feed
          </Link>
        </div>

        <header className="mb-8 rounded-xl border border-stone-200 bg-white p-6 dark:border-stone-800 dark:bg-stone-900">
          <h1 className="font-serif text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
            {profile.author.name}
          </h1>
          {profile.author.bio ? (
            <p className="mt-2 max-w-2xl break-words text-sm leading-relaxed text-stone-600 dark:text-stone-300">
              {profile.author.bio}
            </p>
          ) : (
            <p className="mt-2 text-sm italic text-stone-500 dark:text-stone-400">
              No bio added yet.
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
            <span>
              <strong className="text-stone-800 dark:text-stone-200">
                {profile.posts.total}
              </strong>{" "}
              {profile.posts.total === 1 ? "published post" : "published posts"}
            </span>
            {joinedLabel ? <span>Joined {joinedLabel}</span> : null}
          </div>
        </header>

        <section aria-label="Published posts by author" className="space-y-4">
          {profile.posts.items.length === 0 ? (
            <EmptyState
              title="No published posts yet"
              description={`${profile.author.name} has not published any public posts yet.`}
              actionLabel="Browse feed"
              actionHref="/"
            />
          ) : (
            profile.posts.items.map((post) => (
              <PostCard key={post.id} post={post} />
            ))
          )}
        </section>

        <Pagination
          basePath={`/authors/${profile.author.id}`}
          page={profile.posts.page}
          totalPages={profile.posts.totalPages}
        />
      </main>
    </div>
  );
}
