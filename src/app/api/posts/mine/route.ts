import mongoose from "mongoose";
import { jsonSuccess } from "@/lib/api-response";
import { connectToDatabase } from "@/lib/db";
import {
  lookupAuthorNames,
  serializePostSummary,
  validationErrorResponse,
} from "@/lib/posts";
import { requireUser } from "@/lib/security";
import { PostModel } from "@/models/post.model";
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

  const { status, page, limit } = parsed.data;

  await connectToDatabase();

  const filter: Record<string, unknown> = {
    authorId: new mongoose.Types.ObjectId(authResult.user.id),
  };
  if (status) {
    filter.status = status;
  }

  const skip = (page - 1) * limit;

  const [posts, total] = await Promise.all([
    PostModel.find(filter)
      .sort({ updatedAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    PostModel.countDocuments(filter),
  ]);

  const authorNames = await lookupAuthorNames([
    new mongoose.Types.ObjectId(authResult.user.id),
  ]);
  const items = posts.map((post) => serializePostSummary(post, authorNames));
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return jsonSuccess({
    items,
    page,
    limit,
    total,
    totalPages,
  });
}
