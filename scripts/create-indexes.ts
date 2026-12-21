import { disconnectFromDatabase, getMongoDb } from "@/lib/db";
import { ensureAllIndexes } from "@/lib/indexes";
import { confirmDatabaseAction, loadEnvKeepingTerminalMongoUri } from "./cli-env";

loadEnvKeepingTerminalMongoUri();

async function main(): Promise<void> {
  try {
    const db = await getMongoDb();
    const confirmed = await confirmDatabaseAction(
      db.databaseName,
      "Create/verify all Inkwell and Better Auth indexes (safe and idempotent; never drops data or indexes).",
    );
    if (!confirmed) {
      console.log("Cancelled. No indexes were changed.");
      return;
    }

    await ensureAllIndexes(db);
    console.log(
      `All MongoDB indexes verified/created successfully in "${db.databaseName}".`,
    );
  } finally {
    await disconnectFromDatabase();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  console.error(`Failed to create MongoDB indexes: ${message}`);
  process.exit(1);
});
