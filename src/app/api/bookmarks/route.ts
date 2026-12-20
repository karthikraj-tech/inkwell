import { jsonSuccess } from "@/lib/api-response";
import { queryUserBookmarks, validationErrorResponse } from "@/lib/posts";
import { requireUser } from "@/lib/security";
import { paginationQuerySchema } from "@/schemas/extra.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/bookmarks
 * Returns the signed-in user's private bookmarks (visible published posts only).
 */
export async function GET(request: Request): Promise<Response> {
  const authResult = await requireUser(request);
  if (!authResult.ok) return authResult.response;

  const url = new URL(request.url);
  const rawQuery: Record<string, string> = {};
  for (const [key, value] of url.searchParams.entries()) {
    rawQuery[key] = value;
  }

  const parsed = paginationQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, 400);
  }

  const result = await queryUserBookmarks(authResult.user.id, parsed.data);
  return jsonSuccess(result);
}
