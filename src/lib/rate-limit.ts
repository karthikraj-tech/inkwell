import { MongoServerError } from "mongodb";
import { getMongoDb } from "@/lib/db";

export const COMMENT_RATE_LIMIT_COLLECTION = "comment_rate_limits";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface RateLimitDocument {
  key: string;
  count: number;
  resetAt: Date;
}

function isDuplicateKeyError(error: unknown): boolean {
  return error instanceof MongoServerError && error.code === 11000;
}

/**
 * MongoDB-backed atomic fixed-window rate limiter keyed by arbitrary string (e.g. user ID).
 * Shared across all serverless instances; expired windows are automatically removed by a TTL index.
 */
export async function checkRateLimit(
  key: string,
  options: { max: number; windowMs: number },
  attempt = 0,
): Promise<RateLimitResult> {
  const db = await getMongoDb();
  const collection = db.collection<RateLimitDocument>(COMMENT_RATE_LIMIT_COLLECTION);
  const now = new Date();
  const nextReset = new Date(now.getTime() + options.windowMs);

  // Fast path: atomically increment an active window that is still below max.
  const incremented = await collection.findOneAndUpdate(
    {
      key,
      resetAt: { $gt: now },
      count: { $lt: options.max },
    },
    { $inc: { count: 1 } },
    { returnDocument: "after" },
  );

  if (incremented) {
    return {
      allowed: true,
      remaining: Math.max(0, options.max - incremented.count),
      retryAfterSeconds: 0,
    };
  }

  // Check whether the key exists and is either exhausted or expired.
  const existing = await collection.findOne({ key });

  if (existing && existing.resetAt.getTime() > now.getTime()) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((existing.resetAt.getTime() - now.getTime()) / 1000),
    );
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  if (existing) {
    // Window has expired: atomically reset it (only one concurrent caller succeeds).
    const resetDoc = await collection.findOneAndUpdate(
      { key, resetAt: { $lte: now } },
      { $set: { count: 1, resetAt: nextReset } },
      { returnDocument: "after" },
    );

    if (resetDoc) {
      return {
        allowed: true,
        remaining: Math.max(0, options.max - resetDoc.count),
        retryAfterSeconds: 0,
      };
    }

    if (attempt < 3) {
      return checkRateLimit(key, options, attempt + 1);
    }

    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 1,
    };
  }

  // First request ever for this key (or previous doc was removed by TTL).
  try {
    await collection.insertOne({
      key,
      count: 1,
      resetAt: nextReset,
    });
    return {
      allowed: true,
      remaining: Math.max(0, options.max - 1),
      retryAfterSeconds: 0,
    };
  } catch (error: unknown) {
    if (isDuplicateKeyError(error) && attempt < 3) {
      return checkRateLimit(key, options, attempt + 1);
    }
    throw error;
  }
}

/**
 * Clears all comment rate-limit documents (used in automated tests).
 */
export async function resetRateLimitStore(): Promise<void> {
  const db = await getMongoDb();
  await db.collection(COMMENT_RATE_LIMIT_COLLECTION).deleteMany({});
}

export const COMMENT_CREATE_RATE_LIMIT = {
  max: 10,
  windowMs: 60_000,
} as const;
