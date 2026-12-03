/**
 * Framework-free fixed-window rate limiter.
 *
 * The clock is injectable so expiry and window-reset behaviour can be unit
 * tested deterministically. The login service will create per-identifier and
 * per-IP limiters from this factory.
 *
 * Note: this store lives in process memory. It protects a single Node.js
 * instance. Multi-instance production deployments should back the limiter
 * with a shared store (e.g. Redis or Postgres) — documented in docs/SECURITY.md
 * when deployment preparation is done.
 */

export interface RateLimitPolicy {
  /** Maximum number of requests allowed inside one window. Must be a positive integer. */
  limit: number;
  /** Window length in milliseconds. Must be a positive integer. */
  windowMs: number;
}

export interface RateLimitDecision {
  /** Whether the request may proceed. */
  allowed: boolean;
  /** Requests still available in the current window after this call. */
  remaining: number;
  /** Milliseconds until the window resets. For blocked requests, the minimum wait. */
  retryAfterMs: number;
  /** Epoch milliseconds at which the current window resets. */
  resetAt: number;
}

export interface RateLimiter {
  /**
   * Records an attempt for the key and returns the decision.
   * Blocked attempts do not extend the window.
   */
  check(key: string): RateLimitDecision;
  /** Clears all state for a key (e.g. after a successful login). */
  reset(key: string): void;
  /** Number of keys currently tracked. Useful for tests and monitoring. */
  size(): number;
}

const DEFAULT_MAX_KEYS = 10_000;

interface WindowEntry {
  count: number;
  resetAt: number;
}

function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${label} must be a positive integer.`);
  }
}

export function createRateLimiter(
  policy: RateLimitPolicy,
  now: () => number = Date.now,
  maxKeys: number = DEFAULT_MAX_KEYS
): RateLimiter {
  assertPositiveInteger(policy.limit, "limit");
  assertPositiveInteger(policy.windowMs, "windowMs");
  assertPositiveInteger(maxKeys, "maxKeys");

  const limit = policy.limit;
  const windowMs = policy.windowMs;
  const entries = new Map<string, WindowEntry>();

  function evictOverflow(timestamp: number): void {
    if (entries.size <= maxKeys) {
      return;
    }

    for (const [key, entry] of entries) {
      if (timestamp >= entry.resetAt) {
        entries.delete(key);
      }
    }

    if (entries.size <= maxKeys) {
      return;
    }

    // Still too large: drop the windows that reset soonest. This bounds memory
    // under abusive key churn without ever allowing a blocked key early.
    const oldestFirst = [...entries.entries()].sort(
      (a, b) => a[1].resetAt - b[1].resetAt
    );

    for (const [key] of oldestFirst) {
      if (entries.size <= maxKeys) {
        break;
      }

      entries.delete(key);
    }
  }

  return {
    check(key: string): RateLimitDecision {
      const timestamp = now();
      let entry = entries.get(key);

      if (!entry || timestamp >= entry.resetAt) {
        entry = { count: 0, resetAt: timestamp + windowMs };
        entries.set(key, entry);
      }

      const retryAfterMs = Math.max(0, entry.resetAt - timestamp);

      if (entry.count >= limit) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterMs: Math.max(1, retryAfterMs),
          resetAt: entry.resetAt,
        };
      }

      entry.count += 1;
      evictOverflow(timestamp);

      return {
        allowed: true,
        remaining: limit - entry.count,
        retryAfterMs,
        resetAt: entry.resetAt,
      };
    },

    reset(key: string): void {
      entries.delete(key);
    },

    size(): number {
      return entries.size;
    },
  };
}
