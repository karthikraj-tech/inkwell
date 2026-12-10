import dotenv from "dotenv";
import { disconnectFromDatabase, getMongoDb } from "@/lib/db";
import { ensureAllIndexes } from "@/lib/indexes";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

async function main(): Promise<void> {
  try {
    const db = await getMongoDb();
    await ensureAllIndexes(db);
    console.log("All MongoDB indexes verified/created successfully.");
  } finally {
    await disconnectFromDatabase();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  console.error(`Failed to create MongoDB indexes: ${message}`);
  process.exit(1);
});
