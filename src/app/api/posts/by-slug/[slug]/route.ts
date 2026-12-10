import { jsonSuccess } from "@/lib/api-response";
import { connectToDatabase } from "@/lib/db";
import {
  lookupAuthorNames,
  postNotFoundResponse,
  serializePostDetail,
} from "@/lib/posts";
import { getCurrentUser } from "@/lib/security";
import { PostModel } from "@/models/post.model";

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
  const { slug: rawSlug } = await params;
  const slug = rawSlug.trim().toLowerCase();
  if (!slug) {
    return postNotFoundResponse();
  }

  await connectToDatabase();

  const post = await PostModel.findOne({ slug }).lean();
  if (!post) {
    return postNotFoundResponse();
  }

  if (post.status !== "PUBLISHED") {
    const viewer = await getCurrentUser(request.headers);
    if (!viewer || viewer.id !== post.authorId.toString()) {
      return postNotFoundResponse();
    }
  }

  const authorNames = await lookupAuthorNames([post.authorId]);
  return jsonSuccess({ post: serializePostDetail(post, authorNames) });
}
