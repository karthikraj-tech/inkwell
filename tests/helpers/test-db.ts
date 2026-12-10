import { MongoMemoryReplSet } from "mongodb-memory-server";
import {
  connectToDatabase,
  disconnectFromDatabase,
  getMongoDb,
} from "@/lib/db";
import { getSafeTestMongoUri } from "@/lib/env";
import { ensureAllIndexes } from "@/lib/indexes";

let replSet: MongoMemoryReplSet | null = null;

function assertTestDatabaseName(dbName: string): void {
  if (!dbName.endsWith("_test")) {
    throw new Error(
      `Refusing to run tests against database "${dbName}". Test database names must end in "_test".`,
    );
  }
}

/**
 * Starts an in-memory MongoDB replica set (or connects to TEST_MONGODB_URI
 * when explicitly provided with a *_test database name) and ensures indexes.
 */
export async function setupTestDatabase(): Promise<void> {
  const externalTestUri = getSafeTestMongoUri();
  let uri: string;

  if (externalTestUri) {
    uri = externalTestUri;
  } else {
    replSet = await MongoMemoryReplSet.create({
      replSet: {
        count: 1,
        dbName: "inkwell_test",
      },
    });
    uri = replSet.getUri("inkwell_test");
  }

  process.env.MONGODB_URI = uri;
  await connectToDatabase(uri);

  const db = await getMongoDb();
  assertTestDatabaseName(db.databaseName);
  await ensureAllIndexes(db);
}

/**
 * Deletes all documents from collections in the test database without dropping indexes.
 */
export async function clearTestDatabase(): Promise<void> {
  const db = await getMongoDb();
  assertTestDatabaseName(db.databaseName);

  const collections = await db.listCollections().toArray();
  for (const collectionInfo of collections) {
    await db.collection(collectionInfo.name).deleteMany({});
  }
}

/**
 * Disconnects Mongoose and stops the temporary replica set if started.
 */
export async function teardownTestDatabase(): Promise<void> {
  await disconnectFromDatabase();
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
}
