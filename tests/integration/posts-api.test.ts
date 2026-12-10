import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST as postAuthHandler } from "@/app/api/auth/[...all]/route";
import {
  DELETE as deletePostById,
  GET as getPostById,
  PATCH as patchPostById,
} from "@/app/api/posts/[id]/route";
import { GET as getPostBySlug } from "@/app/api/posts/by-slug/[slug]/route";
import { GET as getMyPosts } from "@/app/api/posts/mine/route";
import { GET as getPublicPosts, POST as createPost } from "@/app/api/posts/route";
import { getMongoDb } from "@/lib/db";
import { CommentModel } from "@/models/comment.model";
import { PostModel } from "@/models/post.model";
import { promoteUserToAdminByEmail } from "../../scripts/make-admin";
import { seedDemoDatabase } from "../../scripts/seed";
import {
  clearTestDatabase,
  setupTestDatabase,
  teardownTestDatabase,
} from "../helpers/test-db";

function extractCookieHeader(response: Response): string {
  const setCookieHeader = response.headers.get("set-cookie");
  if (!setCookieHeader) {
    return "";
  }
  return setCookieHeader
    .split(/,(?=\s*[^;=,\s]+=[^;]+)/)
    .map((part) => part.split(";")[0]?.trim() ?? "")
    .filter(Boolean)
    .join("; ");
}

async function createTestUserCookie(
  name: string,
  email: string,
  ip: string,
  makeAdmin = false,
): Promise<{ cookie: string; userId: string }> {
  const res = await postAuthHandler(
    new Request("http://localhost:3000/api/auth/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        "x-forwarded-for": ip,
      },
      body: JSON.stringify({
        name,
        email,
        password: "strongpassword123",
      }),
    }),
  );
  expect(res.status).toBe(200);
  const body = (await res.json()) as { user: { id: string } };
  const cookie = extractCookieHeader(res);

  if (makeAdmin) {
    const db = await getMongoDb();
    await promoteUserToAdminByEmail(db, email);
  }

  return { cookie, userId: body.user.id };
}

function makeRouteContext<T extends Record<string, string>>(params: T): {
  params: Promise<T>;
} {
  return {
    params: Promise.resolve(params),
  };
}

describe("Phase 3: Posts REST API", () => {
  beforeAll(async () => {
    await setupTestDatabase();
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  it("validates create payloads, rejects untrusted origin/anonymous, and creates posts safely", async () => {
    const anonRes = await createPost(
      new Request("http://localhost:3000/api/posts", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({ title: "Anon", content: "Body" }),
      }),
    );
    expect(anonRes.status).toBe(401);

    const { cookie, userId } = await createTestUserCookie(
      "Alice",
      "alice@example.com",
      "198.51.100.31",
    );

    const badOriginRes = await createPost(
      new Request("http://localhost:3000/api/posts", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://evil.example.com",
          cookie,
        },
        body: JSON.stringify({ title: "Bad Origin", content: "Body" }),
      }),
    );
    expect(badOriginRes.status).toBe(403);

    const badFieldRes = await createPost(
      new Request("http://localhost:3000/api/posts", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie,
        },
        body: JSON.stringify({
          title: "Injected Author",
          content: "Body",
          authorId: new mongoose.Types.ObjectId().toString(),
        }),
      }),
    );
    expect(badFieldRes.status).toBe(400);

    const badCoverRes = await createPost(
      new Request("http://localhost:3000/api/posts", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie,
        },
        body: JSON.stringify({
          title: "Bad Cover",
          content: "Body",
          coverImageUrl: "http://insecure.example.com/img.png",
        }),
      }),
    );
    expect(badCoverRes.status).toBe(400);

    const okRes = await createPost(
      new Request("http://localhost:3000/api/posts", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie,
        },
        body: JSON.stringify({
          title: "My First Inkwell Post",
          content: "# Hello\n\nThis is **Markdown** content.",
          tags: ["NextJS", "mongodb", "nextjs"],
          coverImageUrl: "https://images.example.com/hero.jpg",
          status: "DRAFT",
        }),
      }),
    );
    expect(okRes.status).toBe(201);
    const createdJson = await okRes.json();
    expect(createdJson.post).toMatchObject({
      title: "My First Inkwell Post",
      slug: "my-first-inkwell-post",
      tags: ["nextjs", "mongodb"],
      status: "DRAFT",
      version: 1,
      author: { id: userId, name: "Alice" },
      publishedAt: null,
    });
    expect(createdJson.post.author.email).toBeUndefined();
  });

  it("generates unique slugs even for simultaneous requests with the same title", async () => {
    const { cookie } = await createTestUserCookie(
      "Concurrent Author",
      "concurrent@example.com",
      "198.51.100.32",
    );

    const makeReq = () =>
      createPost(
        new Request("http://localhost:3000/api/posts", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            cookie,
          },
          body: JSON.stringify({
            title: "Same Exact Title",
            content: "Concurrent post body",
            status: "PUBLISHED",
          }),
        }),
      );

    const responses = await Promise.all([makeReq(), makeReq(), makeReq()]);
    for (const res of responses) {
      expect(res.status).toBe(201);
    }

    const slugs = await Promise.all(
      responses.map(async (r) => (await r.json()).post.slug as string),
    );
    expect(new Set(slugs).size).toBe(3);
  });

  it("serves published posts with search, tag filter, sort, and pagination while hiding drafts", async () => {
    const { cookie } = await createTestUserCookie(
      "Feed Writer",
      "writer@example.com",
      "198.51.100.33",
    );

    const seedPayloads = [
      {
        title: "Alpha MongoDB Guide",
        content: "Indexing and aggregation pipelines in MongoDB",
        tags: ["mongodb", "database"],
        status: "PUBLISHED",
      },
      {
        title: "Beta NextJS Routing",
        content: "App Router and dynamic route handlers",
        tags: ["nextjs", "typescript"],
        status: "PUBLISHED",
      },
      {
        title: "Gamma MongoDB Security",
        content: "Preventing NoSQL injection with Zod",
        tags: ["mongodb", "security"],
        status: "PUBLISHED",
      },
      {
        title: "Secret Unpublished Draft",
        content: "Hidden MongoDB draft notes",
        tags: ["mongodb"],
        status: "DRAFT",
      },
    ];

    for (const payload of seedPayloads) {
      const res = await createPost(
        new Request("http://localhost:3000/api/posts", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            cookie,
          },
          body: JSON.stringify(payload),
        }),
      );
      expect(res.status).toBe(201);
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    // Public list excludes DRAFT.
    const page1Res = await getPublicPosts(
      new Request("http://localhost:3000/api/posts?sort=newest&page=1&limit=2"),
    );
    expect(page1Res.status).toBe(200);
    const page1 = await page1Res.json();
    expect(page1.total).toBe(3);
    expect(page1.totalPages).toBe(2);
    expect(page1.items.map((p: { title: string }) => p.title)).toEqual([
      "Gamma MongoDB Security",
      "Beta NextJS Routing",
    ]);

    const oldestRes = await getPublicPosts(
      new Request("http://localhost:3000/api/posts?sort=oldest&page=1&limit=2"),
    );
    const oldest = await oldestRes.json();
    expect(oldest.items.map((p: { title: string }) => p.title)).toEqual([
      "Alpha MongoDB Guide",
      "Beta NextJS Routing",
    ]);

    // Tag filter excludes drafts.
    const tagRes = await getPublicPosts(
      new Request("http://localhost:3000/api/posts?tag=mongodb"),
    );
    const tagJson = await tagRes.json();
    expect(tagJson.total).toBe(2);

    // Search excludes drafts.
    const searchRes = await getPublicPosts(
      new Request("http://localhost:3000/api/posts?q=MongoDB"),
    );
    const searchJson = await searchRes.json();
    expect(searchJson.total).toBe(2);
    expect(
      searchJson.items.some(
        (p: { title: string }) => p.title === "Secret Unpublished Draft",
      ),
    ).toBe(false);

    // Rejects limit above max page size (50).
    const overLimitRes = await getPublicPosts(
      new Request("http://localhost:3000/api/posts?limit=100"),
    );
    expect(overLimitRes.status).toBe(400);

    // Author's /api/posts/mine returns drafts + published.
    const mineRes = await getMyPosts(
      new Request("http://localhost:3000/api/posts/mine", {
        headers: { cookie },
      }),
    );
    expect(mineRes.status).toBe(200);
    const mineJson = await mineRes.json();
    expect(mineJson.total).toBe(4);
  });

  it("enforces draft privacy (404), edit permissions (403), slug stability, and version concurrency (409)", async () => {
    const author = await createTestUserCookie(
      "Author",
      "author@example.com",
      "198.51.100.34",
    );
    const otherUser = await createTestUserCookie(
      "Other",
      "other@example.com",
      "198.51.100.35",
    );
    const admin = await createTestUserCookie(
      "Admin",
      "admin@example.com",
      "198.51.100.36",
      true,
    );

    const createRes = await createPost(
      new Request("http://localhost:3000/api/posts", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: author.cookie,
        },
        body: JSON.stringify({
          title: "Draft Title One",
          content: "Initial draft content",
          status: "DRAFT",
        }),
      }),
    );
    const { post: draftPost } = await createRes.json();

    // Author can read own draft by slug and id.
    expect(
      (
        await getPostBySlug(
          new Request(`http://localhost:3000/api/posts/by-slug/${draftPost.slug}`, {
            headers: { cookie: author.cookie },
          }),
          makeRouteContext({ slug: draftPost.slug }),
        )
      ).status,
    ).toBe(200);

    expect(
      (
        await getPostById(
          new Request(`http://localhost:3000/api/posts/${draftPost.id}`, {
            headers: { cookie: author.cookie },
          }),
          makeRouteContext({ id: draftPost.id }),
        )
      ).status,
    ).toBe(200);

    // Guest, other user, and Admin all get 404 for someone else's draft.
    const unauthorizedHeaders: HeadersInit[] = [
      {},
      { cookie: otherUser.cookie },
      { cookie: admin.cookie },
    ];
    for (const headers of unauthorizedHeaders) {
      const slugRes = await getPostBySlug(
        new Request(`http://localhost:3000/api/posts/by-slug/${draftPost.slug}`, {
          headers,
        }),
        makeRouteContext({ slug: draftPost.slug }),
      );
      expect(slugRes.status).toBe(404);

      const idRes = await getPostById(
        new Request(`http://localhost:3000/api/posts/${draftPost.id}`, {
          headers,
        }),
        makeRouteContext({ id: draftPost.id }),
      );
      expect(idRes.status).toBe(404);
    }

    // Publish the post (version 1 -> 2).
    const publishRes = await patchPostById(
      new Request(`http://localhost:3000/api/posts/${draftPost.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: author.cookie,
        },
        body: JSON.stringify({
          version: 1,
          status: "PUBLISHED",
        }),
      }),
      makeRouteContext({ id: draftPost.id }),
    );
    expect(publishRes.status).toBe(200);
    const { post: publishedPost } = await publishRes.json();
    expect(publishedPost.version).toBe(2);
    expect(publishedPost.status).toBe("PUBLISHED");
    expect(publishedPost.publishedAt).toBeTruthy();

    // Changing title on a published post does NOT change its slug.
    const titleUpdateRes = await patchPostById(
      new Request(`http://localhost:3000/api/posts/${draftPost.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: author.cookie,
        },
        body: JSON.stringify({
          version: 2,
          title: "Renamed Published Title",
        }),
      }),
      makeRouteContext({ id: draftPost.id }),
    );
    expect(titleUpdateRes.status).toBe(200);
    const { post: renamedPost } = await titleUpdateRes.json();
    expect(renamedPost.version).toBe(3);
    expect(renamedPost.title).toBe("Renamed Published Title");
    expect(renamedPost.slug).toBe(publishedPost.slug);

    // Stale version returns 409.
    const staleRes = await patchPostById(
      new Request(`http://localhost:3000/api/posts/${draftPost.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: author.cookie,
        },
        body: JSON.stringify({
          version: 2,
          content: "Stale overwrite attempt",
        }),
      }),
      makeRouteContext({ id: draftPost.id }),
    );
    expect(staleRes.status).toBe(409);

    // Concurrent updates with the same version: one wins (200), one gets 409.
    const concurrentEdits = await Promise.all([
      patchPostById(
        new Request(`http://localhost:3000/api/posts/${draftPost.id}`, {
          method: "PATCH",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            cookie: author.cookie,
          },
          body: JSON.stringify({ version: 3, content: "Edit A" }),
        }),
        makeRouteContext({ id: draftPost.id }),
      ),
      patchPostById(
        new Request(`http://localhost:3000/api/posts/${draftPost.id}`, {
          method: "PATCH",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            cookie: author.cookie,
          },
          body: JSON.stringify({ version: 3, content: "Edit B" }),
        }),
        makeRouteContext({ id: draftPost.id }),
      ),
    ]);
    const statuses = concurrentEdits.map((r) => r.status).sort();
    expect(statuses).toEqual([200, 409]);

    // Other user and Admin both get 403 when trying to edit another user's published post.
    for (const editorCookie of [otherUser.cookie, admin.cookie]) {
      const forbiddenEdit = await patchPostById(
        new Request(`http://localhost:3000/api/posts/${draftPost.id}`, {
          method: "PATCH",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            cookie: editorCookie,
          },
          body: JSON.stringify({ version: 4, title: "Hijacked" }),
        }),
        makeRouteContext({ id: draftPost.id }),
      );
      expect(forbiddenEdit.status).toBe(403);
    }

    // Author can unpublish back to DRAFT, hiding it from public feed.
    const unpublishRes = await patchPostById(
      new Request(`http://localhost:3000/api/posts/${draftPost.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: author.cookie,
        },
        body: JSON.stringify({ version: 4, status: "DRAFT" }),
      }),
      makeRouteContext({ id: draftPost.id }),
    );
    expect(unpublishRes.status).toBe(200);
    const feedAfterUnpublish = await (
      await getPublicPosts(new Request("http://localhost:3000/api/posts"))
    ).json();
    expect(feedAfterUnpublish.total).toBe(0);
  });

  it("allows author or Admin to delete a post transactionally with its comments, and blocks others", async () => {
    const author = await createTestUserCookie(
      "Author",
      "del-author@example.com",
      "198.51.100.37",
    );
    const otherUser = await createTestUserCookie(
      "Other",
      "del-other@example.com",
      "198.51.100.38",
    );
    const admin = await createTestUserCookie(
      "Admin",
      "del-admin@example.com",
      "198.51.100.39",
      true,
    );

    const createRes = await createPost(
      new Request("http://localhost:3000/api/posts", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: author.cookie,
        },
        body: JSON.stringify({
          title: "Post To Delete",
          content: "Body",
          status: "PUBLISHED",
        }),
      }),
    );
    const { post } = await createRes.json();

    await CommentModel.create({
      postId: new mongoose.Types.ObjectId(post.id),
      authorId: new mongoose.Types.ObjectId(otherUser.userId),
      content: "Comment to cascade delete",
    });

    // Other user gets 403.
    const forbiddenDel = await deletePostById(
      new Request(`http://localhost:3000/api/posts/${post.id}`, {
        method: "DELETE",
        headers: {
          origin: "http://localhost:3000",
          cookie: otherUser.cookie,
        },
      }),
      makeRouteContext({ id: post.id }),
    );
    expect(forbiddenDel.status).toBe(403);

    // Admin can delete any post, and comments are deleted in the transaction.
    const adminDel = await deletePostById(
      new Request(`http://localhost:3000/api/posts/${post.id}`, {
        method: "DELETE",
        headers: {
          origin: "http://localhost:3000",
          cookie: admin.cookie,
        },
      }),
      makeRouteContext({ id: post.id }),
    );
    expect(adminDel.status).toBe(200);
    expect(await PostModel.countDocuments({ _id: post.id })).toBe(0);
    expect(await CommentModel.countDocuments({ postId: post.id })).toBe(0);
  });

  it("runs seedDemoDatabase idempotently without duplicating records", async () => {
    const db = await getMongoDb();
    const first = await seedDemoDatabase(db);
    const second = await seedDemoDatabase(db);

    expect(first.usersTotal).toBe(2);
    expect(first.postsCreated).toBe(6);
    expect(second.postsCreated).toBe(0);
    expect(second.postsTotal).toBe(6);
  });
});
