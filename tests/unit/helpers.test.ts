import { afterEach, describe, expect, it } from "vitest";
import { getSafeTestMongoUri } from "@/lib/env";
import {
  deriveExcerptFromMarkdown,
  isSafeImageUrl,
  isSafeLinkUrl,
} from "@/lib/markdown";
import { DEFAULT_USER_ROLE, USER_ROLES } from "@/lib/roles";
import { buildUniqueSlug, slugifyTitle } from "@/lib/slug";
import {
  createCommentSchema,
  updateCommentSchema,
  updateCommentVisibilitySchema,
} from "@/schemas/comment.schema";
import {
  createPostSchema,
  listPostsQuerySchema,
  updatePostSchema,
} from "@/schemas/post.schema";

describe("roles", () => {
  it("defines USER and ADMIN with USER as default", () => {
    expect(USER_ROLES).toEqual(["USER", "ADMIN"]);
    expect(DEFAULT_USER_ROLE).toBe("USER");
  });
});

describe("slug helpers", () => {
  it("converts titles to clean lowercase slugs", () => {
    expect(slugifyTitle("Hello, Next.js 16 & MongoDB!")).toBe(
      "hello-next-js-16-mongodb",
    );
    expect(slugifyTitle("   ---   ")).toBe("post");
  });

  it("keeps base slug on attempt 0 and adds hex suffix on retries", () => {
    expect(buildUniqueSlug("my-post", 0)).toBe("my-post");
    expect(buildUniqueSlug("my-post", 1)).toMatch(/^my-post-[0-9a-f]{6}$/);
  });
});

describe("markdown URL and excerpt helpers", () => {
  it("allows only valid https image URLs", () => {
    expect(isSafeImageUrl("https://images.example.com/cover.png")).toBe(true);
    expect(isSafeImageUrl("http://images.example.com/cover.png")).toBe(false);
    expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeImageUrl("data:image/png;base64,AAA")).toBe(false);
  });

  it("allows safe link URLs and blocks dangerous protocols", () => {
    expect(isSafeLinkUrl("https://example.com/docs")).toBe(true);
    expect(isSafeLinkUrl("http://example.com/docs")).toBe(true);
    expect(isSafeLinkUrl("mailto:hello@example.com")).toBe(true);
    expect(isSafeLinkUrl("/posts/hello")).toBe(true);
    expect(isSafeLinkUrl("#section-1")).toBe(true);
    expect(isSafeLinkUrl("//evil.example.com")).toBe(false);
    expect(isSafeLinkUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeLinkUrl("data:text/html,<script>alert(1)</script>")).toBe(
      false,
    );
  });

  it("derives plain-text excerpts from Markdown", () => {
    const md = "# Heading\n\nRead [the guide](https://example.com) with **bold** text.";
    expect(deriveExcerptFromMarkdown(md)).toBe(
      "Heading Read the guide with bold text.",
    );
  });
});

describe("test database guard", () => {
  const originalTestUri = process.env.TEST_MONGODB_URI;

  afterEach(() => {
    if (originalTestUri === undefined) {
      delete process.env.TEST_MONGODB_URI;
    } else {
      process.env.TEST_MONGODB_URI = originalTestUri;
    }
  });

  it("accepts URIs whose database name ends with _test", () => {
    process.env.TEST_MONGODB_URI = "mongodb://127.0.0.1:27017/inkwell_test";
    expect(getSafeTestMongoUri()).toBe(
      "mongodb://127.0.0.1:27017/inkwell_test",
    );
  });

  it("rejects URIs targeting non-test databases", () => {
    process.env.TEST_MONGODB_URI = "mongodb://127.0.0.1:27017/inkwell_prod";
    expect(() => getSafeTestMongoUri()).toThrow(/must end in "_test"/);

    process.env.TEST_MONGODB_URI = "mongodb://127.0.0.1:27017/";
    expect(() => getSafeTestMongoUri()).toThrow(/must end in "_test"/);
  });
});

describe("strict Zod schemas", () => {
  it("validates createPostSchema and rejects unknown or unsafe fields", () => {
    const valid = createPostSchema.safeParse({
      title: "First Post",
      content: "Hello **Inkwell**",
      tags: ["NextJS", "nextjs", "mongodb"],
      coverImageUrl: "https://cdn.example.com/pic.jpg",
      status: "PUBLISHED",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.tags).toEqual(["nextjs", "mongodb"]);
    }

    const extraField = createPostSchema.safeParse({
      title: "First Post",
      content: "Body",
      authorId: "507f1f77bcf86cd799439011",
    });
    expect(extraField.success).toBe(false);

    const tooManyTags = createPostSchema.safeParse({
      title: "First Post",
      content: "Body",
      tags: ["a", "b", "c", "d", "e", "f"],
    });
    expect(tooManyTags.success).toBe(false);
  });

  it("requires valid version on updatePostSchema and parses feed queries", () => {
    expect(
      updatePostSchema.safeParse({ title: "Updated Title" }).success,
    ).toBe(false);
    expect(
      updatePostSchema.safeParse({ version: 1, title: "Updated Title" })
        .success,
    ).toBe(true);

    const query = listPostsQuerySchema.parse({ sort: "oldest", page: "2" });
    expect(query).toEqual({ sort: "oldest", page: 2, limit: 10 });
  });

  it("validates comment schemas and ObjectId format", () => {
    expect(
      createCommentSchema.safeParse({
        content: "Nice post!",
        parentId: "not-an-id",
      }).success,
    ).toBe(false);

    expect(
      createCommentSchema.safeParse({
        content: "Nice post!",
        parentId: "507f1f77bcf86cd799439011",
      }).success,
    ).toBe(true);

    expect(updateCommentSchema.safeParse({ content: "Edited" }).success).toBe(
      true,
    );
    expect(
      updateCommentVisibilitySchema.safeParse({ isHidden: true }).success,
    ).toBe(true);
  });
});
