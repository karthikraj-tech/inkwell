import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import type { Db, ObjectId } from "mongodb";
import mongoose from "mongoose";
import { getAuth } from "@/lib/auth";
import { disconnectFromDatabase, getMongoDb } from "@/lib/db";
import { ensureAllIndexes } from "@/lib/indexes";
import { CommentModel } from "@/models/comment.model";
import { PostModel } from "@/models/post.model";

interface DemoUserSeed {
  name: string;
  email: string;
}

interface DemoPostSeed {
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  tags: string[];
  status: "PUBLISHED" | "DRAFT";
  coverImageUrl: string | null;
  daysAgo: number;
  authorEmail: string;
}

const DEMO_USERS: readonly DemoUserSeed[] = [
  { name: "Maya Lin (Demo)", email: "demo.maya@inkwell.local" },
  { name: "Samir Patel (Demo)", email: "demo.samir@inkwell.local" },
];

const DEMO_POSTS: readonly DemoPostSeed[] = [
  {
    title: "Getting Started with Next.js App Router",
    slug: "getting-started-with-nextjs-app-router",
    excerpt:
      "A beginner-friendly tour of Server Components, Route Handlers, and layouts in Next.js 16.",
    content: [
      "# Getting Started with Next.js App Router",
      "",
      "Server Components run on the server by default, keeping database queries and secrets off the browser.",
      "",
      "## Key Takeaways",
      "",
      "- Use Route Handlers under `src/app/api` for REST endpoints.",
      "- Keep interactive state in small Client Components.",
    ].join("\n"),
    tags: ["nextjs", "typescript"],
    status: "PUBLISHED",
    coverImageUrl: null,
    daysAgo: 10,
    authorEmail: "demo.maya@inkwell.local",
  },
  {
    title: "MongoDB Indexes Explained Simply",
    slug: "mongodb-indexes-explained-simply",
    excerpt:
      "Learn how compound and text indexes speed up blog feeds, tag filters, and keyword search.",
    content: [
      "# MongoDB Indexes Explained Simply",
      "",
      "Without an index, MongoDB scans every document in a collection. Adding a compound index on `{ status: 1, publishedAt: -1 }` lets your public feed stay fast as posts grow.",
      "",
      "- Unique indexes prevent duplicate slugs and emails.",
      "- Text indexes power keyword search across titles and content.",
    ].join("\n"),
    tags: ["mongodb", "database"],
    status: "PUBLISHED",
    coverImageUrl: null,
    daysAgo: 8,
    authorEmail: "demo.maya@inkwell.local",
  },
  {
    title: "Protecting Cookies Against CSRF with Origin Checks",
    slug: "protecting-cookies-against-csrf-with-origin-checks",
    excerpt:
      "Why every cookie-authenticated POST, PATCH, and DELETE route checks the Origin header.",
    content: [
      "# Protecting Cookies Against CSRF",
      "",
      "Browsers automatically attach session cookies to cross-site requests. Checking the `Origin` header on state-changing requests blocks untrusted sites from acting on a user's behalf.",
    ].join("\n"),
    tags: ["security", "nextjs"],
    status: "PUBLISHED",
    coverImageUrl: null,
    daysAgo: 6,
    authorEmail: "demo.samir@inkwell.local",
  },
  {
    title: "Optimistic Locking with Version Numbers",
    slug: "optimistic-locking-with-version-numbers",
    excerpt:
      "Prevent accidental overwrites when two browser tabs edit the same blog post at once.",
    content: [
      "# Optimistic Locking with Version Numbers",
      "",
      "Each post stores an integer `version`. When saving edits, the server matches `{ _id, version }` and increments `version` atomically. A stale version returns `409 Conflict`.",
    ].join("\n"),
    tags: ["mongodb", "typescript"],
    status: "PUBLISHED",
    coverImageUrl: null,
    daysAgo: 4,
    authorEmail: "demo.samir@inkwell.local",
  },
  {
    title: "Testing MongoDB Transactions with Vitest",
    slug: "testing-mongodb-transactions-with-vitest",
    excerpt:
      "How an in-memory replica set lets integration tests verify multi-document deletes safely.",
    content: [
      "# Testing MongoDB Transactions",
      "",
      "Using `MongoMemoryReplSet` gives each test run an isolated `_test` replica set so post + comment deletions roll back cleanly if anything fails.",
    ].join("\n"),
    tags: ["testing", "mongodb"],
    status: "PUBLISHED",
    coverImageUrl: null,
    daysAgo: 2,
    authorEmail: "demo.maya@inkwell.local",
  },
  {
    title: "Upcoming Inkwell Notes (Draft)",
    slug: "upcoming-inkwell-notes-draft",
    excerpt: "Work-in-progress draft post that should stay hidden from public feeds.",
    content: "This is a private draft for testing author-only access.",
    tags: ["drafts"],
    status: "DRAFT",
    coverImageUrl: null,
    daysAgo: 1,
    authorEmail: "demo.maya@inkwell.local",
  },
];

export interface SeedResult {
  usersTotal: number;
  postsCreated: number;
  postsTotal: number;
}

async function ensureDemoUser(
  db: Db,
  demoUser: DemoUserSeed,
): Promise<mongoose.Types.ObjectId> {
  const existing = await db
    .collection("user")
    .findOne({ email: demoUser.email }, { projection: { _id: 1 } });

  if (existing?._id) {
    return new mongoose.Types.ObjectId((existing._id as ObjectId).toString());
  }

  // Create through Better Auth so user + credential account are owned by Better Auth.
  const auth = await getAuth();
  const randomDevPassword = crypto.randomBytes(18).toString("hex");
  const created = await auth.api.signUpEmail({
    body: {
      name: demoUser.name,
      email: demoUser.email,
      password: randomDevPassword,
    },
  });

  if (!created?.user?.id) {
    throw new Error(`Failed to create demo user ${demoUser.email}.`);
  }

  return new mongoose.Types.ObjectId(created.user.id);
}

/**
 * Idempotently seeds demo users, posts, and sample comments.
 * Safe to run multiple times without creating duplicate records.
 */
export async function seedDemoDatabase(db: Db): Promise<SeedResult> {
  await ensureAllIndexes(db);

  const authorIds = new Map<string, mongoose.Types.ObjectId>();
  for (const demoUser of DEMO_USERS) {
    const id = await ensureDemoUser(db, demoUser);
    authorIds.set(demoUser.email, id);
  }

  const now = Date.now();
  let postsCreated = 0;

  for (const demoPost of DEMO_POSTS) {
    const authorId = authorIds.get(demoPost.authorEmail);
    if (!authorId) {
      throw new Error(`Missing demo author for ${demoPost.slug}.`);
    }

    const existing = await PostModel.findOne({ slug: demoPost.slug }).lean();
    if (!existing) {
      const publishedAt =
        demoPost.status === "PUBLISHED"
          ? new Date(now - demoPost.daysAgo * 24 * 60 * 60 * 1000)
          : null;

      await PostModel.findOneAndUpdate(
        { slug: demoPost.slug },
        {
          $setOnInsert: {
            title: demoPost.title,
            slug: demoPost.slug,
            excerpt: demoPost.excerpt,
            content: demoPost.content,
            coverImageUrl: demoPost.coverImageUrl,
            tags: demoPost.tags,
            status: demoPost.status,
            authorId,
            version: 1,
            publishedAt,
          },
        },
        { upsert: true, returnDocument: "after" },
      );
      postsCreated++;
    }
  }

  // Seed one sample comment thread on the first published post if it has no comments yet.
  const firstPost = await PostModel.findOne({
    slug: DEMO_POSTS[0].slug,
  }).lean();
  const samirId = authorIds.get("demo.samir@inkwell.local");
  const mayaId = authorIds.get("demo.maya@inkwell.local");

  if (firstPost && samirId && mayaId) {
    const existingCommentsCount = await CommentModel.countDocuments({
      postId: firstPost._id,
    });
    if (existingCommentsCount === 0) {
      const topComment = await CommentModel.create({
        postId: firstPost._id,
        authorId: samirId,
        parentId: null,
        content: "Great introduction to App Router!",
      });
      await CommentModel.create({
        postId: firstPost._id,
        authorId: mayaId,
        parentId: topComment._id,
        content: "Glad it helped!",
      });
    }
  }

  const postsTotal = await PostModel.countDocuments({});
  return {
    usersTotal: authorIds.size,
    postsCreated,
    postsTotal,
  };
}

async function main(): Promise<void> {
  dotenv.config({ path: ".env.local" });
  dotenv.config({ path: ".env" });

  if (
    process.env.NODE_ENV === "production" &&
    !process.argv.includes("--force")
  ) {
    console.error(
      "Refusing to run demo seed in production without --force flag.",
    );
    process.exit(1);
  }

  try {
    const db = await getMongoDb();
    const result = await seedDemoDatabase(db);
    console.log(
      `Seed complete (db=${db.databaseName}, users=${result.usersTotal}, createdPosts=${result.postsCreated}, totalPosts=${result.postsTotal}).`,
    );
  } finally {
    await disconnectFromDatabase();
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error(`db:seed failed: ${message}`);
    process.exit(1);
  });
}
