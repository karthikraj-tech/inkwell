interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

declare global {
  var __inkwellRateLimitStore: Map<string, RateLimitEntry> | undefined;
}

const MAX_ENTRIES = 10_000;

function getStore(): Map<string, RateLimitEntry> {
  if (!globalThis.__inkwellRateLimitStore) {
    globalThis.__inkwellRateLimitStore = new Map<string, RateLimitEntry>();
  }
  return globalThis.__inkwellRateLimitStore;
}

function pruneExpired(store: Map<string, RateLimitEntry>, now: number): void {
  for (const [key, entry] of store) {
    if (now >= entry.resetAt) {
      store.delete(key);
    }
  }
  if (store.size <= MAX_ENTRIES) {
    return;
  }
  const overflow = store.size - MAX_ENTRIES;
  let removed = 0;
  for (const key of store.keys()) {
    store.delete(key);
    if (++removed >= overflow) {
      break;
    }
  }
}

/**
 * Simple in-memory fixed-window rate limiter keyed by arbitrary string (e.g. user ID).
 *
 * Limitations:
 * - State lives inside a single Node.js process (Map in RAM).
 * - Counters reset on server restart or serverless cold start.
 * - Multiple serverless instances do not share counters (use MongoDB/Redis for shared limits).
 */
export function checkRateLimit(
  key: string,
  options: { max: number; windowMs: number },
): RateLimitResult {
  const now = Date.now();
  const store = getStore();
  pruneExpired(store, now);

  const existing = store.get(key);
  if (!existing || now >= existing.resetAt) {
    store.set(key, {
      count: 1,
      resetAt: now + options.windowMs,
    });
    return {
      allowed: true,
      remaining: Math.max(0, options.max - 1),
      retryAfterSeconds: 0,
    };
  }

  if (existing.count >= options.max) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((existing.resetAt - now) / 1000),
    );
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, options.max - existing.count),
    retryAfterSeconds: 0,
  };
}

/**
 * Clears all rate-limit entries (used in automated tests).
 */
export function resetRateLimitStore(): void {
  getStore().clear();
}

export const COMMENT_CREATE_RATE_LIMIT = {
  max: 10,
  windowMs: 60_000,
} as const;
