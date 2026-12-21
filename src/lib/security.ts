import { ObjectId } from "mongodb";
import { headers as nextHeaders } from "next/headers";
import type { NextResponse } from "next/server";
import { type ApiErrorBody, jsonError } from "@/lib/api-response";
import { getAuth } from "@/lib/auth";
import { getMongoDb } from "@/lib/db";
import { getAllowedOrigins } from "@/lib/env";
import { DEFAULT_USER_ROLE, type UserRole } from "@/lib/roles";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export type AuthGuardResult =
  | { ok: true; user: AuthenticatedUser }
  | { ok: false; response: NextResponse<ApiErrorBody> };

const STATE_CHANGING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Rejects state-changing requests with a missing or untrusted Origin header.
 * Returns null when the origin is valid or the method is read-only.
 */
export function assertTrustedOrigin(
  request: Request,
): NextResponse<ApiErrorBody> | null {
  if (!STATE_CHANGING_METHODS.has(request.method.toUpperCase())) {
    return null;
  }

  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    return jsonError(403, "FORBIDDEN", "Origin header is required.");
  }

  let normalizedOrigin: string;
  try {
    normalizedOrigin = new URL(originHeader).origin;
  } catch {
    return jsonError(403, "FORBIDDEN", "Invalid Origin header.");
  }

  const allowedOrigins = getAllowedOrigins();
  if (!allowedOrigins.includes(normalizedOrigin)) {
    return jsonError(403, "FORBIDDEN", "Untrusted request Origin.");
  }

  return null;
}

const OBJECT_ID_HEX_REGEX = /^[0-9a-fA-F]{24}$/;

/**
 * Parses a MongoDB ObjectId string safely (strict 24-hex format), returning null if invalid.
 */
export function parseObjectId(value: string): ObjectId | null {
  const trimmed = value.trim();
  if (!OBJECT_ID_HEX_REGEX.test(trimmed)) {
    return null;
  }
  return new ObjectId(trimmed);
}

/**
 * Reads the current session via Better Auth and fetches the user's current role
 * directly from MongoDB so stale session cookies cannot override role changes.
 */
export async function getCurrentUser(
  requestHeaders?: Headers,
): Promise<AuthenticatedUser | null> {
  const auth = await getAuth();
  const resolvedHeaders = requestHeaders ?? (await nextHeaders());
  const sessionResult = await auth.api.getSession({
    headers: resolvedHeaders,
  });

  if (!sessionResult?.user?.id) {
    return null;
  }

  const db = await getMongoDb();
  const userIdFilter = ObjectId.isValid(sessionResult.user.id)
    ? new ObjectId(sessionResult.user.id)
    : sessionResult.user.id;

  const dbUser = await db.collection("user").findOne(
    { _id: userIdFilter as ObjectId },
    { projection: { name: 1, email: 1, role: 1 } },
  );

  if (!dbUser) {
    return null;
  }

  const role: UserRole = dbUser.role === "ADMIN" ? "ADMIN" : DEFAULT_USER_ROLE;

  return {
    id: dbUser._id.toString(),
    name: typeof dbUser.name === "string" ? dbUser.name : sessionResult.user.name,
    email:
      typeof dbUser.email === "string" ? dbUser.email : sessionResult.user.email,
    role,
  };
}

/**
 * Ensures the caller is signed in. Returns 401 when unauthenticated.
 */
export async function requireUser(request?: Request): Promise<AuthGuardResult> {
  const user = await getCurrentUser(request?.headers);
  if (!user) {
    return {
      ok: false,
      response: jsonError(401, "UNAUTHORIZED", "Authentication required."),
    };
  }
  return { ok: true, user };
}

/**
 * Ensures the caller is signed in AND currently has the ADMIN role in MongoDB.
 */
export async function requireAdmin(
  request?: Request,
): Promise<AuthGuardResult> {
  const authResult = await requireUser(request);
  if (!authResult.ok) {
    return authResult;
  }
  if (authResult.user.role !== "ADMIN") {
    return {
      ok: false,
      response: jsonError(403, "FORBIDDEN", "Admin access required."),
    };
  }
  return authResult;
}

/**
 * Checks whether the authenticated user owns a resource by ID.
 */
export function isOwner(
  resourceAuthorId: string | ObjectId,
  userId: string,
): boolean {
  return resourceAuthorId.toString() === userId;
}

/**
 * Returns a 403 error response if the user is not the resource owner.
 */
export function requireOwner(
  resourceAuthorId: string | ObjectId,
  user: AuthenticatedUser,
): NextResponse<ApiErrorBody> | null {
  if (!isOwner(resourceAuthorId, user.id)) {
    return jsonError(403, "FORBIDDEN", "You do not own this resource.");
  }
  return null;
}

/**
 * Returns a 403 error response if the user is neither the resource owner nor an ADMIN.
 */
export function requireOwnerOrAdmin(
  resourceAuthorId: string | ObjectId,
  user: AuthenticatedUser,
): NextResponse<ApiErrorBody> | null {
  if (user.role === "ADMIN" || isOwner(resourceAuthorId, user.id)) {
    return null;
  }
  return jsonError(
    403,
    "FORBIDDEN",
    "You do not have permission to access this resource.",
  );
}
