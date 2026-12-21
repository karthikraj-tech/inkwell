import { ObjectId } from "mongodb";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CommentSection } from "@/components/CommentSection";
import { DeletePostButton } from "@/components/DeletePostButton";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { PostEngagementBar } from "@/components/PostEngagementBar";
import { SiteHeader } from "@/components/SiteHeader";
import { queryPostComments } from "@/lib/comments";
import { getAuthUrl } from "@/lib/env";
import { isSafeImageUrl } from "@/lib/markdown";
import { getPostEngagement, getPostForViewerBySlug } from "@/lib/posts";
import { getCurrentUser } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

function formatArticleDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  // Metadata only exposes publicly visible published posts (never drafts or hidden posts).
  const post = await getPostForViewerBySlug(slug, null);

  if (!post || post.status !== "PUBLISHED" || post.isHidden) {
    return {
      title: "Post not found",
      robots: { index: false, follow: false },
    };
  }

  const baseUrl = getAuthUrl();
  const canonicalUrl = `${baseUrl}/posts/${post.slug}`;
  const safeImage =
    post.coverImageUrl && isSafeImageUrl(post.coverImageUrl)
      ? post.coverImageUrl
      : undefined;

  return {
    title: post.title,
    description: post.excerpt,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      type: "article",
      title: post.title,
      description: post.excerpt,
      url: canonicalUrl,
      siteName: "Inkwell",
      publishedTime: post.publishedAt ?? post.createdAt,
      modifiedTime: post.updatedAt,
      tags: post.tags,
      ...(safeImage ? { images: [{ url: safeImage, alt: post.title }] } : {}),
    },
    twitter: {
      card: safeImage ? "summary_large_image" : "summary",
      title: post.title,
      description: post.excerpt,
      ...(safeImage ? { images: [safeImage] } : {}),
    },
  };
}

export default async function PostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const user = await getCurrentUser().catch(() => null);
  const post = await getPostForViewerBySlug(slug, user);

  if (!post) {
    notFound();
  }

  const isAuthor = user !== null && user.id === post.author.id;
  const isAdmin = user !== null && user.role === "ADMIN";
  const canDelete = isAuthor || isAdmin;
  const isPubliclyVisible = post.status === "PUBLISHED" && !post.isHidden;
  const safeCover =
    post.coverImageUrl && isSafeImageUrl(post.coverImageUrl)
      ? post.coverImageUrl
      : null;

  const [initialComments, engagement] = isPubliclyVisible
    ? await Promise.all([
        queryPostComments(new ObjectId(post.id), user, {
          page: 1,
          limit: 10,
          replyLimit: 20,
        }),
        getPostEngagement(post.id, user?.id ?? null),
      ])
    : [null, null];

  return (
    <div>
      <SiteHeader user={user} />
      <main className="mx-auto max-w-[70ch] px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-6">
          <Link
            href="/"
            className="text-sm font-medium text-teal-700 hover:text-teal-900 dark:text-teal-400"
          >
            ← Back to feed
          </Link>
        </div>

        {post.isHidden ? (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
            <strong>Hidden by Admin:</strong> This post is hidden from public
            pages, feeds, search, and sitemap. Only an Admin can restore it.
          </div>
        ) : post.status === "DRAFT" ? (
          <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <strong>Private draft:</strong> Only you can see this post until you
            publish it.
          </div>
        ) : null}

        <article>
          <header className="border-b border-stone-200 pb-6 dark:border-stone-800">
            {post.tags.length > 0 ? (
              <ul className="mb-3 flex flex-wrap gap-2" aria-label="Post tags">
                {post.tags.map((tag) => (
                  <li key={tag}>
                    <Link
                      href={`/?tag=${encodeURIComponent(tag)}`}
                      className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950 dark:text-teal-300"
                    >
                      #{tag}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}

            <h1 className="break-words font-serif text-3xl font-bold leading-tight tracking-tight text-stone-900 sm:text-4xl dark:text-stone-100">
              {post.title}
            </h1>

            <p className="mt-3 break-words text-base leading-relaxed text-stone-600 dark:text-stone-400">
              {post.excerpt}
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-stone-600 dark:text-stone-400">
                <Link
                  href={`/authors/${post.author.id}`}
                  className="font-semibold text-stone-900 hover:text-teal-700 hover:underline dark:text-stone-100 dark:hover:text-teal-400"
                >
                  {post.author.name}
                </Link>
                <span aria-hidden="true">·</span>
                <time dateTime={post.publishedAt ?? post.createdAt}>
                  {formatArticleDate(post.publishedAt ?? post.createdAt)}
                </time>
                <span aria-hidden="true">·</span>
                <span>{post.readingTimeLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="text-xs text-stone-500">v{post.version}</span>
              </div>

              {isAuthor || canDelete ? (
                <div className="flex flex-wrap items-center gap-2">
                  {isAuthor ? (
                    <Link
                      href={`/posts/${post.slug}/edit`}
                      className="rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-sm font-medium text-stone-800 transition-colors hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700"
                    >
                      Edit
                    </Link>
                  ) : null}
                  {canDelete ? (
                    <DeletePostButton
                      postId={post.id}
                      postTitle={post.title}
                      redirectTo={isAuthor ? "/dashboard" : "/"}
                    />
                  ) : null}
                </div>
              ) : null}
            </div>
          </header>

          {safeCover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={safeCover}
              alt=""
              className="mt-8 aspect-[16/9] w-full rounded-xl border border-stone-200 object-cover dark:border-stone-800"
            />
          ) : null}

          <div className="mt-8">
            <MarkdownRenderer content={post.content} />
          </div>
        </article>

        {isPubliclyVisible && engagement ? (
          <PostEngagementBar
            postId={post.id}
            isSignedIn={Boolean(user)}
            isAuthor={isAuthor}
            initialLikeCount={engagement.likeCount}
            initialLiked={engagement.liked}
            initialBookmarked={engagement.bookmarked}
          />
        ) : null}

        {initialComments ? (
          <CommentSection
            postId={post.id}
            postAuthorId={post.author.id}
            currentUser={
              user
                ? { id: user.id, name: user.name, role: user.role }
                : null
            }
            initialComments={initialComments}
          />
        ) : (
          <div className="mt-10 rounded-xl border border-dashed border-stone-300 bg-white p-5 text-sm text-stone-600 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-400">
            {post.isHidden
              ? "Comments are paused while this post is hidden by an Admin."
              : "Comments are enabled once this post is published."}
          </div>
        )}
      </main>
    </div>
  );
}
