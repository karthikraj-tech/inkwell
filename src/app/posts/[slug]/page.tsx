import { ObjectId } from "mongodb";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CommentSection } from "@/components/CommentSection";
import { DeletePostButton } from "@/components/DeletePostButton";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { SiteHeader } from "@/components/SiteHeader";
import { queryPostComments } from "@/lib/comments";
import { isSafeImageUrl } from "@/lib/markdown";
import { getPostForViewerBySlug } from "@/lib/posts";
import { getCurrentUser } from "@/lib/security";

export const dynamic = "force-dynamic";

function formatArticleDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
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
  const safeCover =
    post.coverImageUrl && isSafeImageUrl(post.coverImageUrl)
      ? post.coverImageUrl
      : null;

  const initialComments =
    post.status === "PUBLISHED"
      ? await queryPostComments(new ObjectId(post.id), user, {
          page: 1,
          limit: 10,
          replyLimit: 20,
        })
      : null;

  return (
    <div>
      <SiteHeader user={user} />
      <main className="mx-auto max-w-[70ch] px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-6">
          <Link
            href="/"
            className="text-sm font-medium text-teal-700 hover:text-teal-900"
          >
            ← Back to feed
          </Link>
        </div>

        {post.status === "DRAFT" ? (
          <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <strong>Private draft:</strong> Only you can see this post until you
            publish it.
          </div>
        ) : null}

        <article>
          <header className="border-b border-stone-200 pb-6">
            {post.tags.length > 0 ? (
              <ul className="mb-3 flex flex-wrap gap-2" aria-label="Post tags">
                {post.tags.map((tag) => (
                  <li key={tag}>
                    <Link
                      href={`/?tag=${encodeURIComponent(tag)}`}
                      className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800 hover:bg-teal-100"
                    >
                      #{tag}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}

            <h1 className="break-words font-serif text-3xl font-bold leading-tight tracking-tight text-stone-900 sm:text-4xl">
              {post.title}
            </h1>

            <p className="mt-3 break-words text-base leading-relaxed text-stone-600">
              {post.excerpt}
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-stone-600">
                <span className="font-semibold text-stone-900">
                  {post.author.name}
                </span>
                <span aria-hidden="true">·</span>
                <time dateTime={post.publishedAt ?? post.createdAt}>
                  {formatArticleDate(post.publishedAt ?? post.createdAt)}
                </time>
                <span aria-hidden="true">·</span>
                <span className="text-xs text-stone-500">v{post.version}</span>
              </div>

              {isAuthor || canDelete ? (
                <div className="flex flex-wrap items-center gap-2">
                  {isAuthor ? (
                    <Link
                      href={`/posts/${post.slug}/edit`}
                      className="rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-sm font-medium text-stone-800 transition-colors hover:bg-stone-100"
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
              className="mt-8 aspect-[16/9] w-full rounded-xl border border-stone-200 object-cover"
            />
          ) : null}

          <div className="mt-8">
            <MarkdownRenderer content={post.content} />
          </div>
        </article>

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
          <div className="mt-10 rounded-xl border border-dashed border-stone-300 bg-white p-5 text-sm text-stone-600">
            Comments are enabled once this post is published.
          </div>
        )}
      </main>
    </div>
  );
}
