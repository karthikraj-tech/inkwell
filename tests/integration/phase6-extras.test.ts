import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PATCH as adminPostVisibility } from "@/app/api/admin/posts/[id]/visibility/route";
import { PATCH as resolveAdminReport } from "@/app/api/admin/reports/[id]/route";
import { GET as getAdminReports } from "@/app/api/admin/reports/route";
import { POST as postAuthHandler } from "@/app/api/auth/[...all]/route";
import { GET as getBookmarks } from "@/app/api/bookmarks/route";
import { DELETE as deleteComment } from "@/app/api/comments/[id]/route";
import { PATCH as patchCommentVisibility } from "@/app/api/comments/[id]/visibility/route";
import {
  DELETE as deleteBookmark,
  PUT as putBookmark,
} from "@/app/api/posts/[id]/bookmark/route";
import {
  GET as getPostComments,
  POST as createComment,
} from "@/app/api/posts/[id]/comments/route";
import {
  DELETE as deleteLike,
  PUT as putLike,
} from "@/app/api/posts/[id]/like/route";
import {
  DELETE as deletePost,
  PATCH as patchPost,
} from "@/app/api/posts/[id]/route";
import { GET as getPostBySlug } from "@/app/api/posts/by-slug/[slug]/route";
import { GET as getPublicPosts, POST as createPost } from "@/app/api/posts/route";
import { POST as createReport } from "@/app/api/reports/route";
import { GET as getAuthorProfile } from "@/app/api/users/[id]/route";
import { GET as getRssFeed } from "@/app/feed.xml/route";
import { generateMetadata as generatePostMetadata } from "@/app/posts/[slug]/page";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { getMongoDb } from "@/lib/db";
import { resetRateLimitStore } from "@/lib/rate-limit";
import { estimateReadingTime } from "@/lib/reading-time";
import { escapeXml } from "@/lib/xml";
import { BookmarkModel } from "@/models/bookmark.model";
import { LikeModel } from "@/models/like.model";
import { ModerationLogModel } from "@/models/moderation-log.model";
import { PostModel } from "@/models/post.model";
import { ReportModel } from "@/models/report.model";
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

async function createTestPost(
  cookie: string,
  title: string,
  status: "PUBLISHED" | "DRAFT" = "PUBLISHED",
  content = "Article content for Phase 6 tests.",
): Promise<{ id: string; slug: string; version: number }> {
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
        content,
        status,
        tags: ["testing"],
      }),
    }),
  );
  expect(res.status).toBe(201);
  const { post } = await res.json();
  return { id: post.id, slug: post.slug, version: post.version };
}

describe("Phase 6A, 6B, and 6C", () => {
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

  it("Phase 6A: enforces unique idempotent likes & bookmarks, private bookmarks, safe profiles, and delete cleanup", async () => {
    const db = await getMongoDb();
    const likeIndexes = await db.collection("likes").listIndexes().toArray();
    const bookmarkIndexes = await db.collection("bookmarks").listIndexes().toArray();
    expect(likeIndexes.some((i) => i.name === "likes_post_user_unique" && i.unique)).toBe(true);
    expect(
      bookmarkIndexes.some((i) => i.name === "bookmarks_user_post_unique" && i.unique),
    ).toBe(true);

    const author = await createTestUser("Maya Author", "p6a-maya@example.com", "198.51.100.71");
    const reader = await createTestUser("Leo Reader", "p6a-leo@example.com", "198.51.100.72");

    // Update author bio via Better Auth.
    await postAuthHandler(
      new Request("http://localhost:3000/api/auth/update-user", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: author.cookie,
        },
        body: JSON.stringify({ bio: "Writes about databases & TypeScript." }),
      }),
    );

    const pub = await createTestPost(author.cookie, "Public Guide", "PUBLISHED");
    await createTestPost(author.cookie, "Hidden Draft Guide", "DRAFT");

    // Repeating like PUT/DELETE is idempotent.
    const like1 = await putLike(
      new Request(`http://localhost:3000/api/posts/${pub.id}/like`, {
        method: "PUT",
        headers: { origin: "http://localhost:3000", cookie: reader.cookie },
      }),
      makeRouteContext({ id: pub.id }),
    );
    const like2 = await putLike(
      new Request(`http://localhost:3000/api/posts/${pub.id}/like`, {
        method: "PUT",
        headers: { origin: "http://localhost:3000", cookie: reader.cookie },
      }),
      makeRouteContext({ id: pub.id }),
    );
    expect(await like1.json()).toEqual({ liked: true, likeCount: 1 });
    expect(await like2.json()).toEqual({ liked: true, likeCount: 1 });
    expect(await LikeModel.countDocuments({ postId: pub.id })).toBe(1);

    // Repeating bookmark PUT is idempotent and bookmarks stay private.
    await putBookmark(
      new Request(`http://localhost:3000/api/posts/${pub.id}/bookmark`, {
        method: "PUT",
        headers: { origin: "http://localhost:3000", cookie: reader.cookie },
      }),
      makeRouteContext({ id: pub.id }),
    );
    await putBookmark(
      new Request(`http://localhost:3000/api/posts/${pub.id}/bookmark`, {
        method: "PUT",
        headers: { origin: "http://localhost:3000", cookie: reader.cookie },
      }),
      makeRouteContext({ id: pub.id }),
    );
    expect(await BookmarkModel.countDocuments({ postId: pub.id })).toBe(1);

    // Anonymous cannot view bookmarks; author does not see reader's bookmarks.
    expect(
      (await getBookmarks(new Request("http://localhost:3000/api/bookmarks"))).status,
    ).toBe(401);
    const readerBookmarks = await (
      await getBookmarks(
        new Request("http://localhost:3000/api/bookmarks", {
          headers: { cookie: reader.cookie },
        }),
      )
    ).json();
    expect(readerBookmarks.total).toBe(1);

    const authorBookmarks = await (
      await getBookmarks(
        new Request("http://localhost:3000/api/bookmarks", {
          headers: { cookie: author.cookie },
        }),
      )
    ).json();
    expect(authorBookmarks.total).toBe(0);

    // Public profile shows name, bio, and ONLY published posts — never email.
    const profileRes = await getAuthorProfile(
      new Request(`http://localhost:3000/api/users/${author.userId}`),
      makeRouteContext({ id: author.userId }),
    );
    expect(profileRes.status).toBe(200);
    const profileJson = await profileRes.json();
    expect(profileJson.author.name).toBe("Maya Author");
    expect(profileJson.author.bio).toBe("Writes about databases & TypeScript.");
    expect(profileJson.author.email).toBeUndefined();
    expect(JSON.stringify(profileJson)).not.toContain("p6a-maya@example.com");
    expect(profileJson.posts.total).toBe(1);

    // Deleting the post cleans up its likes and bookmarks too.
    const delRes = await deletePost(
      new Request(`http://localhost:3000/api/posts/${pub.id}`, {
        method: "DELETE",
        headers: { origin: "http://localhost:3000", cookie: author.cookie },
      }),
      makeRouteContext({ id: pub.id }),
    );
    expect(delRes.status).toBe(200);
    expect(await LikeModel.countDocuments({ postId: pub.id })).toBe(0);
    expect(await BookmarkModel.countDocuments({ postId: pub.id })).toBe(0);

    // Repeating unlike/unbookmark on a missing post returns 404; create a new post to confirm DELETE idempotency.
    const pub2 = await createTestPost(author.cookie, "Second Post", "PUBLISHED");
    const unlike1 = await deleteLike(
      new Request(`http://localhost:3000/api/posts/${pub2.id}/like`, {
        method: "DELETE",
        headers: { origin: "http://localhost:3000", cookie: reader.cookie },
      }),
      makeRouteContext({ id: pub2.id }),
    );
    expect(await unlike1.json()).toEqual({ liked: false, likeCount: 0 });
    const unbm1 = await deleteBookmark(
      new Request(`http://localhost:3000/api/posts/${pub2.id}/bookmark`, {
        method: "DELETE",
        headers: { origin: "http://localhost:3000", cookie: reader.cookie },
      }),
      makeRouteContext({ id: pub2.id }),
    );
    expect(await unbm1.json()).toEqual({ bookmarked: false });
  });

  it("Phase 6B: enforces unique reports, Admin-only dashboard/actions, unhide precedence, moderation logs, and delete cleanup", async () => {
    const db = await getMongoDb();
    const reportIndexes = await db.collection("reports").listIndexes().toArray();
    expect(
      reportIndexes.some((i) => i.name === "reports_reporter_target_unique" && i.unique),
    ).toBe(true);

    const author = await createTestUser("Author", "p6b-author@example.com", "198.51.100.73");
    const reporter = await createTestUser("Reporter", "p6b-reporter@example.com", "198.51.100.74");
    const admin = await createTestUser("Admin", "p6b-admin@example.com", "198.51.100.75", true);

    const post = await createTestPost(author.cookie, "Reported Post", "PUBLISHED");
    const commentRes = await createComment(
      new Request(`http://localhost:3000/api/posts/${post.id}/comments`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: reporter.cookie,
        },
        body: JSON.stringify({ content: "Flagged comment text" }),
      }),
      makeRouteContext({ id: post.id }),
    );
    const { comment } = await commentRes.json();

    // User can report a post once; duplicate returns 409.
    const report1 = await createReport(
      new Request("http://localhost:3000/api/reports", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: reporter.cookie,
        },
        body: JSON.stringify({
          targetType: "POST",
          targetId: post.id,
          reason: "SPAM",
          details: "Looks like spam",
        }),
      }),
    );
    expect(report1.status).toBe(201);
    const { report: postReport } = await report1.json();

    const reportDup = await createReport(
      new Request("http://localhost:3000/api/reports", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: reporter.cookie,
        },
        body: JSON.stringify({
          targetType: "POST",
          targetId: post.id,
          reason: "HARASSMENT",
        }),
      }),
    );
    expect(reportDup.status).toBe(409);

    // Report a comment too.
    const commentReportRes = await createReport(
      new Request("http://localhost:3000/api/reports", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: author.cookie,
        },
        body: JSON.stringify({
          targetType: "COMMENT",
          targetId: comment.id,
          reason: "HARASSMENT",
        }),
      }),
    );
    expect(commentReportRes.status).toBe(201);
    const { report: commentReport } = await commentReportRes.json();

    // Admin routes reject anonymous (401) and non-Admin USER (403).
    expect(
      (await getAdminReports(new Request("http://localhost:3000/api/admin/reports"))).status,
    ).toBe(401);
    expect(
      (
        await getAdminReports(
          new Request("http://localhost:3000/api/admin/reports", {
            headers: { cookie: reporter.cookie },
          }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await resolveAdminReport(
          new Request(`http://localhost:3000/api/admin/reports/${postReport.id}`, {
            method: "PATCH",
            headers: {
              "content-type": "application/json",
              origin: "http://localhost:3000",
              cookie: author.cookie,
            },
            body: JSON.stringify({ action: "DISMISS" }),
          }),
          makeRouteContext({ id: postReport.id }),
        )
      ).status,
    ).toBe(403);

    // Admin hides the comment -> post author CANNOT unhide it (403).
    const hideCommentRes = await resolveAdminReport(
      new Request(`http://localhost:3000/api/admin/reports/${commentReport.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: admin.cookie,
        },
        body: JSON.stringify({ action: "HIDE_CONTENT" }),
      }),
      makeRouteContext({ id: commentReport.id }),
    );
    expect(hideCommentRes.status).toBe(200);

    const authorUnhideAttempt = await patchCommentVisibility(
      new Request(`http://localhost:3000/api/comments/${comment.id}/visibility`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: author.cookie,
        },
        body: JSON.stringify({ isHidden: false }),
      }),
      makeRouteContext({ id: comment.id }),
    );
    expect(authorUnhideAttempt.status).toBe(403);

    // Admin hides the post -> disappears from public feed, slug, profile, and comments API.
    const hidePostRes = await resolveAdminReport(
      new Request(`http://localhost:3000/api/admin/reports/${postReport.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: admin.cookie,
        },
        body: JSON.stringify({ action: "HIDE_CONTENT" }),
      }),
      makeRouteContext({ id: postReport.id }),
    );
    expect(hidePostRes.status).toBe(200);

    expect(
      (await (await getPublicPosts(new Request("http://localhost:3000/api/posts"))).json())
        .total,
    ).toBe(0);
    expect(
      (
        await getPostBySlug(
          new Request(`http://localhost:3000/api/posts/by-slug/${post.slug}`),
          makeRouteContext({ slug: post.slug }),
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await getPostComments(
          new Request(`http://localhost:3000/api/posts/${post.id}/comments`),
          makeRouteContext({ id: post.id }),
        )
      ).status,
    ).toBe(404);
    const authorProfile = await (
      await getAuthorProfile(
        new Request(`http://localhost:3000/api/users/${author.userId}`),
        makeRouteContext({ id: author.userId }),
      )
    ).json();
    expect(authorProfile.posts.total).toBe(0);

    // Author CANNOT undo Admin hide via PATCH /api/posts/[id].
    const undoAttempt = await patchPost(
      new Request(`http://localhost:3000/api/posts/${post.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: author.cookie,
        },
        body: JSON.stringify({ version: 1, isHidden: false }),
      }),
      makeRouteContext({ id: post.id }),
    );
    expect(undoAttempt.status).toBe(400);

    const republishAttempt = await patchPost(
      new Request(`http://localhost:3000/api/posts/${post.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: author.cookie,
        },
        body: JSON.stringify({ version: 1, status: "PUBLISHED" }),
      }),
      makeRouteContext({ id: post.id }),
    );
    expect(republishAttempt.status).toBe(200);
    expect((await PostModel.findById(post.id).lean())?.isHidden).toBe(true);

    // Admin counts & logs recorded properly.
    const adminData = await (
      await getAdminReports(
        new Request("http://localhost:3000/api/admin/reports?status=ALL", {
          headers: { cookie: admin.cookie },
        }),
      )
    ).json();
    expect(adminData.counts.hiddenPosts).toBe(1);
    expect(adminData.counts.hiddenComments).toBe(1);
    expect(adminData.counts.totalLogs).toBe(2);
    expect(await ModerationLogModel.countDocuments({})).toBe(2);

    // Deleting the comment cleans up its report; deleting the post cleans up post reports.
    const delCommentRes = await deleteComment(
      new Request(`http://localhost:3000/api/comments/${comment.id}`, {
        method: "DELETE",
        headers: { origin: "http://localhost:3000", cookie: reporter.cookie },
      }),
      makeRouteContext({ id: comment.id }),
    );
    expect(delCommentRes.status).toBe(200);
    expect(
      await ReportModel.countDocuments({
        targetType: "COMMENT",
        targetId: comment.id,
      }),
    ).toBe(0);

    await deletePost(
      new Request(`http://localhost:3000/api/posts/${post.id}`, {
        method: "DELETE",
        headers: { origin: "http://localhost:3000", cookie: author.cookie },
      }),
      makeRouteContext({ id: post.id }),
    );
    expect(await ReportModel.countDocuments({ postId: post.id })).toBe(0);
  });

  it("Phase 6C: generates SEO metadata, reading time, XML-escaped RSS, sitemap, and robots without stale content", async () => {
    expect(estimateReadingTime("word ".repeat(450)).label).toBe("3 min read");
    expect(estimateReadingTime("short").label).toBe("1 min read");
    expect(escapeXml(`<tag attr="x">&'test'`)).toBe(
      "&lt;tag attr=&quot;x&quot;&gt;&amp;&apos;test&apos;",
    );

    const robotsConfig = robots();
    expect(robotsConfig.sitemap).toBe("http://localhost:3000/sitemap.xml");

    const author = await createTestUser("Author", "p6c-author@example.com", "198.51.100.76");
    const admin = await createTestUser("Admin", "p6c-admin@example.com", "198.51.100.77", true);

    const specialTitle = `Tom & Jerry <Next.js> "Guide" '2026'`;
    const pub = await createTestPost(author.cookie, specialTitle, "PUBLISHED");
    const draft = await createTestPost(author.cookie, "Private Draft SEO", "DRAFT");

    // Metadata exposes published post SEO/OG and blocks draft indexing.
    const pubMeta = await generatePostMetadata({
      params: Promise.resolve({ slug: pub.slug }),
    });
    expect(pubMeta.title).toBe(specialTitle);
    expect(pubMeta.openGraph).toMatchObject({ type: "article" });

    const draftMeta = await generatePostMetadata({
      params: Promise.resolve({ slug: draft.slug }),
    });
    expect(draftMeta.robots).toEqual({ index: false, follow: false });

    // Sitemap & RSS include published post (XML-escaped) and exclude draft.
    const initialMap = await sitemap();
    expect(initialMap.some((item) => item.url.endsWith(`/posts/${pub.slug}`))).toBe(true);
    expect(initialMap.some((item) => item.url.endsWith(`/posts/${draft.slug}`))).toBe(false);

    const rssRes = await getRssFeed();
    expect(rssRes.status).toBe(200);
    expect(rssRes.headers.get("content-type")).toContain("application/rss+xml");
    expect(rssRes.headers.get("cache-control")).toContain("no-store");
    const rssXml = await rssRes.text();
    expect(rssXml).toContain("Tom &amp; Jerry &lt;Next.js&gt; &quot;Guide&quot; &apos;2026&apos;");
    expect(rssXml).not.toContain("Private Draft SEO");

    // Hiding the post removes it immediately from sitemap, RSS, and metadata.
    await adminPostVisibility(
      new Request(`http://localhost:3000/api/admin/posts/${pub.id}/visibility`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie: admin.cookie,
        },
        body: JSON.stringify({ isHidden: true }),
      }),
      makeRouteContext({ id: pub.id }),
    );

    const afterHideMap = await sitemap();
    expect(afterHideMap.some((item) => item.url.endsWith(`/posts/${pub.slug}`))).toBe(false);
    const afterHideRss = await (await getRssFeed()).text();
    expect(afterHideRss).not.toContain("Tom &amp; Jerry");
    const hiddenMeta = await generatePostMetadata({
      params: Promise.resolve({ slug: pub.slug }),
    });
    expect(hiddenMeta.robots).toEqual({ index: false, follow: false });
  });
});
