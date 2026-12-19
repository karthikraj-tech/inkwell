import { jsonSuccess } from "@/lib/api-response";
import { getPostForViewerBySlug, postNotFoundResponse } from "@/lib/posts";
import { getCurrentUser } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/posts/by-slug/[slug]
 * Returns a PUBLISHED post to anyone, or a DRAFT post only to its author.
 * Someone else's draft always returns 404.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await params;
  const viewer = await getCurrentUser(request.headers);
  const post = await getPostForViewerBySlug(slug, viewer);

  if (!post) {
    return postNotFoundResponse();
  }

  return jsonSuccess({ post });
}
