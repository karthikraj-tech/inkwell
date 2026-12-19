import { jsonSuccess } from "@/lib/api-response";
import { queryMyPosts, validationErrorResponse } from "@/lib/posts";
import { requireUser } from "@/lib/security";
import { listMyPostsQuerySchema } from "@/schemas/post.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/posts/mine
 * Lists the signed-in author's own posts (drafts and published).
 */
export async function GET(request: Request): Promise<Response> {
  const authResult = await requireUser(request);
  if (!authResult.ok) {
    return authResult.response;
  }

  const url = new URL(request.url);
  const rawQuery: Record<string, string> = {};
  for (const [key, value] of url.searchParams.entries()) {
    rawQuery[key] = value;
  }

  const parsed = listMyPostsQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, 400);
  }

  const result = await queryMyPosts(authResult.user.id, parsed.data);
  return jsonSuccess(result);
}
