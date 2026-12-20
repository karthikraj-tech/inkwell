import { jsonError, jsonSuccess } from "@/lib/api-response";
import { queryAuthorProfile, validationErrorResponse } from "@/lib/posts";
import { parseObjectId } from "@/lib/security";
import { paginationQuerySchema } from "@/schemas/extra.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/users/[id]
 * Public author profile: returns name, bio, joinedAt, and visible published posts.
 * Never returns email or secrets.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  const authorObjectId = parseObjectId(id);
  if (!authorObjectId) {
    return jsonError(400, "INVALID_ID", "Invalid author ID.");
  }

  const url = new URL(request.url);
  const rawQuery: Record<string, string> = {};
  for (const [key, value] of url.searchParams.entries()) {
    rawQuery[key] = value;
  }

  const parsed = paginationQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, 400);
  }

  const profile = await queryAuthorProfile(authorObjectId, parsed.data);
  if (!profile) {
    return jsonError(404, "NOT_FOUND", "Author not found.");
  }

  return jsonSuccess(profile);
}
