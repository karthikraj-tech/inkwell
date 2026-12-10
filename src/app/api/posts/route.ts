import mongoose from "mongoose";
import { jsonError, jsonSuccess } from "@/lib/api-response";
import { connectToDatabase } from "@/lib/db";
import { deriveExcerptFromMarkdown } from "@/lib/markdown";
import {
  isSlugDuplicateError,
  lookupAuthorNames,
  serializePostDetail,
  serializePostSummary,
  validationErrorResponse,
  parseJsonBody,
} from "@/lib/posts";
import { assertTrustedOrigin, requireUser } from "@/lib/security";
import { buildUniqueSlug, slugifyTitle } from "@/lib/slug";
import { PostModel } from "@/models/post.model";
import { createPostSchema, listPostsQuerySchema } from "@/schemas/post.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SLUG_ATTEMPTS = 8;

/**
 * GET /api/posts
 * Public feed of PUBLISHED posts only, with text search, tag filter, sort, and pagination.
 */
export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const rawQuery: Record<string, string> = {};
  for (const [key, value] of url.searchParams.entries()) {
    rawQuery[key] = value;
  }

  const parsed = listPostsQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, 400);
  }

  const { q, tag, sort, page, limit } = parsed.data;

  await connectToDatabase();

  const filter: Record<string, unknown> = {
    status: "PUBLISHED",
  };
  if (tag) {
    filter.tags = tag;
  }
  if (q) {
    filter.$text = { $search: q };
  }

  const sortOrder = sort === "oldest" ? 1 : -1;
  const skip = (page - 1) * limit;

  const [posts, total] = await Promise.all([
    PostModel.find(filter)
      .sort({ publishedAt: sortOrder, createdAt: sortOrder, _id: sortOrder })
      .skip(skip)
      .limit(limit)
      .lean(),
    PostModel.countDocuments(filter),
  ]);

  const authorNames = await lookupAuthorNames(posts.map((p) => p.authorId));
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

/**
 * POST /api/posts
 * Creates a new post owned by the signed-in user.
 */
export async function POST(request: Request): Promise<Response> {
  const originError = assertTrustedOrigin(request);
  if (originError) {
    return originError;
  }

  const authResult = await requireUser(request);
  if (!authResult.ok) {
    return authResult.response;
  }

  const bodyResult = await parseJsonBody(request);
  if (!bodyResult.ok) {
    return bodyResult.response;
  }

  const parsed = createPostSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return validationErrorResponse(parsed.error, 400);
  }

  const input = parsed.data;
  const derivedExcerpt =
    input.excerpt && input.excerpt.length > 0
      ? input.excerpt
      : deriveExcerptFromMarkdown(input.content) || input.title;

  await connectToDatabase();

  const baseSlug = slugifyTitle(input.title);
  const authorObjectId = new mongoose.Types.ObjectId(authResult.user.id);
  const publishedAt = input.status === "PUBLISHED" ? new Date() : null;

  for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt++) {
    const candidateSlug = buildUniqueSlug(baseSlug, attempt);
    try {
      const created = await PostModel.create({
        title: input.title,
        slug: candidateSlug,
        content: input.content,
        excerpt: derivedExcerpt,
        coverImageUrl: input.coverImageUrl,
        tags: input.tags,
        status: input.status,
        authorId: authorObjectId,
        version: 1,
        publishedAt,
      });

      const authorNames = new Map([[authResult.user.id, authResult.user.name]]);
      return jsonSuccess(
        { post: serializePostDetail(created, authorNames) },
        201,
      );
    } catch (error: unknown) {
      if (isSlugDuplicateError(error) && attempt < MAX_SLUG_ATTEMPTS - 1) {
        continue;
      }
      if (isSlugDuplicateError(error)) {
        return jsonError(
          409,
          "CONFLICT",
          "Could not generate a unique slug. Please try again.",
        );
      }
      throw error;
    }
  }

  return jsonError(
    409,
    "CONFLICT",
    "Could not generate a unique slug. Please try again.",
  );
}
