import type { ObjectId } from "mongodb";
import type mongoose from "mongoose";
import type { z } from "zod";
import { jsonError } from "@/lib/api-response";
import { getMongoDb } from "@/lib/db";
import type { PostDocument, PostStatus } from "@/models/post.model";

export interface PostAuthorSummary {
  id: string;
  name: string;
}

export interface PostSummaryDTO {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  coverImageUrl: string | null;
  tags: string[];
  status: PostStatus;
  version: number;
  author: PostAuthorSummary;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PostDetailDTO extends PostSummaryDTO {
  content: string;
}

type PostLike = {
  _id: mongoose.Types.ObjectId;
  title: string;
  slug: string;
  content: string;
  excerpt: string;
  coverImageUrl?: string | null;
  tags: string[];
  status: PostStatus;
  authorId: mongoose.Types.ObjectId;
  version: number;
  publishedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Formats Zod validation issues into a flat field -> messages map.
 */
export function zodErrorDetails(
  error: z.ZodError,
): Record<string, string[]> {
  const details: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_root";
    const list = details[key] ?? [];
    list.push(issue.message);
    details[key] = list;
  }
  return details;
}

/**
 * Parses a JSON request body safely, returning a 400 response if invalid JSON.
 */
export async function parseJsonBody(
  request: Request,
): Promise<{ ok: true; data: unknown } | { ok: false; response: ReturnType<typeof jsonError> }> {
  try {
    const data: unknown = await request.json();
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: jsonError(400, "INVALID_JSON", "Request body must be valid JSON."),
    };
  }
}

/**
 * Fetches safe display names for post authors without exposing emails or secrets.
 */
export async function lookupAuthorNames(
  authorIds: readonly (mongoose.Types.ObjectId | ObjectId)[],
): Promise<Map<string, string>> {
  const uniqueIds = new Map<string, mongoose.Types.ObjectId | ObjectId>();
  for (const id of authorIds) {
    uniqueIds.set(id.toString(), id);
  }

  const nameMap = new Map<string, string>();
  if (uniqueIds.size === 0) {
    return nameMap;
  }

  const db = await getMongoDb();
  const users = await db
    .collection("user")
    .find(
      { _id: { $in: Array.from(uniqueIds.values()) as ObjectId[] } },
      { projection: { name: 1 } },
    )
    .toArray();

  for (const userDoc of users) {
    const name = typeof userDoc.name === "string" && userDoc.name.trim()
      ? userDoc.name
      : "Unknown author";
    nameMap.set(userDoc._id.toString(), name);
  }

  return nameMap;
}

export function serializePostSummary(
  post: PostLike | PostDocument,
  authorNames: Map<string, string>,
): PostSummaryDTO {
  const authorIdStr = post.authorId.toString();
  return {
    id: post._id.toString(),
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    coverImageUrl: post.coverImageUrl ?? null,
    tags: [...post.tags],
    status: post.status,
    version: post.version,
    author: {
      id: authorIdStr,
      name: authorNames.get(authorIdStr) ?? "Unknown author",
    },
    publishedAt: post.publishedAt ? post.publishedAt.toISOString() : null,
    createdAt: post.createdAt.toISOString(),
    updatedAt: post.updatedAt.toISOString(),
  };
}

export function serializePostDetail(
  post: PostLike | PostDocument,
  authorNames: Map<string, string>,
): PostDetailDTO {
  return {
    ...serializePostSummary(post, authorNames),
    content: post.content,
  };
}

/**
 * Checks whether an error is a MongoDB duplicate key error on the post slug index.
 */
export function isSlugDuplicateError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const candidate = error as {
    code?: unknown;
    keyPattern?: Record<string, unknown>;
    keyValue?: Record<string, unknown>;
    message?: unknown;
  };
  if (candidate.code !== 11000) {
    return false;
  }
  if (candidate.keyPattern && "slug" in candidate.keyPattern) {
    return true;
  }
  if (candidate.keyValue && "slug" in candidate.keyValue) {
    return true;
  }
  return (
    typeof candidate.message === "string" &&
    candidate.message.includes("posts_slug_unique")
  );
}

/**
 * Builds a clean validation error response from a ZodError.
 */
export function validationErrorResponse(
  error: z.ZodError,
  status: 400 | 422 = 400,
): ReturnType<typeof jsonError> {
  return jsonError(
    status,
    "VALIDATION_ERROR",
    "Invalid request data.",
    zodErrorDetails(error),
  );
}

/**
 * Helper to return a 404 when a post does not exist or is a private draft of another user.
 */
export function postNotFoundResponse(): ReturnType<typeof jsonError> {
  return jsonError(404, "NOT_FOUND", "Post not found.");
}
