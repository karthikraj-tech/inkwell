import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as getHealth } from "@/app/api/health/route";
import { getMongoClient, getMongoDb } from "@/lib/db";
import { ensureAllIndexes } from "@/lib/indexes";
import { CommentModel } from "@/models/comment.model";
import { PostModel } from "@/models/post.model";
import {
  clearTestDatabase,
  setupTestDatabase,
  teardownTestDatabase,
} from "../helpers/test-db";

describe("database foundation, indexes, transactions, and health check", () => {
  beforeAll(async () => {
    await setupTestDatabase();
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  it("shares one cached MongoClient between Mongoose and Better Auth helpers", async () => {
    const client = await getMongoClient();
    const db = await getMongoDb();

    expect(client).toBe(mongoose.connection.getClient());
    expect(db.databaseName).toBe("inkwell_test");
  });

  it("creates all Better Auth, Post, and Comment indexes idempotently", async () => {
    const db = await getMongoDb();
    await ensureAllIndexes(db);

    const userIndexes = await db.collection("user").listIndexes().toArray();
    const sessionIndexes = await db.collection("session").listIndexes().toArray();
    const accountIndexes = await db.collection("account").listIndexes().toArray();
    const verificationIndexes = await db
      .collection("verification")
      .listIndexes()
      .toArray();
    const postIndexes = await db.collection("posts").listIndexes().toArray();
    const commentIndexes = await db.collection("comments").listIndexes().toArray();
    const rateLimitIndexes = await db.collection("rateLimit").listIndexes().toArray();
    const commentRateLimitIndexes = await db
      .collection("comment_rate_limits")
      .listIndexes()
      .toArray();

    // Calling ensureAllIndexes a second time must succeed without error.
    await ensureAllIndexes(db);

    expect(userIndexes.some((idx) => idx.name === "user_email_uidx" && idx.unique)).toBe(true);
    expect(sessionIndexes.some((idx) => idx.name === "session_token_uidx" && idx.unique)).toBe(true);
    expect(sessionIndexes.some((idx) => idx.name === "session_userId_idx")).toBe(true);
    expect(accountIndexes.some((idx) => idx.name === "account_userId_idx")).toBe(true);
    expect(
      accountIndexes.some(
        (idx) => idx.name === "account_providerId_accountId_uidx" && idx.unique,
      ),
    ).toBe(true);
    expect(
      verificationIndexes.some((idx) => idx.name === "verification_identifier_idx"),
    ).toBe(true);
    expect(
      verificationIndexes.some((idx) => idx.name === "verification_expiresAt_idx"),
    ).toBe(true);
    expect(
      rateLimitIndexes.some((idx) => idx.name === "rateLimit_key_uidx" && idx.unique),
    ).toBe(true);
    expect(
      rateLimitIndexes.some((idx) => idx.name === "rateLimit_lastRequest_idx"),
    ).toBe(true);
    expect(
      commentRateLimitIndexes.some(
        (idx) => idx.name === "comment_rate_limits_key_uidx" && idx.unique,
      ),
    ).toBe(true);
    expect(
      commentRateLimitIndexes.some(
        (idx) =>
          idx.name === "comment_rate_limits_resetAt_ttl" &&
          idx.expireAfterSeconds === 0,
      ),
    ).toBe(true);
    expect(postIndexes.some((idx) => idx.name === "posts_slug_unique" && idx.unique)).toBe(true);
    expect(postIndexes.some((idx) => idx.name === "posts_feed_status_date")).toBe(true);
    expect(postIndexes.some((idx) => idx.name === "posts_tags_status_date")).toBe(true);
    expect(postIndexes.some((idx) => idx.name === "posts_author_updated")).toBe(true);
    expect(postIndexes.some((idx) => idx.name === "posts_text_search")).toBe(true);
    expect(
      commentIndexes.some((idx) => idx.name === "comments_post_parent_created"),
    ).toBe(true);
    expect(commentIndexes.some((idx) => idx.name === "comments_parent")).toBe(true);
    expect(
      commentIndexes.some((idx) => idx.name === "comments_author_created"),
    ).toBe(true);
  });

  it("enforces unique post slug and stores comments separately with postId and parentId", async () => {
    const authorId = new mongoose.Types.ObjectId();

    const post = await PostModel.create({
      title: "Learning MongoDB",
      slug: "learning-mongodb",
      content: "Full content here",
      excerpt: "Short summary",
      tags: ["mongodb", "nextjs"],
      status: "PUBLISHED",
      authorId,
      publishedAt: new Date(),
    });

    await expect(
      PostModel.create({
        title: "Duplicate Slug",
        slug: "learning-mongodb",
        content: "Another post",
        excerpt: "Summary",
        authorId,
      }),
    ).rejects.toThrow(/duplicate key/i);

    const parentComment = await CommentModel.create({
      postId: post._id,
      authorId,
      content: "Great article!",
    });

    const replyComment = await CommentModel.create({
      postId: post._id,
      authorId,
      parentId: parentComment._id,
      content: "Thanks!",
    });

    expect(replyComment.postId.toString()).toBe(post._id.toString());
    expect(replyComment.parentId?.toString()).toBe(parentComment._id.toString());
  });

  it("supports MongoDB replica set transactions for multi-document deletes", async () => {
    const authorId = new mongoose.Types.ObjectId();
    const post = await PostModel.create({
      title: "Transactional Post",
      slug: "transactional-post",
      content: "Body",
      excerpt: "Summary",
      authorId,
    });
    await CommentModel.create({
      postId: post._id,
      authorId,
      content: "Comment to rollback or commit",
    });

    const client = await getMongoClient();
    const session = client.startSession();
    try {
      await expect(
        session.withTransaction(async () => {
          await PostModel.deleteOne({ _id: post._id }, { session });
          throw new Error("Simulated failure");
        }),
      ).rejects.toThrow("Simulated failure");
    } finally {
      await session.endSession();
    }

    // Post must still exist because the transaction rolled back.
    expect(await PostModel.countDocuments({ _id: post._id })).toBe(1);
  });

  it("returns {\"status\":\"ok\"} from GET /api/health without connection details", async () => {
    const response = await getHealth();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ status: "ok" });
  });
});
