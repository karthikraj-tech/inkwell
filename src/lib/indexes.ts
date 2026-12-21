import type { CreateIndexesOptions, Db, IndexSpecification } from "mongodb";
import { BookmarkModel } from "@/models/bookmark.model";
import { CommentModel } from "@/models/comment.model";
import { LikeModel } from "@/models/like.model";
import { ModerationLogModel } from "@/models/moderation-log.model";
import { PostModel } from "@/models/post.model";
import { ReportModel } from "@/models/report.model";

interface BetterAuthIndexSpec {
  collection: string;
  keys: IndexSpecification;
  options: CreateIndexesOptions;
}

const BETTER_AUTH_INDEXES: readonly BetterAuthIndexSpec[] = [
  {
    collection: "user",
    keys: { email: 1 },
    options: { unique: true, name: "user_email_uidx" },
  },
  {
    collection: "session",
    keys: { token: 1 },
    options: { unique: true, name: "session_token_uidx" },
  },
  {
    collection: "session",
    keys: { userId: 1 },
    options: { name: "session_userId_idx" },
  },
  {
    collection: "account",
    keys: { userId: 1 },
    options: { name: "account_userId_idx" },
  },
  {
    collection: "account",
    keys: { providerId: 1, accountId: 1 },
    options: { unique: true, name: "account_providerId_accountId_uidx" },
  },
  {
    collection: "verification",
    keys: { identifier: 1 },
    options: { name: "verification_identifier_idx" },
  },
  {
    collection: "verification",
    keys: { expiresAt: 1 },
    options: { name: "verification_expiresAt_idx" },
  },
  // Better Auth database-backed rateLimit collection
  {
    collection: "rateLimit",
    keys: { key: 1 },
    options: { unique: true, name: "rateLimit_key_uidx" },
  },
  {
    collection: "rateLimit",
    keys: { lastRequest: 1 },
    options: { name: "rateLimit_lastRequest_idx" },
  },
  // Comment creation database-backed rate limits (with automatic TTL cleanup)
  {
    collection: "comment_rate_limits",
    keys: { key: 1 },
    options: { unique: true, name: "comment_rate_limits_key_uidx" },
  },
  {
    collection: "comment_rate_limits",
    keys: { resetAt: 1 },
    options: { expireAfterSeconds: 0, name: "comment_rate_limits_resetAt_ttl" },
  },
];

/**
 * Creates all application and Better Auth indexes idempotently.
 * Never drops existing indexes or data.
 */
export async function ensureAllIndexes(db: Db): Promise<void> {
  for (const spec of BETTER_AUTH_INDEXES) {
    await db.collection(spec.collection).createIndex(spec.keys, spec.options);
  }

  // createIndexes() only creates missing indexes and never drops existing ones.
  await PostModel.createIndexes();
  await CommentModel.createIndexes();
  await LikeModel.createIndexes();
  await BookmarkModel.createIndexes();
  await ReportModel.createIndexes();
  await ModerationLogModel.createIndexes();
}
