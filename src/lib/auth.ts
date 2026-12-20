import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { betterAuth } from "better-auth";
import { getMongoClient, getMongoDb } from "@/lib/db";
import { getAllowedOrigins, getAuthSecret, getAuthUrl, getMongoUri } from "@/lib/env";
import { DEFAULT_USER_ROLE } from "@/lib/roles";

function createBetterAuthInstance(
  db: Awaited<ReturnType<typeof getMongoDb>>,
  client: Awaited<ReturnType<typeof getMongoClient>>,
) {
  return betterAuth({
    secret: getAuthSecret(),
    baseURL: getAuthUrl(),
    trustedOrigins: getAllowedOrigins(),
    database: mongodbAdapter(db, {
      client,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: DEFAULT_USER_ROLE,
          // input: false prevents clients from passing or updating role via API.
          input: false,
        },
        bio: {
          type: "string",
          required: false,
          defaultValue: "",
          input: true,
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: {
              ...user,
              role: DEFAULT_USER_ROLE,
              bio:
                typeof user.bio === "string"
                  ? user.bio.trim().slice(0, 300)
                  : "",
            },
          }),
        },
        update: {
          before: async (user) => {
            if (typeof user.bio === "string") {
              return {
                data: {
                  ...user,
                  bio: user.bio.trim().slice(0, 300),
                },
              };
            }
            return { data: user };
          },
        },
      },
    },
    rateLimit: {
      // Explicitly enabled in development/test as well as production.
      enabled: true,
      storage: "memory",
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": {
          window: 60,
          max: 5,
        },
        "/sign-up/email": {
          window: 60,
          max: 5,
        },
      },
    },
  });
}

export type AuthInstance = ReturnType<typeof createBetterAuthInstance>;

interface AuthCache {
  instance: AuthInstance | null;
  uri: string | null;
}

declare global {
  var __inkwellAuthCache: AuthCache | undefined;
}

const authCache: AuthCache = globalThis.__inkwellAuthCache ?? {
  instance: null,
  uri: null,
};

if (!globalThis.__inkwellAuthCache) {
  globalThis.__inkwellAuthCache = authCache;
}

/**
 * Returns the cached Better Auth instance backed by the shared Mongoose MongoClient.
 */
export async function getAuth(): Promise<AuthInstance> {
  const currentUri = getMongoUri();
  if (authCache.instance && authCache.uri === currentUri) {
    return authCache.instance;
  }

  const [db, client] = await Promise.all([getMongoDb(), getMongoClient()]);
  const instance = createBetterAuthInstance(db, client);
  authCache.instance = instance;
  authCache.uri = currentUri;
  return instance;
}

/**
 * Clears the cached Better Auth instance (used in tests when resetting the DB).
 */
export function resetAuthCache(): void {
  authCache.instance = null;
  authCache.uri = null;
}
