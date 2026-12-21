import type { Db, MongoClient } from "mongodb";
import mongoose, { type Mongoose } from "mongoose";
import { getMongoUri } from "./env";

interface MongooseCache {
  conn: Mongoose | null;
  promise: Promise<Mongoose> | null;
  uri: string | null;
}

declare global {
  var __inkwellMongooseCache: MongooseCache | undefined;
}

const cache: MongooseCache = globalThis.__inkwellMongooseCache ?? {
  conn: null,
  promise: null,
  uri: null,
};

if (!globalThis.__inkwellMongooseCache) {
  globalThis.__inkwellMongooseCache = cache;
}

if (process.env.NODE_ENV === "production") {
  // Never build indexes automatically on production serverless cold starts.
  mongoose.set("autoIndex", false);
}

/**
 * Connects to MongoDB via Mongoose using one cached connection across hot reloads
 * and warm serverless invocations. This same underlying MongoClient is shared with
 * Better Auth so both use one small pool and Better Auth can run transactions.
 */
export async function connectToDatabase(uriOverride?: string): Promise<Mongoose> {
  const targetUri = uriOverride ?? getMongoUri();

  if (
    cache.conn &&
    cache.uri === targetUri &&
    mongoose.connection.readyState === 1
  ) {
    return cache.conn;
  }

  if (cache.promise && cache.uri === targetUri) {
    return cache.promise;
  }

  // If switching URIs (e.g., inside tests), clear stale state first.
  if (cache.conn && cache.uri !== targetUri) {
    await disconnectFromDatabase();
  }

  cache.uri = targetUri;
  cache.promise = mongoose
    .connect(targetUri, {
      bufferCommands: false,
      autoIndex: false,
      // Keep the pool small so many serverless instances do not exhaust Atlas limits.
      maxPoolSize: 5,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 5_000,
      socketTimeoutMS: 45_000,
    })
    .then((mongooseInstance) => {
      cache.conn = mongooseInstance;
      return mongooseInstance;
    })
    .catch((error: unknown) => {
      cache.promise = null;
      cache.conn = null;
      cache.uri = null;
      throw error;
    });

  return cache.promise;
}

/**
 * Returns the single shared MongoClient owned by the cached Mongoose connection.
 */
export async function getMongoClient(): Promise<MongoClient> {
  await connectToDatabase();
  return mongoose.connection.getClient();
}

/**
 * Returns the native MongoDB Db handle from the cached Mongoose connection.
 */
export async function getMongoDb(): Promise<Db> {
  await connectToDatabase();
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error("MongoDB database handle is not available.");
  }
  return db;
}

/**
 * Verifies database connectivity without exposing connection details.
 */
export async function pingDatabase(): Promise<void> {
  const db = await getMongoDb();
  await db.admin().ping();
}

/**
 * Closes the cached connection and resets the cache (used in scripts and tests).
 */
export async function disconnectFromDatabase(): Promise<void> {
  cache.promise = null;
  cache.conn = null;
  cache.uri = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
