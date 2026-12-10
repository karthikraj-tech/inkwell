const CONTROL_OR_SPACE_REGEX = /[\u0000-\u0020\u007f]/;

/**
 * Checks whether a URL is safe for cover images or Markdown images.
 * Only strict HTTPS URLs with a valid hostname are allowed.
 */
export function isSafeImageUrl(rawUrl: string): boolean {
  const cleaned = rawUrl.trim();
  if (!cleaned || CONTROL_OR_SPACE_REGEX.test(cleaned)) {
    return false;
  }
  try {
    const parsed = new URL(cleaned);
    return parsed.protocol === "https:" && parsed.hostname.length > 0;
  } catch {
    return false;
  }
}

/**
 * Checks whether a URL is safe for Markdown links.
 * Allows http:, https:, mailto:, and safe relative paths starting with "/" or "#".
 * Blocks javascript:, data:, vbscript:, and protocol-relative "//" URLs.
 */
export function isSafeLinkUrl(rawUrl: string): boolean {
  const cleaned = rawUrl.trim();
  if (!cleaned || CONTROL_OR_SPACE_REGEX.test(cleaned)) {
    return false;
  }
  if (cleaned.startsWith("#") || (cleaned.startsWith("/") && !cleaned.startsWith("//"))) {
    return true;
  }
  try {
    const parsed = new URL(cleaned);
    return (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:"
    );
  } catch {
    return false;
  }
}

/**
 * Builds a plain-text excerpt from Markdown content when the author omits an excerpt.
 */
export function deriveExcerptFromMarkdown(markdown: string, maxLength = 200): string {
  const plainText = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (plainText.length <= maxLength) {
    return plainText;
  }
  return `${plainText.slice(0, maxLength - 1).trimEnd()}…`;
}
