import { getAuthUrl } from "@/lib/env";
import { queryVisiblePostsForFeeds } from "@/lib/posts";
import { escapeXml } from "@/lib/xml";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * GET /feed.xml
 * Dynamic RSS 2.0 feed including ONLY visible published posts with proper XML escaping.
 */
export async function GET(): Promise<Response> {
  const baseUrl = getAuthUrl();
  const posts = await queryVisiblePostsForFeeds(50);

  const itemsXml = posts
    .map((post) => {
      const link = `${baseUrl}/posts/${encodeURIComponent(post.slug)}`;
      const pubDate = new Date(post.publishedAt ?? post.createdAt).toUTCString();
      const categoriesXml = post.tags
        .map((tag) => `      <category>${escapeXml(tag)}</category>`)
        .join("\n");

      return [
        "    <item>",
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <description>${escapeXml(post.excerpt)}</description>`,
        `      <author>${escapeXml(post.author.name)}</author>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        categoriesXml,
        "    </item>",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    "  <channel>",
    "    <title>Inkwell</title>",
    `    <link>${escapeXml(baseUrl)}</link>`,
    "    <description>Thoughtful writing and focused discussion on Inkwell.</description>",
    "    <language>en</language>",
    itemsXml,
    "  </channel>",
    "</rss>",
  ]
    .filter(Boolean)
    .join("\n");

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
    },
  });
}
