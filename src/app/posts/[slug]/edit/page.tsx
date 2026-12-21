import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MarkdownEditor } from "@/components/MarkdownEditor";
import { SiteHeader } from "@/components/SiteHeader";
import { getPostForViewerBySlug } from "@/lib/posts";
import { getCurrentUser } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function EditPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const { slug } = await params;
  const post = await getPostForViewerBySlug(slug, user);
  if (!post) {
    notFound();
  }

  // Only the post author can edit (even Admins cannot rewrite another user's post).
  if (post.author.id !== user.id) {
    return (
      <div>
        <SiteHeader user={user} />
        <main className="mx-auto max-w-xl px-4 py-16 text-center">
          <p className="text-sm font-semibold uppercase tracking-widest text-teal-700">
            403
          </p>
          <h1 className="mt-2 font-serif text-2xl font-bold text-stone-900">
            You cannot edit this post
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            Only the post&apos;s original author is allowed to make edits.
          </p>
          <Link
            href={`/posts/${post.slug}`}
            className="mt-5 inline-flex rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
          >
            Back to post
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div>
      <SiteHeader user={user} />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <MarkdownEditor mode="edit" initialPost={post} />
      </main>
    </div>
  );
}
