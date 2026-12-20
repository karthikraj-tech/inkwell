import type { MetadataRoute } from "next";
import { getAuthUrl } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getAuthUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/dashboard",
          "/admin",
          "/bookmarks",
          "/posts/new",
          "/posts/*/edit",
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
