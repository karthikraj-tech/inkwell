import type { ObjectId } from "mongodb";
import mongoose from "mongoose";
import type { z } from "zod";
import { jsonError } from "@/lib/api-response";
import { connectToDatabase, getMongoDb } from "@/lib/db";
import { estimateReadingTime } from "@/lib/reading-time";
import type { AuthenticatedUser } from "@/lib/security";
import { BookmarkModel } from "@/models/bookmark.model";
import { LikeModel } from "@/models/like.model";
import {
  type PostDocument,
  PostModel,
  type PostStatus,
} from "@/models/post.model";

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
  isHidden: boolean;
  version: number;
  readingTimeMinutes: number;
  readingTimeLabel: string;
  author: PostAuthorSummary;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PostDetailDTO extends PostSummaryDTO {
  content: string;
}

export interface PaginatedPostsResult {
  items: PostSummaryDTO[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PublicAuthorProfileDTO {
  id: string;
  name: string;
  bio: string;
  joinedAt: string | null;
}

export interface PostEngagementDTO {
  likeCount: number;
  liked: boolean;
  bookmarked: boolean;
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
  isHidden?: boolean;
  authorId: mongoose.Types.ObjectId;
  version: number;
  publishedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Filter matching posts that are publicly visible (published and not hidden by Admin).
 */
export const VISIBLE_PUBLISHED_FILTER = {
  status: "PUBLISHED" as const,
  isHidden: { $ne: true },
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
    const name =
      typeof userDoc.name === "string" && userDoc.name.trim()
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
  const reading = estimateReadingTime(post.content);
  return {
    id: post._id.toString(),
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    coverImageUrl: post.coverImageUrl ?? null,
    tags: [...post.tags],
    status: post.status,
    isHidden: Boolean(post.isHidden),
    version: post.version,
    readingTimeMinutes: reading.minutes,
    readingTimeLabel: reading.label,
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
 * Shared read service for the public feed (visible PUBLISHED posts only).
 */
export async function queryPublicPosts(params: {
  q?: string;
  tag?: string;
  sort: "newest" | "oldest";
  page: number;
  limit: number;
}): Promise<PaginatedPostsResult> {
  const { q, tag, sort, page, limit } = params;

  await connectToDatabase();

  const filter: Record<string, unknown> = {
    ...VISIBLE_PUBLISHED_FILTER,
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

  return {
    items,
    page,
    limit,
    total,
    totalPages,
  };
}

/**
 * Returns all visible published posts for sitemap and RSS feed (no stale caching).
 */
export async function queryVisiblePostsForFeeds(limit = 50): Promise<PostDetailDTO[]> {
  await connectToDatabase();

  const posts = await PostModel.find(VISIBLE_PUBLISHED_FILTER)
    .sort({ publishedAt: -1, updatedAt: -1, _id: -1 })
    .limit(limit)
    .lean();

  const authorNames = await lookupAuthorNames(posts.map((p) => p.authorId));
  return posts.map((post) => serializePostDetail(post, authorNames));
}

/**
 * Returns popular tags from visible PUBLISHED posts only.
 */
export async function queryPublishedTags(limit = 12): Promise<string[]> {
  await connectToDatabase();

  const results = await PostModel.aggregate<{ _id: string; count: number }>([
    { $match: VISIBLE_PUBLISHED_FILTER },
    { $unwind: "$tags" },
    { $group: { _id: "$tags", count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $limit: limit },
  ]);

  return results.map((entry) => entry._id);
}

/**
 * Shared read service for a signed-in user's own posts (drafts, published, and hidden status).
 */
export async function queryMyPosts(
  authorId: string,
  params: {
    status?: PostStatus;
    page: number;
    limit: number;
  },
): Promise<PaginatedPostsResult> {
  const { status, page, limit } = params;

  await connectToDatabase();

  const authorObjectId = new mongoose.Types.ObjectId(authorId);
  const filter: Record<string, unknown> = {
    authorId: authorObjectId,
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

  const authorNames = await lookupAuthorNames([authorObjectId]);
  const items = posts.map((post) => serializePostSummary(post, authorNames));
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    items,
    page,
    limit,
    total,
    totalPages,
  };
}

/**
 * Returns a public author profile (NEVER email or secrets) and their visible published posts.
 */
export async function queryAuthorProfile(
  authorObjectId: ObjectId,
  params: { page: number; limit: number },
): Promise<{
  author: PublicAuthorProfileDTO;
  posts: PaginatedPostsResult;
} | null> {
  await connectToDatabase();
  const db = await getMongoDb();

  const userDoc = await db.collection("user").findOne(
    { _id: authorObjectId },
    { projection: { name: 1, bio: 1, createdAt: 1 } },
  );

  if (!userDoc) {
    return null;
  }

  const author: PublicAuthorProfileDTO = {
    id: userDoc._id.toString(),
    name: typeof userDoc.name === "string" && userDoc.name.trim() ? userDoc.name : "Unknown author",
    bio: typeof userDoc.bio === "string" ? userDoc.bio : "",
    joinedAt:
      userDoc.createdAt instanceof Date
        ? userDoc.createdAt.toISOString()
        : null,
  };

  const filter = {
    ...VISIBLE_PUBLISHED_FILTER,
    authorId: new mongoose.Types.ObjectId(authorObjectId),
  };
  const skip = (params.page - 1) * params.limit;

  const [postDocs, total] = await Promise.all([
    PostModel.find(filter)
      .sort({ publishedAt: -1, createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(params.limit)
      .lean(),
    PostModel.countDocuments(filter),
  ]);

  const nameMap = new Map([[author.id, author.name]]);
  const items = postDocs.map((post) => serializePostSummary(post, nameMap));

  return {
    author,
    posts: {
      items,
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

/**
 * Returns engagement state (like count + whether viewer liked/bookmarked) for a post.
 */
export async function getPostEngagement(
  postId: string | mongoose.Types.ObjectId,
  viewerId: string | null,
): Promise<PostEngagementDTO> {
  await connectToDatabase();
  const postObjectId = new mongoose.Types.ObjectId(postId.toString());

  const [likeCount, userLike, userBookmark] = await Promise.all([
    LikeModel.countDocuments({ postId: postObjectId }),
    viewerId
      ? LikeModel.exists({
          postId: postObjectId,
          userId: new mongoose.Types.ObjectId(viewerId),
        })
      : Promise.resolve(null),
    viewerId
      ? BookmarkModel.exists({
          postId: postObjectId,
          userId: new mongoose.Types.ObjectId(viewerId),
        })
      : Promise.resolve(null),
  ]);

  return {
    likeCount,
    liked: Boolean(userLike),
    bookmarked: Boolean(userBookmark),
  };
}

/**
 * Returns private bookmarks for the signed-in user (visible published posts only).
 */
export async function queryUserBookmarks(
  userId: string,
  params: { page: number; limit: number },
): Promise<PaginatedPostsResult> {
  await connectToDatabase();
  const userObjectId = new mongoose.Types.ObjectId(userId);
  const skip = (params.page - 1) * params.limit;

  const aggregated = await BookmarkModel.aggregate<{
    items: PostDocument[];
    totalCount: Array<{ count: number }>;
  }>([
    { $match: { userId: userObjectId } },
    { $sort: { createdAt: -1, _id: -1 } },
    {
      $lookup: {
        from: "posts",
        localField: "postId",
        foreignField: "_id",
        as: "post",
      },
    },
    { $unwind: "$post" },
    {
      $match: {
        "post.status": "PUBLISHED",
        "post.isHidden": { $ne: true },
      },
    },
    { $replaceRoot: { newRoot: "$post" } },
    {
      $facet: {
        items: [{ $skip: skip }, { $limit: params.limit }],
        totalCount: [{ $count: "count" }],
      },
    },
  ]);

  const bucket = aggregated[0];
  const posts = bucket?.items ?? [];
  const total = bucket?.totalCount[0]?.count ?? 0;

  const authorNames = await lookupAuthorNames(posts.map((p) => p.authorId));
  const items = posts.map((post) => serializePostSummary(post, authorNames));

  return {
    items,
    page: params.page,
    limit: params.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / params.limit)),
  };
}

async function resolvePostForViewer(
  post: PostDocument | null,
  viewer: AuthenticatedUser | null,
): Promise<PostDetailDTO | null> {
  if (!post) {
    return null;
  }

  const isAuthor = viewer !== null && viewer.id === post.authorId.toString();
  const isAdmin = viewer !== null && viewer.role === "ADMIN";

  // Drafts are strictly author-only (even Admin gets null/404).
  if (post.status !== "PUBLISHED") {
    if (!isAuthor) {
      return null;
    }
  } else if (post.isHidden) {
    // Admin-hidden posts disappear from all public views; only author or Admin can inspect.
    if (!isAuthor && !isAdmin) {
      return null;
    }
  }

  const authorNames = await lookupAuthorNames([post.authorId]);
  return serializePostDetail(post, authorNames);
}

/**
 * Fetches a single post by slug applying identical visibility rules to API and RSCs.
 */
export async function getPostForViewerBySlug(
  rawSlug: string,
  viewer: AuthenticatedUser | null,
): Promise<PostDetailDTO | null> {
  const slug = rawSlug.trim().toLowerCase();
  if (!slug) {
    return null;
  }

  await connectToDatabase();
  const post = await PostModel.findOne({ slug }).lean();
  return resolvePostForViewer(post, viewer);
}

/**
 * Fetches a single post by ObjectId applying identical visibility rules to API and RSCs.
 */
export async function getPostForViewerById(
  objectId: ObjectId,
  viewer: AuthenticatedUser | null,
): Promise<PostDetailDTO | null> {
  await connectToDatabase();
  const post = await PostModel.findById(objectId).lean();
  return resolvePostForViewer(post, viewer);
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
 * Generic duplicate-key checker for MongoDB E11000 errors.
 */
export function isDuplicateKeyError(error: unknown): boolean {
  return (
    Boolean(error) &&
    typeof error === "object" &&
    (error as { code?: unknown }).code === 11000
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
 * Helper to return a 404 when a post does not exist or is hidden/private draft.
 */
export function postNotFoundResponse(): ReturnType<typeof jsonError> {
  return jsonError(404, "NOT_FOUND", "Post not found.");
}
