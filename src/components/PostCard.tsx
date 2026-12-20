import Link from "next/link";
import { isSafeImageUrl } from "@/lib/markdown";
import type { PostSummaryDTO } from "@/lib/posts";

function formatDate(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function PostCard({ post }: { post: PostSummaryDTO }) {
  const safeCover =
    post.coverImageUrl && isSafeImageUrl(post.coverImageUrl)
      ? post.coverImageUrl
      : null;

  return (
    <article className="group rounded-xl border border-stone-200 bg-white p-5 transition-colors hover:border-teal-700/40 sm:p-6 dark:border-stone-800 dark:bg-stone-900 dark:hover:border-teal-500/40">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
            <Link
              href={`/authors/${post.author.id}`}
              className="font-medium text-stone-700 hover:text-teal-700 hover:underline dark:text-stone-200 dark:hover:text-teal-400"
            >
              {post.author.name}
            </Link>
            <span aria-hidden="true">·</span>
            <time dateTime={post.publishedAt ?? post.createdAt}>
              {formatDate(post.publishedAt ?? post.createdAt)}
            </time>
            <span aria-hidden="true">·</span>
            <span>{post.readingTimeLabel}</span>
          </div>

          <h2 className="mt-2 font-serif text-xl font-bold leading-snug tracking-tight text-stone-900 sm:text-2xl dark:text-stone-100">
            <Link
              href={`/posts/${post.slug}`}
              className="break-words transition-colors group-hover:text-teal-700 dark:group-hover:text-teal-400"
            >
              {post.title}
            </Link>
          </h2>

          <p className="mt-2 break-words text-sm leading-relaxed text-stone-600 dark:text-stone-400">
            {post.excerpt}
          </p>

          {post.tags.length > 0 ? (
            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Post tags">
              {post.tags.map((tag) => (
                <li key={tag}>
                  <Link
                    href={`/?tag=${encodeURIComponent(tag)}`}
                    className="inline-flex items-center rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-xs font-medium text-stone-700 transition-colors hover:border-teal-700/40 hover:bg-teal-50 hover:text-teal-800 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300 dark:hover:border-teal-500/40 dark:hover:text-teal-300"
                  >
                    #{tag}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {safeCover ? (
          <Link
            href={`/posts/${post.slug}`}
            className="block w-full shrink-0 overflow-hidden rounded-lg border border-stone-200 sm:w-40 dark:border-stone-700"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={safeCover}
              alt=""
              loading="lazy"
              className="aspect-[16/10] w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
            />
          </Link>
        ) : null}
      </div>
    </article>
  );
}
