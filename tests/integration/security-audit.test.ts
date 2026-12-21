import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PATCH as adminPostVisibility } from "@/app/api/admin/posts/[id]/visibility/route";
import { PATCH as resolveAdminReport } from "@/app/api/admin/reports/[id]/route";
import { POST as postAuthHandler } from "@/app/api/auth/[...all]/route";
import {
  DELETE as deleteComment,
  PATCH as patchComment,
} from "@/app/api/comments/[id]/route";
import { PATCH as patchCommentVisibility } from "@/app/api/comments/[id]/visibility/route";
import {
  DELETE as deleteBookmark,
  PUT as putBookmark,
} from "@/app/api/posts/[id]/bookmark/route";
import { POST as createComment } from "@/app/api/posts/[id]/comments/route";
import {
  DELETE as deleteLike,
  PUT as putLike,
} from "@/app/api/posts/[id]/like/route";
import {
  DELETE as deletePost,
  PATCH as patchPost,
} from "@/app/api/posts/[id]/route";
import { GET as getPublicPosts, POST as createPost } from "@/app/api/posts/route";
import { POST as createReport } from "@/app/api/reports/route";
import { getMongoDb } from "@/lib/db";
import { resetRateLimitStore } from "@/lib/rate-limit";
import { parseObjectId } from "@/lib/security";
import { CommentModel } from "@/models/comment.model";
import { promoteUserToAdminByEmail } from "../../scripts/make-admin";
import {
  clearTestDatabase,
  setupTestDatabase,
  teardownTestDatabase,
} from "../helpers/test-db";

function extractCookieHeader(response: Response): string {
  const setCookieHeader = response.headers.get("set-cookie");
  if (!setCookieHeader) return "";
  return setCookieHeader
    .split(/,(?=\s*[^;=,\s]+=[^;]+)/)
    .map((part) => part.split(";")[0]?.trim() ?? "")
    .filter(Boolean)
    .join("; ");
}

function makeRouteContext<T extends Record<string, string>>(params: T): {
  params: Promise<T>;
} {
  return { params: Promise.resolve(params) };
}

async function createTestUser(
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

describe("Phase 7: Security audit regression tests", () => {
  beforeAll(async () => {
    await setupTestDatabase();
  });

  beforeEach(async () => {
    await clearTestDatabase();
    await resetRateLimitStore();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  it("rejects non-24-hex ObjectIds (including 12-byte strings) and unexpected query params", async () => {
    expect(parseObjectId("12bytesstrin")).toBeNull();
    expect(parseObjectId("not-an-objectid")).toBeNull();
    expect(parseObjectId("507f1f77bcf86cd799439011")).not.toBeNull();

    const injectionQueryRes = await getPublicPosts(
      new Request("http://localhost:3000/api/posts?status=DRAFT"),
    );
    expect(injectionQueryRes.status).toBe(400);

    const whereQueryRes = await getPublicPosts(
      new Request("http://localhost:3000/api/posts?$where=1"),
    );
    expect(whereQueryRes.status).toBe(400);
  });

  it("hides Admin-hidden post existence (404) from non-authors on PATCH/DELETE and blocks editing comments on hidden posts", async () => {
    const author = await createTestUser("Author", "sec-author@example.com", "198.51.100.81");
    const other = await createTestUser("Other", "sec-other@example.com", "198.51.100.82");
    const admin = await createTestUser("Admin", "sec-admin@example.com", "198.51.100.83", true);

    const createRes = await createPost(
      new Request("http://localhost:3000/api/posts", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: author.cookie,
        },
        body: JSON.stringify({
          title: "Security Audit Post",
          content: "Body",
          status: "PUBLISHED",
        }),
      }),
    );
    const { post } = await createRes.json();

    const commentRes = await createComment(
      new Request(`http://localhost:3000/api/posts/${post.id}/comments`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: other.cookie,
        },
        body: JSON.stringify({ content: "Comment on post" }),
      }),
      makeRouteContext({ id: post.id }),
    );
    const { comment } = await commentRes.json();

    // Admin hides the post.
    const hidePostRes = await adminPostVisibility(
      new Request(`http://localhost:3000/api/admin/posts/${post.id}/visibility`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: admin.cookie,
        },
        body: JSON.stringify({ isHidden: true }),
      }),
      makeRouteContext({ id: post.id }),
    );
    expect(hidePostRes.status).toBe(200);

    // Non-author gets 404 (not 403) when probing hidden post on PATCH and DELETE.
    expect(
      (
        await patchPost(
          new Request(`http://localhost:3000/api/posts/${post.id}`, {
            method: "PATCH",
            headers: {
              "content-type": "application/json",
              origin: "http://localhost:3000",
              cookie: other.cookie,
            },
            body: JSON.stringify({ version: 1, title: "Probe" }),
          }),
          makeRouteContext({ id: post.id }),
        )
      ).status,
    ).toBe(404);

    expect(
      (
        await deletePost(
          new Request(`http://localhost:3000/api/posts/${post.id}`, {
            method: "DELETE",
            headers: {
              origin: "http://localhost:3000",
              cookie: other.cookie,
            },
          }),
          makeRouteContext({ id: post.id }),
        )
      ).status,
    ).toBe(404);

    // Comment author cannot edit their comment while the parent post is hidden.
    expect(
      (
        await patchComment(
          new Request(`http://localhost:3000/api/comments/${comment.id}`, {
            method: "PATCH",
            headers: {
              "content-type": "application/json",
              origin: "http://localhost:3000",
              cookie: other.cookie,
            },
            body: JSON.stringify({ content: "Edit on hidden post" }),
          }),
          makeRouteContext({ id: comment.id }),
        )
      ).status,
    ).toBe(404);

    // Non-author probing DELETE on a comment belonging to a hidden post gets 404.
    expect(
      (
        await deleteComment(
          new Request(`http://localhost:3000/api/comments/${comment.id}`, {
            method: "DELETE",
            headers: {
              origin: "http://localhost:3000",
              cookie: author.cookie,
            },
          }),
          makeRouteContext({ id: comment.id }),
        )
      ).status,
    ).toBe(404);
  });

  it("blocks reporting hidden comments and clears hiddenByRole when deleting a hidden comment with replies", async () => {
    const author = await createTestUser("Author", "sec2-author@example.com", "198.51.100.84");
    const commenter = await createTestUser("Commenter", "sec2-commenter@example.com", "198.51.100.85");
    const admin = await createTestUser("Admin", "sec2-admin@example.com", "198.51.100.86", true);

    const { post } = await (
      await createPost(
        new Request("http://localhost:3000/api/posts", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            cookie: author.cookie,
          },
          body: JSON.stringify({
            title: "Comment Audit Post",
            content: "Body",
            status: "PUBLISHED",
          }),
        }),
      )
    ).json();

    const { comment: parent } = await (
      await createComment(
        new Request(`http://localhost:3000/api/posts/${post.id}/comments`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            cookie: commenter.cookie,
          },
          body: JSON.stringify({ content: "Parent comment" }),
        }),
        makeRouteContext({ id: post.id }),
      )
    ).json();

    // Add a reply before hiding parent.
    await createComment(
      new Request(`http://localhost:3000/api/posts/${post.id}/comments`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: author.cookie,
        },
        body: JSON.stringify({ content: "Reply", parentId: parent.id }),
      }),
      makeRouteContext({ id: post.id }),
    );

    // Admin hides the parent comment.
    await patchCommentVisibility(
      new Request(`http://localhost:3000/api/comments/${parent.id}/visibility`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: admin.cookie,
        },
        body: JSON.stringify({ isHidden: true }),
      }),
      makeRouteContext({ id: parent.id }),
    );

    // Reporting an already-hidden comment returns 404.
    const reportHiddenRes = await createReport(
      new Request("http://localhost:3000/api/reports", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: author.cookie,
        },
        body: JSON.stringify({
          targetType: "COMMENT",
          targetId: parent.id,
          reason: "SPAM",
        }),
      }),
    );
    expect(reportHiddenRes.status).toBe(404);

    // Comment author deletes parent with reply -> hiddenByRole is cleared too.
    const delRes = await deleteComment(
      new Request(`http://localhost:3000/api/comments/${parent.id}`, {
        method: "DELETE",
        headers: {
          origin: "http://localhost:3000",
          cookie: commenter.cookie,
        },
      }),
      makeRouteContext({ id: parent.id }),
    );
    expect(delRes.status).toBe(200);
    const updatedParent = await CommentModel.findById(parent.id).lean();
    expect(updatedParent?.isDeleted).toBe(true);
    expect(updatedParent?.isHidden).toBe(false);
    expect(updatedParent?.hiddenByRole).toBeNull();
  });

  it("rejects missing or untrusted Origin on likes, bookmarks, reports, and admin writes", async () => {
    const fakeId = "507f1f77bcf86cd799439011";
    const checks = [
      putLike(
        new Request(`http://localhost:3000/api/posts/${fakeId}/like`, {
          method: "PUT",
        }),
        makeRouteContext({ id: fakeId }),
      ),
      deleteLike(
        new Request(`http://localhost:3000/api/posts/${fakeId}/like`, {
          method: "DELETE",
          headers: { origin: "https://evil.example.com" },
        }),
        makeRouteContext({ id: fakeId }),
      ),
      putBookmark(
        new Request(`http://localhost:3000/api/posts/${fakeId}/bookmark`, {
          method: "PUT",
        }),
        makeRouteContext({ id: fakeId }),
      ),
      deleteBookmark(
        new Request(`http://localhost:3000/api/posts/${fakeId}/bookmark`, {
          method: "DELETE",
          headers: { origin: "https://evil.example.com" },
        }),
        makeRouteContext({ id: fakeId }),
      ),
      createReport(
        new Request("http://localhost:3000/api/reports", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            targetType: "POST",
            targetId: fakeId,
            reason: "SPAM",
          }),
        }),
      ),
      resolveAdminReport(
        new Request(`http://localhost:3000/api/admin/reports/${fakeId}`, {
          method: "PATCH",
          headers: { origin: "https://evil.example.com" },
        }),
        makeRouteContext({ id: fakeId }),
      ),
      adminPostVisibility(
        new Request(`http://localhost:3000/api/admin/posts/${fakeId}/visibility`, {
          method: "PATCH",
        }),
        makeRouteContext({ id: fakeId }),
      ),
    ];

    const responses = await Promise.all(checks);
    for (const res of responses) {
      expect(res.status).toBe(403);
    }
  });
});
