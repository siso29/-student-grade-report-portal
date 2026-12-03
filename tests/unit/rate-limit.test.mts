import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type * as RateLimitModule from "../../src/lib/security/rate-limit";

const require = createRequire(import.meta.url);
const { createRateLimiter } = require(
  "../../src/lib/security/rate-limit.ts"
) as typeof RateLimitModule;

function createClock(start = 1_000) {
  let current = start;
  return {
    now: () => current,
    advance: (ms: number) => {
      current += ms;
    },
  };
}

const POLICY = { limit: 3, windowMs: 60_000 };

test("allows requests up to the limit, then blocks without extending the window", () => {
  const clock = createClock();
  const limiter = createRateLimiter(POLICY, clock.now);

  const first = limiter.check("student:RMD15003");
  assert.equal(first.allowed, true);
  assert.equal(first.remaining, 2);
  assert.equal(first.resetAt, 61_000);

  assert.equal(limiter.check("student:RMD15003").remaining, 1);
  assert.equal(limiter.check("student:RMD15003").remaining, 0);

  clock.advance(30_000);
  const blocked = limiter.check("student:RMD15003");
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.equal(blocked.retryAfterMs, 30_000);
  assert.equal(blocked.resetAt, 61_000, "blocked checks must not extend window");
});

test("allows requests again once the window has reset", () => {
  const clock = createClock();
  const limiter = createRateLimiter(POLICY, clock.now);

  limiter.check("ip:127.0.0.1");
  limiter.check("ip:127.0.0.1");
  limiter.check("ip:127.0.0.1");
  assert.equal(limiter.check("ip:127.0.0.1").allowed, false);

  clock.advance(60_000);
  const allowedAgain = limiter.check("ip:127.0.0.1");

  assert.equal(allowedAgain.allowed, true);
  assert.equal(allowedAgain.remaining, 2);
  assert.equal(allowedAgain.resetAt, 121_000);
});

test("tracks keys independently", () => {
  const clock = createClock();
  const limiter = createRateLimiter(POLICY, clock.now);

  limiter.check("student:A");
  limiter.check("student:A");
  limiter.check("student:A");
  assert.equal(limiter.check("student:A").allowed, false);

  assert.equal(limiter.check("student:B").allowed, true);
  assert.equal(limiter.check("ip:10.0.0.1").allowed, true);
});

test("reset clears a key immediately", () => {
  const clock = createClock();
  const limiter = createRateLimiter(POLICY, clock.now);

  limiter.check("student:A");
  limiter.check("student:A");
  limiter.check("student:A");
  assert.equal(limiter.check("student:A").allowed, false);

  limiter.reset("student:A");

  const afterReset = limiter.check("student:A");
  assert.equal(afterReset.allowed, true);
  assert.equal(afterReset.remaining, 2);
});

test("rejects invalid policies at construction time", () => {
  assert.throws(() => createRateLimiter({ limit: 0, windowMs: 1000 }), RangeError);
  assert.throws(() => createRateLimiter({ limit: 1, windowMs: 0 }), RangeError);
  assert.throws(
    () => createRateLimiter({ limit: 1.5, windowMs: 1000 }),
    RangeError
  );
  assert.throws(
    () => createRateLimiter({ limit: 1, windowMs: -1 }),
    RangeError
  );
  assert.throws(
    () => createRateLimiter({ limit: 1, windowMs: 1000 }, Date.now, 0),
    RangeError
  );
});

test("expired entries are pruned when the key budget is exceeded", () => {
  const clock = createClock();
  const limiter = createRateLimiter(POLICY, clock.now, 2);

  limiter.check("old:1");
  limiter.check("old:2");
  assert.equal(limiter.size(), 2);

  clock.advance(60_000);
  limiter.check("new:1");

  assert.equal(limiter.size(), 1, "expired windows should be pruned");
});

test("active entries are bounded by maxKeys under key churn", () => {
  const clock = createClock();
  const limiter = createRateLimiter(POLICY, clock.now, 2);

  limiter.check("a");
  limiter.check("b");
  limiter.check("c");

  assert.equal(limiter.size(), 2);
});
