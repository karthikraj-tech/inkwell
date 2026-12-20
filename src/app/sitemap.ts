import type { MetadataRoute } from "next";
import { getAuthUrl } from "@/lib/env";
import { queryVisiblePostsForFeeds } from "@/lib/posts";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Dynamic XML sitemap containing only visible published posts.
 * Never caches stale results so publish, delete, and hide take effect immediately.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getAuthUrl();
  const posts = await queryVisiblePostsForFeeds(500);

  return [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1,
    },
    ...posts.map((post) => ({
      url: `${baseUrl}/posts/${post.slug}`,
      lastModified: new Date(post.updatedAt),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
