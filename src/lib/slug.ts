import crypto from "node:crypto";

/**
 * Converts a post title into a lowercase URL-friendly slug.
 * Falls back to "post" if the title contains only punctuation or non-ASCII characters.
 */
export function slugifyTitle(title: string): string {
  const normalized = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");

  return normalized || "post";
}

/**
 * Generates a unique candidate slug by appending a short random suffix when attempt > 0.
 */
export function buildUniqueSlug(baseSlug: string, attempt: number): string {
  if (attempt === 0) {
    return baseSlug;
  }
  const suffix = crypto.randomBytes(3).toString("hex");
  const trimmedBase = baseSlug.slice(0, 72).replace(/-+$/g, "") || "post";
  return `${trimmedBase}-${suffix}`;
}
