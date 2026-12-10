import { ObjectId } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as getAdminCheck } from "@/app/api/admin/check/route";
import {
  GET as getAuthHandler,
  POST as postAuthHandler,
} from "@/app/api/auth/[...all]/route";
import { GET as getMe } from "@/app/api/me/route";
import { getMongoDb } from "@/lib/db";
import {
  type AuthenticatedUser,
  requireOwner,
  requireOwnerOrAdmin,
} from "@/lib/security";
import { promoteUserToAdminByEmail } from "../../scripts/make-admin";
import {
  clearTestDatabase,
  setupTestDatabase,
  teardownTestDatabase,
} from "../helpers/test-db";

function extractCookieHeader(response: Response): string {
  const setCookieHeader = response.headers.get("set-cookie");
  if (!setCookieHeader) {
    return "";
  }
  // Extract cookie name=value pairs from Set-Cookie headers.
  return setCookieHeader
    .split(/,(?=\s*[^;=,\s]+=[^;]+)/)
    .map((part) => part.split(";")[0]?.trim() ?? "")
    .filter(Boolean)
    .join("; ");
}

async function signUpRequest(
  payload: Record<string, unknown>,
  options: { ip?: string; origin?: string | null } = {},
): Promise<Response> {
  const headers = new Headers({
    "content-type": "application/json",
    "x-forwarded-for": options.ip ?? "198.51.100.1",
  });
  if (options.origin !== null) {
    headers.set("origin", options.origin ?? "http://localhost:3000");
  }

  return postAuthHandler(
    new Request("http://localhost:3000/api/auth/sign-up/email", {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    }),
  );
}

async function signInRequest(
  payload: Record<string, unknown>,
  options: { ip?: string; origin?: string | null } = {},
): Promise<Response> {
  const headers = new Headers({
    "content-type": "application/json",
    "x-forwarded-for": options.ip ?? "198.51.100.2",
  });
  if (options.origin !== null) {
    headers.set("origin", options.origin ?? "http://localhost:3000");
  }

  return postAuthHandler(
    new Request("http://localhost:3000/api/auth/sign-in/email", {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    }),
  );
}

describe("Phase 2: authentication, roles, origin check, and rate limiting", () => {
  beforeAll(async () => {
    await setupTestDatabase();
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  it("signs up a user with minimum password length 8 and assigns role USER", async () => {
    const shortRes = await signUpRequest(
      {
        name: "Short Pass",
        email: "short@example.com",
        password: "1234567",
      },
      { ip: "198.51.100.10" },
    );
    expect(shortRes.status).toBe(400);

    const okRes = await signUpRequest(
      {
        name: "Alice Writer",
        email: "alice@example.com",
        password: "strongpassword123",
      },
      { ip: "198.51.100.11" },
    );
    expect(okRes.status).toBe(200);

    const cookie = extractCookieHeader(okRes);
    expect(cookie).toContain("better-auth");

    const meRes = await getMe(
      new Request("http://localhost:3000/api/me", {
        headers: { cookie },
      }),
    );
    expect(meRes.status).toBe(200);
    const meJson = await meRes.json();
    expect(meJson.user).toMatchObject({
      name: "Alice Writer",
      email: "alice@example.com",
      role: "USER",
    });
  });

  it("rejects duplicate email registration", async () => {
    const first = await signUpRequest(
      {
        name: "Bob One",
        email: "bob@example.com",
        password: "strongpassword123",
      },
      { ip: "198.51.100.12" },
    );
    expect(first.status).toBe(200);

    const duplicate = await signUpRequest(
      {
        name: "Bob Two",
        email: "bob@example.com",
        password: "strongpassword123",
      },
      { ip: "198.51.100.13" },
    );
    expect(duplicate.status).toBe(422);
  });

  it("rejects wrong password on sign-in", async () => {
    await signUpRequest(
      {
        name: "Charlie",
        email: "charlie@example.com",
        password: "correctpassword123",
      },
      { ip: "198.51.100.14" },
    );

    const badLogin = await signInRequest(
      {
        email: "charlie@example.com",
        password: "wrongpassword123",
      },
      { ip: "198.51.100.15" },
    );
    expect(badLogin.status).toBe(401);
  });

  it("ignores/blocks role injection at sign-up and profile update", async () => {
    const signUpRes = await signUpRequest(
      {
        name: "Mallory",
        email: "mallory@example.com",
        password: "strongpassword123",
        role: "ADMIN",
      },
      { ip: "198.51.100.16" },
    );
    expect(signUpRes.status).toBe(200);

    const cookie = extractCookieHeader(signUpRes);
    const db = await getMongoDb();
    const userDoc = await db
      .collection("user")
      .findOne({ email: "mallory@example.com" });
    expect(userDoc?.role).toBe("USER");

    // Attempt role escalation through Better Auth's update-user endpoint.
    const updateRes = await postAuthHandler(
      new Request("http://localhost:3000/api/auth/update-user", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
          cookie,
        },
        body: JSON.stringify({
          name: "Mallory Updated",
          role: "ADMIN",
        }),
      }),
    );
    expect([200, 400]).toContain(updateRes.status);

    const updatedDoc = await db
      .collection("user")
      .findOne({ email: "mallory@example.com" });
    expect(updatedDoc?.role).toBe("USER");
  });

  it("returns 401 for anonymous callers on protected and admin routes", async () => {
    const meRes = await getMe(new Request("http://localhost:3000/api/me"));
    expect(meRes.status).toBe(401);

    const adminRes = await getAdminCheck(
      new Request("http://localhost:3000/api/admin/check"),
    );
    expect(adminRes.status).toBe(401);
  });

  it("returns 403 for USER on admin route and 200 after CLI make-admin reads fresh role from DB", async () => {
    const signUpRes = await signUpRequest(
      {
        name: "Dana",
        email: "dana@example.com",
        password: "strongpassword123",
      },
      { ip: "198.51.100.17" },
    );
    expect(signUpRes.status).toBe(200);
    const cookie = extractCookieHeader(signUpRes);

    const forbiddenAdminRes = await getAdminCheck(
      new Request("http://localhost:3000/api/admin/check", {
        headers: { cookie },
      }),
    );
    expect(forbiddenAdminRes.status).toBe(403);

    // Promote via CLI helper and verify existing session immediately sees ADMIN from MongoDB.
    const db = await getMongoDb();
    const promoted = await promoteUserToAdminByEmail(db, "dana@example.com");
    expect(promoted.role).toBe("ADMIN");

    const allowedAdminRes = await getAdminCheck(
      new Request("http://localhost:3000/api/admin/check", {
        headers: { cookie },
      }),
    );
    expect(allowedAdminRes.status).toBe(200);
    expect(await allowedAdminRes.json()).toMatchObject({
      ok: true,
      role: "ADMIN",
    });

    await expect(
      promoteUserToAdminByEmail(db, "missing@example.com"),
    ).rejects.toThrow(/No user account found/);
  });

  it("rejects missing or untrusted Origin on state-changing auth requests", async () => {
    const missingOrigin = await signUpRequest(
      {
        name: "No Origin",
        email: "noorigin@example.com",
        password: "strongpassword123",
      },
      { ip: "198.51.100.18", origin: null },
    );
    expect(missingOrigin.status).toBe(403);

    const untrustedOrigin = await signInRequest(
      {
        email: "noorigin@example.com",
        password: "strongpassword123",
      },
      { ip: "198.51.100.19", origin: "https://evil.example.com" },
    );
    expect(untrustedOrigin.status).toBe(403);

    const sessionCheck = await getAuthHandler(
      new Request("http://localhost:3000/api/auth/get-session"),
    );
    expect(sessionCheck.status).toBe(200);
  });

  it("enforces strict rate limiting on sign-in requests", async () => {
    const attackerIp = "198.51.100.99";

    for (let i = 0; i < 5; i++) {
      const attempt = await signInRequest(
        {
          email: "nobody@example.com",
          password: "wrongpassword123",
        },
        { ip: attackerIp },
      );
      expect(attempt.status).toBe(401);
    }

    const blocked = await signInRequest(
      {
        email: "nobody@example.com",
        password: "wrongpassword123",
      },
      { ip: attackerIp },
    );
    expect(blocked.status).toBe(429);
  });

  it("enforces resource ownership helpers for USER vs owner vs ADMIN", () => {
    const ownerId = new ObjectId();
    const regularUser: AuthenticatedUser = {
      id: new ObjectId().toString(),
      name: "Other User",
      email: "other@example.com",
      role: "USER",
    };
    const ownerUser: AuthenticatedUser = {
      id: ownerId.toString(),
      name: "Owner",
      email: "owner@example.com",
      role: "USER",
    };
    const adminUser: AuthenticatedUser = {
      id: new ObjectId().toString(),
      name: "Admin",
      email: "admin@example.com",
      role: "ADMIN",
    };

    expect(requireOwner(ownerId, regularUser)?.status).toBe(403);
    expect(requireOwner(ownerId, adminUser)?.status).toBe(403);
    expect(requireOwner(ownerId, ownerUser)).toBeNull();

    expect(requireOwnerOrAdmin(ownerId, regularUser)?.status).toBe(403);
    expect(requireOwnerOrAdmin(ownerId, ownerUser)).toBeNull();
    expect(requireOwnerOrAdmin(ownerId, adminUser)).toBeNull();
  });
});
