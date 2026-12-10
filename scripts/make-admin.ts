import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import type { Db } from "mongodb";
import { z } from "zod";
import { disconnectFromDatabase, getMongoDb } from "@/lib/db";

const emailSchema = z.string().trim().email().toLowerCase();

export interface PromotedUserSummary {
  id: string;
  email: string;
  name: string;
  role: "ADMIN";
}

/**
 * Promotes an existing user account to ADMIN by email.
 * CLI-only helper — never expose this through any web route.
 */
export async function promoteUserToAdminByEmail(
  db: Db,
  rawEmail: string,
): Promise<PromotedUserSummary> {
  const parsed = emailSchema.safeParse(rawEmail);
  if (!parsed.success) {
    throw new Error("Please provide a valid user email address.");
  }

  const email = parsed.data;
  const updatedUser = await db.collection("user").findOneAndUpdate(
    { email },
    {
      $set: {
        role: "ADMIN",
        updatedAt: new Date(),
      },
    },
    {
      returnDocument: "after",
      projection: { email: 1, name: 1, role: 1 },
    },
  );

  if (!updatedUser) {
    throw new Error(`No user account found with email "${email}".`);
  }

  return {
    id: updatedUser._id.toString(),
    email: String(updatedUser.email),
    name: String(updatedUser.name ?? ""),
    role: "ADMIN",
  };
}

async function main(): Promise<void> {
  dotenv.config({ path: ".env.local" });
  dotenv.config({ path: ".env" });

  const emailArg = process.argv[2];
  if (!emailArg) {
    console.error("Usage: npm run make-admin -- user@example.com");
    process.exit(1);
  }

  try {
    const db = await getMongoDb();
    const promoted = await promoteUserToAdminByEmail(db, emailArg);
    console.log(`Promoted ${promoted.email} (${promoted.id}) to role ${promoted.role}.`);
  } finally {
    await disconnectFromDatabase();
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectExecution) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error(`make-admin failed: ${message}`);
    process.exit(1);
  });
}
