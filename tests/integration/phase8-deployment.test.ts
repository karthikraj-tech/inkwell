import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST as postAuthHandler } from "@/app/api/auth/[...all]/route";
import { GET as getFeed } from "@/app/feed.xml/route";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { resetAuthCache } from "@/lib/auth";
import { getMongoDb } from "@/lib/db";
import {
  assertProductionEnv,
  getAllowedOrigins,
  getAuthUrl,
} from "@/lib/env";
import {
  COMMENT_RATE_LIMIT_COLLECTION,
  checkRateLimit,
} from "@/lib/rate-limit";
import { PostModel } from "@/models/post.model";
import mongoose from "mongoose";
import {
  clearTestDatabase,
  setupTestDatabase,
  teardownTestDatabase,
} from "../helpers/test-db";

async function signInWithHeaders(headersInput: Record<string, string>): Promise<Response> {
  return postAuthHandler(
    new Request("http://localhost:3000/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        ...headersInput,
      },
      body: JSON.stringify({
        email: "nobody@example.com",
        password: "wrongpassword123",
      }),
    }),
  );
}

describe("Phase 8: serverless deployment readiness", () => {
  const savedEnv: Record<string, string | undefined> = {};

  beforeAll(async () => {
    await setupTestDatabase();
  });

  beforeEach(async () => {
    await clearTestDatabase();
    savedEnv.NODE_ENV = process.env.NODE_ENV;
    savedEnv.MONGODB_URI = process.env.MONGODB_URI;
    savedEnv.BETTER_AUTH_SECRET = process.env.BETTER_AUTH_SECRET;
    savedEnv.BETTER_AUTH_URL = process.env.BETTER_AUTH_URL;
    savedEnv.ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS;
    savedEnv.VERCEL_URL = process.env.VERCEL_URL;
  });

  afterEach(() => {
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
    resetAuthCache();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  it("persists Better Auth rate limits in MongoDB across auth cache resets (cold starts)", async () => {
    const ip = "203.0.113.42";

    for (let i = 0; i < 5; i++) {
      const res = await signInWithHeaders({ "x-vercel-forwarded-for": ip });
      expect(res.status).toBe(401);
      // Simulate a brand-new serverless container on every request.
      resetAuthCache();
    }

    const db = await getMongoDb();
    const stored = await db.collection("rateLimit").find({}).toArray();
    expect(stored.length).toBeGreaterThanOrEqual(1);
    expect(stored.some((doc) => doc.key === `${ip}|/sign-in/email` && doc.count === 5)).toBe(
      true,
    );

    const blocked = await signInWithHeaders({ "x-vercel-forwarded-for": ip });
    expect(blocked.status).toBe(429);
  });

  it("ignores spoofed multi-value x-forwarded-for chains when x-vercel-forwarded-for is absent", async () => {
    // Rotating spoofed leftmost IPs inside a multi-value XFF header must NOT evade limits
    // (Better Auth rejects multi-value headers when no trustedProxies are configured).
    for (let i = 0; i < 5; i++) {
      const res = await signInWithHeaders({
        "x-forwarded-for": `198.51.100.${i + 1}, 10.0.0.1`,
      });
      expect(res.status).toBe(401);
    }

    const blocked = await signInWithHeaders({
      "x-forwarded-for": "198.51.100.250, 10.0.0.1",
    });
    expect(blocked.status).toBe(429);
  });

  it("stores comment rate limits atomically in MongoDB and resets expired windows", async () => {
    const key = "comment:create:user-123";
    const rule = { max: 3, windowMs: 60_000 };

    expect((await checkRateLimit(key, rule)).allowed).toBe(true);
    expect((await checkRateLimit(key, rule)).allowed).toBe(true);
    const third = await checkRateLimit(key, rule);
    expect(third.allowed).toBe(true);
    expect(third.remaining).toBe(0);

    const fourth = await checkRateLimit(key, rule);
    expect(fourth.allowed).toBe(false);
    expect(fourth.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    const db = await getMongoDb();
    const doc = await db.collection(COMMENT_RATE_LIMIT_COLLECTION).findOne({ key });
    expect(doc?.count).toBe(3);

    // Expire the window directly and confirm the next call resets cleanly to count=1.
    await db
      .collection(COMMENT_RATE_LIMIT_COLLECTION)
      .updateOne({ key }, { $set: { resetAt: new Date(Date.now() - 1_000) } });

    const afterExpiry = await checkRateLimit(key, rule);
    expect(afterExpiry.allowed).toBe(true);
    expect(afterExpiry.remaining).toBe(2);
  });

  it("requires explicit BETTER_AUTH_URL in production and never trusts VERCEL_URL or wildcards", () => {
    const env = process.env as Record<string, string | undefined>;
    env.NODE_ENV = "production";
    delete env.BETTER_AUTH_URL;
    env.VERCEL_URL = "preview-123.vercel.app";
    delete env.ALLOWED_ORIGINS;

    expect(() => getAuthUrl()).toThrow(/BETTER_AUTH_URL/);
    expect(() => assertProductionEnv()).toThrow(/BETTER_AUTH_URL/);

    env.BETTER_AUTH_URL = "https://inkwell.example.com/";
    expect(getAuthUrl()).toBe("https://inkwell.example.com");
    // Must NOT include VERCEL_URL automatically.
    expect(getAllowedOrigins()).toEqual(["https://inkwell.example.com"]);

    env.ALLOWED_ORIGINS = "https://*.vercel.app";
    expect(() => getAllowedOrigins()).toThrow(/Wildcard origins/);

    env.BETTER_AUTH_URL = "https://*.vercel.app";
    expect(() => getAuthUrl()).toThrow(/wildcard/i);

    env.BETTER_AUTH_URL = "https://inkwell.example.com";
    env.ALLOWED_ORIGINS = "https://www.inkwell.example.com";
    expect(getAllowedOrigins()).toEqual([
      "https://inkwell.example.com",
      "https://www.inkwell.example.com",
    ]);

    delete env.BETTER_AUTH_SECRET;
    expect(() => assertProductionEnv()).toThrow(/BETTER_AUTH_SECRET/);
  });

  it("uses BETTER_AUTH_URL dynamically in robots.txt, sitemap.xml, and feed.xml", async () => {
    process.env.BETTER_AUTH_URL = "https://inkwell.example.com";
    const db = await getMongoDb();
    const authorId = new mongoose.Types.ObjectId();
    await db.collection("user").insertOne({
      _id: authorId,
      name: "Ada Lovelace",
      email: "ada@example.com",
      role: "USER",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await PostModel.create([
      {
        title: "Published Post",
        slug: "published-post",
        content: "Visible body",
        excerpt: "Visible summary",
        tags: ["vercel"],
        status: "PUBLISHED",
        isHidden: false,
        authorId,
        publishedAt: new Date(),
      },
      {
        title: "Draft Post",
        slug: "draft-post",
        content: "Secret draft",
        excerpt: "Secret draft",
        status: "DRAFT",
        isHidden: false,
        authorId,
      },
      {
        title: "Hidden Post",
        slug: "hidden-post",
        content: "Hidden body",
        excerpt: "Hidden summary",
        status: "PUBLISHED",
        isHidden: true,
        authorId,
        publishedAt: new Date(),
      },
    ]);

    const robotsDoc = robots();
    expect(robotsDoc.sitemap).toBe("https://inkwell.example.com/sitemap.xml");

    const sitemapEntries = await sitemap();
    const urls = sitemapEntries.map((entry) => entry.url);
    expect(urls).toContain("https://inkwell.example.com");
    expect(urls).toContain("https://inkwell.example.com/posts/published-post");
    expect(urls.some((u) => u.includes("draft-post"))).toBe(false);
    expect(urls.some((u) => u.includes("hidden-post"))).toBe(false);

    const feedRes = await getFeed();
    expect(feedRes.status).toBe(200);
    const feedXml = await feedRes.text();
    expect(feedXml).toContain("<link>https://inkwell.example.com</link>");
    expect(feedXml).toContain("published-post");
    expect(feedXml).not.toContain("draft-post");
    expect(feedXml).not.toContain("hidden-post");
  });
});
