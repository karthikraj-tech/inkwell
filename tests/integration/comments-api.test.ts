import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST as postAuthHandler } from "@/app/api/auth/[...all]/route";
import {
  DELETE as deleteComment,
  PATCH as patchComment,
} from "@/app/api/comments/[id]/route";
import { PATCH as patchCommentVisibility } from "@/app/api/comments/[id]/visibility/route";
import {
  GET as getPostComments,
  POST as createComment,
} from "@/app/api/posts/[id]/comments/route";
import { POST as createPost } from "@/app/api/posts/route";
import {
  DELETED_COMMENT_PLACEHOLDER,
  HIDDEN_COMMENT_PLACEHOLDER,
} from "@/lib/comments";
import { getMongoDb } from "@/lib/db";
import { COMMENT_CREATE_RATE_LIMIT, resetRateLimitStore } from "@/lib/rate-limit";
import { CommentModel } from "@/models/comment.model";
import { promoteUserToAdminByEmail } from "../../scripts/make-admin";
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

async function createTestPost(
  cookie: string,
  title: string,
  status: "PUBLISHED" | "DRAFT" = "PUBLISHED",
): Promise<string> {
  const res = await createPost(
    new Request("http://localhost:3000/api/posts", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        cookie,
      },
      body: JSON.stringify({
        title,
        content: "Sample post body for comment tests.",
        status,
      }),
    }),
  );
  expect(res.status).toBe(201);
  const data = (await res.json()) as { post: { id: string } };
  return data.post.id;
}

describe("Phase 4: Comments REST API", () => {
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

  it("blocks comments on draft posts and enforces auth, origin, and length validation", async () => {
    const author = await createTestUser("Author", "c-author@example.com", "198.51.100.51");
    const reader = await createTestUser("Reader", "c-reader@example.com", "198.51.100.52");
    const admin = await createTestUser("Admin", "c-admin@example.com", "198.51.100.53", true);

    const draftPostId = await createTestPost(author.cookie, "Private Draft", "DRAFT");
    const pubPostId = await createTestPost(author.cookie, "Public Post", "PUBLISHED");

    // Draft posts neither show nor accept comments (even for post author / Admin).
    for (const headers of [{}, { cookie: reader.cookie }, { cookie: author.cookie }, { cookie: admin.cookie }]) {
      const listRes = await getPostComments(
        new Request(`http://localhost:3000/api/posts/${draftPostId}/comments`, {
          headers: headers as HeadersInit,
        }),
        makeRouteContext({ id: draftPostId }),
      );
      expect(listRes.status).toBe(404);
    }

    for (const cookie of [reader.cookie, author.cookie, admin.cookie]) {
      const postRes = await createComment(
        new Request(`http://localhost:3000/api/posts/${draftPostId}/comments`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            cookie,
          },
          body: JSON.stringify({ content: "Should fail on draft" }),
        }),
        makeRouteContext({ id: draftPostId }),
      );
      expect(postRes.status).toBe(404);
    }

    // Anonymous POST -> 401; untrusted Origin -> 403.
    const anonRes = await createComment(
      new Request(`http://localhost:3000/api/posts/${pubPostId}/comments`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({ content: "Anonymous comment" }),
      }),
      makeRouteContext({ id: pubPostId }),
    );
    expect(anonRes.status).toBe(401);

    const badOriginRes = await createComment(
      new Request(`http://localhost:3000/api/posts/${pubPostId}/comments`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://evil.example.com",
          cookie: reader.cookie,
        },
        body: JSON.stringify({ content: "CSRF comment" }),
      }),
      makeRouteContext({ id: pubPostId }),
    );
    expect(badOriginRes.status).toBe(403);

    // Length & strict schema validation.
    const tooLongRes = await createComment(
      new Request(`http://localhost:3000/api/posts/${pubPostId}/comments`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: reader.cookie,
        },
        body: JSON.stringify({ content: "a".repeat(2001) }),
      }),
      makeRouteContext({ id: pubPostId }),
    );
    expect(tooLongRes.status).toBe(400);

    const extraFieldRes = await createComment(
      new Request(`http://localhost:3000/api/posts/${pubPostId}/comments`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: reader.cookie,
        },
        body: JSON.stringify({
          content: "Valid text",
          isHidden: true,
        }),
      }),
      makeRouteContext({ id: pubPostId }),
    );
    expect(extraFieldRes.status).toBe(400);
  });

  it("enforces same-post top-level replies and paginates comments and replies", async () => {
    const author = await createTestUser("Author", "p-author@example.com", "198.51.100.54");
    const reader = await createTestUser("Reader", "p-reader@example.com", "198.51.100.55");

    const postA = await createTestPost(author.cookie, "Post A", "PUBLISHED");
    const postB = await createTestPost(author.cookie, "Post B", "PUBLISHED");

    // Create 3 top-level comments on Post A.
    const topIds: string[] = [];
    for (let i = 1; i <= 3; i++) {
      const res = await createComment(
        new Request(`http://localhost:3000/api/posts/${postA}/comments`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            cookie: reader.cookie,
          },
          body: JSON.stringify({ content: `Top comment ${i}` }),
        }),
        makeRouteContext({ id: postA }),
      );
      expect(res.status).toBe(201);
      topIds.push((await res.json()).comment.id as string);
    }

    // Create 3 replies under Top comment 1.
    const replyIds: string[] = [];
    for (let i = 1; i <= 3; i++) {
      const res = await createComment(
        new Request(`http://localhost:3000/api/posts/${postA}/comments`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            cookie: author.cookie,
          },
          body: JSON.stringify({
            content: `Reply ${i}`,
            parentId: topIds[0],
          }),
        }),
        makeRouteContext({ id: postA }),
      );
      expect(res.status).toBe(201);
      replyIds.push((await res.json()).comment.id as string);
    }

    // Reject replying to a reply (only 1 level allowed).
    const nestedRes = await createComment(
      new Request(`http://localhost:3000/api/posts/${postA}/comments`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: reader.cookie,
        },
        body: JSON.stringify({
          content: "Too deep",
          parentId: replyIds[0],
        }),
      }),
      makeRouteContext({ id: postA }),
    );
    expect(nestedRes.status).toBe(400);

    // Reject cross-post reply (parent belongs to Post A, request targets Post B).
    const crossPostRes = await createComment(
      new Request(`http://localhost:3000/api/posts/${postB}/comments`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: reader.cookie,
        },
        body: JSON.stringify({
          content: "Cross-post reply attempt",
          parentId: topIds[0],
        }),
      }),
      makeRouteContext({ id: postB }),
    );
    expect(crossPostRes.status).toBe(400);

    // Missing parent returns 404.
    const missingParentRes = await createComment(
      new Request(`http://localhost:3000/api/posts/${postA}/comments`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: reader.cookie,
        },
        body: JSON.stringify({
          content: "Orphan reply",
          parentId: new mongoose.Types.ObjectId().toString(),
        }),
      }),
      makeRouteContext({ id: postA }),
    );
    expect(missingParentRes.status).toBe(404);

    // Paginate top-level comments (limit=2) and replies (replyLimit=2).
    const page1Res = await getPostComments(
      new Request(
        `http://localhost:3000/api/posts/${postA}/comments?page=1&limit=2&replyLimit=2`,
      ),
      makeRouteContext({ id: postA }),
    );
    expect(page1Res.status).toBe(200);
    const page1 = await page1Res.json();
    expect(page1.total).toBe(3);
    expect(page1.totalPages).toBe(2);
    expect(page1.items).toHaveLength(2);
    expect(page1.items[0].replies).toHaveLength(2);
    expect(page1.items[0].replyCount).toBe(3);
    expect(page1.items[0].hasMoreReplies).toBe(true);

    // Reject limits above max (50).
    const overLimitRes = await getPostComments(
      new Request(`http://localhost:3000/api/posts/${postA}/comments?limit=100`),
      makeRouteContext({ id: postA }),
    );
    expect(overLimitRes.status).toBe(400);
  });

  it("enforces role permissions for edit (isEdited), hide/unhide (never leaking hidden text), and delete placeholder", async () => {
    const postAuthor = await createTestUser("Post Author", "r-postauthor@example.com", "198.51.100.56");
    const commenter = await createTestUser("Commenter", "r-commenter@example.com", "198.51.100.57");
    const otherUser = await createTestUser("Other", "r-other@example.com", "198.51.100.58");
    const admin = await createTestUser("Admin", "r-admin@example.com", "198.51.100.59", true);

    const postId = await createTestPost(postAuthor.cookie, "Moderation Post", "PUBLISHED");

    const createRes = await createComment(
      new Request(`http://localhost:3000/api/posts/${postId}/comments`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: commenter.cookie,
        },
        body: JSON.stringify({ content: "Original secret opinion" }),
      }),
      makeRouteContext({ id: postId }),
    );
    const { comment } = await createRes.json();
    expect(comment.isEdited).toBe(false);

    // Post author, other user, and Admin cannot edit another user's comment.
    for (const cookie of [postAuthor.cookie, otherUser.cookie, admin.cookie]) {
      const forbiddenEdit = await patchComment(
        new Request(`http://localhost:3000/api/comments/${comment.id}`, {
          method: "PATCH",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            cookie,
          },
          body: JSON.stringify({ content: "Hijacked edit" }),
        }),
        makeRouteContext({ id: comment.id }),
      );
      expect(forbiddenEdit.status).toBe(403);
    }

    // Comment author can edit and gets isEdited: true.
    const editRes = await patchComment(
      new Request(`http://localhost:3000/api/comments/${comment.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: commenter.cookie,
        },
        body: JSON.stringify({ content: "Edited opinion text" }),
      }),
      makeRouteContext({ id: comment.id }),
    );
    expect(editRes.status).toBe(200);
    const editedJson = await editRes.json();
    expect(editedJson.comment.content).toBe("Edited opinion text");
    expect(editedJson.comment.isEdited).toBe(true);

    // Comment author and other user cannot hide the comment (403).
    for (const cookie of [commenter.cookie, otherUser.cookie]) {
      const forbiddenHide = await patchCommentVisibility(
        new Request(`http://localhost:3000/api/comments/${comment.id}/visibility`, {
          method: "PATCH",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            cookie,
          },
          body: JSON.stringify({ isHidden: true }),
        }),
        makeRouteContext({ id: comment.id }),
      );
      expect(forbiddenHide.status).toBe(403);
    }

    // Post author hides the comment.
    const hideRes = await patchCommentVisibility(
      new Request(`http://localhost:3000/api/comments/${comment.id}/visibility`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: postAuthor.cookie,
        },
        body: JSON.stringify({ isHidden: true }),
      }),
      makeRouteContext({ id: comment.id }),
    );
    expect(hideRes.status).toBe(200);
    expect((await hideRes.json()).comment.isHidden).toBe(true);

    // Guests, other users, and the comment author NEVER receive hidden text.
    const nonModeratorHeaders: HeadersInit[] = [
      {},
      { cookie: otherUser.cookie },
      { cookie: commenter.cookie },
    ];
    for (const headers of nonModeratorHeaders) {
      const res = await getPostComments(
        new Request(`http://localhost:3000/api/posts/${postId}/comments`, {
          headers,
        }),
        makeRouteContext({ id: postId }),
      );
      const body = await res.json();
      expect(body.items[0].content).toBeNull();
      expect(body.items[0].placeholder).toBe(HIDDEN_COMMENT_PLACEHOLDER);
      expect(JSON.stringify(body)).not.toContain("Edited opinion text");
    }

    // Post author and Admin CAN still see hidden content for moderation.
    for (const cookie of [postAuthor.cookie, admin.cookie]) {
      const res = await getPostComments(
        new Request(`http://localhost:3000/api/posts/${postId}/comments`, {
          headers: { cookie },
        }),
        makeRouteContext({ id: postId }),
      );
      const body = await res.json();
      expect(body.items[0].content).toBe("Edited opinion text");
    }

    // Editing or replying to a hidden comment returns 409.
    const editHiddenRes = await patchComment(
      new Request(`http://localhost:3000/api/comments/${comment.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: commenter.cookie,
        },
        body: JSON.stringify({ content: "Try editing while hidden" }),
      }),
      makeRouteContext({ id: comment.id }),
    );
    expect(editHiddenRes.status).toBe(409);

    const replyHiddenRes = await createComment(
      new Request(`http://localhost:3000/api/posts/${postId}/comments`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: otherUser.cookie,
        },
        body: JSON.stringify({ content: "Reply to hidden", parentId: comment.id }),
      }),
      makeRouteContext({ id: postId }),
    );
    expect(replyHiddenRes.status).toBe(409);

    // Admin unhides the comment.
    const unhideRes = await patchCommentVisibility(
      new Request(`http://localhost:3000/api/comments/${comment.id}/visibility`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: admin.cookie,
        },
        body: JSON.stringify({ isHidden: false }),
      }),
      makeRouteContext({ id: comment.id }),
    );
    expect(unhideRes.status).toBe(200);
    expect((await unhideRes.json()).comment.isHidden).toBe(false);

    // Add a reply under the comment, then verify non-authors cannot delete.
    const replyRes = await createComment(
      new Request(`http://localhost:3000/api/posts/${postId}/comments`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: otherUser.cookie,
        },
        body: JSON.stringify({ content: "Keeping this reply alive", parentId: comment.id }),
      }),
      makeRouteContext({ id: postId }),
    );
    const { comment: reply } = await replyRes.json();

    for (const cookie of [postAuthor.cookie, otherUser.cookie, admin.cookie]) {
      const forbiddenDel = await deleteComment(
        new Request(`http://localhost:3000/api/comments/${comment.id}`, {
          method: "DELETE",
          headers: {
            origin: "http://localhost:3000",
            cookie,
          },
        }),
        makeRouteContext({ id: comment.id }),
      );
      expect(forbiddenDel.status).toBe(403);
    }

    // Comment author deletes parent with reply -> text wiped & placeholder kept.
    const delParentRes = await deleteComment(
      new Request(`http://localhost:3000/api/comments/${comment.id}`, {
        method: "DELETE",
        headers: {
          origin: "http://localhost:3000",
          cookie: commenter.cookie,
        },
      }),
      makeRouteContext({ id: comment.id }),
    );
    expect(delParentRes.status).toBe(200);
    expect(await delParentRes.json()).toMatchObject({
      deleted: true,
      placeholder: true,
    });

    const rawDeleted = await CommentModel.findById(comment.id).lean();
    expect(rawDeleted?.content).toBe("");
    expect(rawDeleted?.isDeleted).toBe(true);

    const listAfterDelete = await (
      await getPostComments(
        new Request(`http://localhost:3000/api/posts/${postId}/comments`, {
          headers: { cookie: admin.cookie },
        }),
        makeRouteContext({ id: postId }),
      )
    ).json();
    expect(listAfterDelete.items[0].content).toBeNull();
    expect(listAfterDelete.items[0].author).toBeNull();
    expect(listAfterDelete.items[0].placeholder).toBe(DELETED_COMMENT_PLACEHOLDER);
    expect(listAfterDelete.items[0].replies[0].content).toBe("Keeping this reply alive");
    expect(JSON.stringify(listAfterDelete)).not.toContain("Edited opinion text");

    // Replying to a deleted comment returns 409.
    const replyDeletedRes = await createComment(
      new Request(`http://localhost:3000/api/posts/${postId}/comments`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: otherUser.cookie,
        },
        body: JSON.stringify({ content: "Late reply", parentId: comment.id }),
      }),
      makeRouteContext({ id: postId }),
    );
    expect(replyDeletedRes.status).toBe(409);

    // Deleting the last remaining reply cleans up the orphaned deleted parent too.
    const delReplyRes = await deleteComment(
      new Request(`http://localhost:3000/api/comments/${reply.id}`, {
        method: "DELETE",
        headers: {
          origin: "http://localhost:3000",
          cookie: otherUser.cookie,
        },
      }),
      makeRouteContext({ id: reply.id }),
    );
    expect(delReplyRes.status).toBe(200);
    expect(await CommentModel.countDocuments({ postId })).toBe(0);
  });

  it("rate limits comment creation per user without blocking other users", async () => {
    const author = await createTestUser("Author", "rl-author@example.com", "198.51.100.60");
    const spammer = await createTestUser("Spammer", "rl-spammer@example.com", "198.51.100.61");
    const other = await createTestUser("Other", "rl-other@example.com", "198.51.100.62");

    const postId = await createTestPost(author.cookie, "Rate Limit Post", "PUBLISHED");

    for (let i = 0; i < COMMENT_CREATE_RATE_LIMIT.max; i++) {
      const res = await createComment(
        new Request(`http://localhost:3000/api/posts/${postId}/comments`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3000",
            cookie: spammer.cookie,
          },
          body: JSON.stringify({ content: `Comment ${i + 1}` }),
        }),
        makeRouteContext({ id: postId }),
      );
      expect(res.status).toBe(201);
    }

    const blockedRes = await createComment(
      new Request(`http://localhost:3000/api/posts/${postId}/comments`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: spammer.cookie,
        },
        body: JSON.stringify({ content: "One too many" }),
      }),
      makeRouteContext({ id: postId }),
    );
    expect(blockedRes.status).toBe(429);
    expect(blockedRes.headers.get("retry-after")).toBeTruthy();

    // Another user has their own independent bucket and can still comment.
    const otherRes = await createComment(
      new Request(`http://localhost:3000/api/posts/${postId}/comments`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: other.cookie,
        },
        body: JSON.stringify({ content: "Legit comment from another user" }),
      }),
      makeRouteContext({ id: postId }),
    );
    expect(otherRes.status).toBe(201);
  });
});
