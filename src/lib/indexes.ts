import type { Db, IndexSpecification, CreateIndexesOptions } from "mongodb";
import { CommentModel } from "@/models/comment.model";
import { PostModel } from "@/models/post.model";

interface BetterAuthIndexSpec {
  collection: string;
  keys: IndexSpecification;
  options: CreateIndexesOptions;
}

/**
 * Better Auth collections (user, session, account, verification) are owned by
 * Better Auth, so we create their required unique and lookup indexes here
 * directly on the MongoDB driver rather than defining second Mongoose models.
 * Names follow Better Auth's naming convention (<tableName>_<fields>_<idx|uidx>)
 * so the adapter recognizes them without conflicts.
 */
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
}
