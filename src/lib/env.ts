import { z } from "zod";

const nonEmptyString = z.string().trim().min(1);
const urlSchema = z.string().trim().url();

/**
 * Returns the MongoDB connection URI from environment variables.
 * Evaluated lazily so Next.js static builds do not require runtime secrets.
 */
export function getMongoUri(): string {
  const parsed = nonEmptyString.safeParse(process.env.MONGODB_URI);
  if (!parsed.success) {
    throw new Error("MONGODB_URI environment variable is required.");
  }
  return parsed.data;
}

/**
 * Validates and returns TEST_MONGODB_URI when provided.
 * Rejects any URI whose database name does not end with "_test".
 */
export function getSafeTestMongoUri(): string | null {
  const raw = process.env.TEST_MONGODB_URI?.trim();
  if (!raw) {
    return null;
  }

  let dbName = "";
  try {
    const parsedUrl = new URL(raw);
    dbName = parsedUrl.pathname.replace(/^\/+/, "").split("/")[0] ?? "";
  } catch {
    throw new Error("TEST_MONGODB_URI is not a valid MongoDB connection URI.");
  }

  if (!dbName || !dbName.endsWith("_test")) {
    throw new Error(
      `Refusing to use TEST_MONGODB_URI: database name "${dbName || "(none)"}" must end in "_test".`,
    );
  }

  return raw;
}

/**
 * Returns the Better Auth signing secret (must be at least 32 characters).
 */
export function getAuthSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET?.trim() ?? "";
  if (secret.length < 32) {
    throw new Error(
      "BETTER_AUTH_SECRET environment variable must be at least 32 characters.",
    );
  }
  return secret;
}

/**
 * Returns the canonical base URL for Better Auth.
 */
export function getAuthUrl(): string {
  const raw = process.env.BETTER_AUTH_URL?.trim();
  if (!raw) {
    if (process.env.VERCEL_URL) {
      return `https://${process.env.VERCEL_URL}`;
    }
    if (process.env.NODE_ENV !== "production") {
      return "http://localhost:3000";
    }
    throw new Error("BETTER_AUTH_URL environment variable is required.");
  }

  const parsed = urlSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error("BETTER_AUTH_URL must be a valid URL.");
  }
  return parsed.data.replace(/\/+$/, "");
}

/**
 * Returns the deduplicated list of trusted origins for Better Auth and Origin checks.
 */
export function getAllowedOrigins(): string[] {
  const origins = new Set<string>();
  origins.add(new URL(getAuthUrl()).origin);

  if (process.env.VERCEL_URL) {
    origins.add(`https://${process.env.VERCEL_URL}`);
  }

  const rawList = process.env.ALLOWED_ORIGINS?.trim();
  if (rawList) {
    for (const item of rawList.split(",")) {
      const trimmed = item.trim();
      if (!trimmed) continue;
      origins.add(new URL(trimmed).origin);
    }
  }

  return Array.from(origins);
}
