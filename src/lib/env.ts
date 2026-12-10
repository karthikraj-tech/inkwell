import { z } from "zod";

const nonEmptyString = z.string().trim().min(1);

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
