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
 * Validates that a string is a concrete http/https origin without wildcards.
 */
function parseExactHttpOrigin(raw: string, varName: string): string {
  if (raw.includes("*")) {
    throw new Error(
      `Wildcard origins are not allowed in ${varName}. Specify exact origins instead.`,
    );
  }

  const parsed = urlSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`${varName} must contain valid http(s) URLs.`);
  }

  const url = new URL(parsed.data);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error(`${varName} must use http or https.`);
  }

  return url.origin;
}

/**
 * Returns the canonical base URL for Better Auth, canonical links, sitemap, and RSS.
 * In production, BETTER_AUTH_URL must be explicitly set — never guessed from VERCEL_URL.
 */
export function getAuthUrl(): string {
  const raw = process.env.BETTER_AUTH_URL?.trim();
  if (!raw) {
    if (process.env.NODE_ENV !== "production") {
      return "http://localhost:3000";
    }
    throw new Error(
      "BETTER_AUTH_URL environment variable is required in production.",
    );
  }

  if (raw.includes("*")) {
    throw new Error("BETTER_AUTH_URL must not contain wildcards.");
  }

  const parsed = urlSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error("BETTER_AUTH_URL must be a valid URL.");
  }

  const url = new URL(parsed.data);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("BETTER_AUTH_URL must use http or https.");
  }

  return parsed.data.replace(/\/+$/, "");
}

/**
 * Returns the deduplicated list of exact trusted origins for Better Auth and Origin checks.
 * Trusts ONLY BETTER_AUTH_URL plus any explicit exact origins listed in ALLOWED_ORIGINS.
 * Does NOT auto-trust VERCEL_URL or wildcard *.vercel.app domains.
 */
export function getAllowedOrigins(): string[] {
  const origins = new Set<string>();
  origins.add(new URL(getAuthUrl()).origin);

  const rawList = process.env.ALLOWED_ORIGINS?.trim();
  if (rawList) {
    for (const item of rawList.split(",")) {
      const trimmed = item.trim();
      if (!trimmed) continue;
      origins.add(parseExactHttpOrigin(trimmed, "ALLOWED_ORIGINS"));
    }
  }

  return Array.from(origins);
}

/**
 * Validates required production environment variables and throws a single clear
 * error naming every missing/invalid variable (never printing secret values).
 */
export function assertProductionEnv(): void {
  const missing: string[] = [];

  if (!nonEmptyString.safeParse(process.env.MONGODB_URI).success) {
    missing.push("MONGODB_URI");
  }
  if ((process.env.BETTER_AUTH_SECRET?.trim() ?? "").length < 32) {
    missing.push("BETTER_AUTH_SECRET (must be at least 32 characters)");
  }
  if (!nonEmptyString.safeParse(process.env.BETTER_AUTH_URL).success) {
    missing.push("BETTER_AUTH_URL");
  } else {
    try {
      getAuthUrl();
    } catch {
      missing.push("BETTER_AUTH_URL (must be a valid http(s) URL without wildcards)");
    }
  }

  if (missing.length > 0) {
    throw new Error(
      `Missing or invalid required environment variables: ${missing.join(", ")}.`,
    );
  }
}
