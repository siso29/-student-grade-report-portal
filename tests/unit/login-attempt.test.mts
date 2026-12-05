import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type * as LoginAttemptModule from "../../src/lib/auth/login-attempt";

const require = createRequire(import.meta.url);
const { attemptStaffLogin, attemptStudentLogin } = require(
  "../../src/lib/auth/login-attempt.ts"
) as typeof LoginAttemptModule;

interface FakeLimiter extends LoginAttemptModule.RateLimiterLike {
  checks: string[];
  resets: string[];
  blocked: Set<string>;
}

function createLimiter(
  blockedKeys: string[] = [],
  retryAfterMs = 30_000
): FakeLimiter {
  const checks: string[] = [];
  const resets: string[] = [];
  const blocked = new Set(blockedKeys);

  return {
    checks,
    resets,
    blocked,
    check(key) {
      checks.push(key);
      return blocked.has(key)
        ? { allowed: false, retryAfterMs }
        : { allowed: true, retryAfterMs: 0 };
    },
    reset(key) {
      resets.push(key);
      blocked.delete(key);
    },
  };
}

const STUDENT = {
  status: "authenticated" as const,
  kind: "student" as const,
  id: "student_db_1",
  studentId: "RMD15003",
  mustChangePassword: false,
};

const STAFF = {
  status: "authenticated" as const,
  kind: "staff" as const,
  id: "staff_db_1",
  username: "registrar",
  role: "STAFF",
};

test("successful student login resets only the identifier bucket", async () => {
  const identifier = createLimiter();
  const ip = createLimiter();
  const calls: Array<{ studentId: string; password: string }> = [];

  const result = await attemptStudentLogin(
    {
      studentId: "RMD15003",
      password: "CorrectPass1",
      ipAddress: "192.168.1.5",
    },
    {
      identifierLimiter: identifier,
      ipLimiter: ip,
      async authenticate(studentId, password) {
        calls.push({ studentId, password });
        return STUDENT;
      },
    }
  );

  assert.deepEqual(result, { status: "success", student: STUDENT });
  assert.deepEqual(calls, [
    { studentId: "RMD15003", password: "CorrectPass1" },
  ]);
  assert.deepEqual(identifier.checks, ["student:RMD15003"]);
  assert.deepEqual(identifier.resets, ["student:RMD15003"]);
  assert.deepEqual(ip.checks, ["ip:192.168.1.5"]);
  assert.deepEqual(ip.resets, [], "IP bucket must not reset on success");
});

test("invalid credentials return a generic failure and do not reset buckets", async () => {
  const identifier = createLimiter();
  const ip = createLimiter();

  const result = await attemptStudentLogin(
    { studentId: "RMD15003", password: "wrong", ipAddress: "10.0.0.1" },
    {
      identifierLimiter: identifier,
      ipLimiter: ip,
      async authenticate() {
        return { status: "invalid" };
      },
    }
  );

  assert.deepEqual(result, { status: "invalid" });
  assert.deepEqual(identifier.resets, []);
  assert.deepEqual(ip.resets, []);
});

test("a blocked student identifier short-circuits before authentication", async () => {
  const identifier = createLimiter(["student:RMD15003"], 45_000);
  const ip = createLimiter();
  let authenticateCalls = 0;

  const result = await attemptStudentLogin(
    { studentId: "RMD15003", password: "CorrectPass1", ipAddress: "10.0.0.1" },
    {
      identifierLimiter: identifier,
      ipLimiter: ip,
      async authenticate() {
        authenticateCalls += 1;
        return STUDENT;
      },
    }
  );

  assert.deepEqual(result, { status: "rate_limited", retryAfterMs: 45_000 });
  assert.equal(authenticateCalls, 0);
  assert.deepEqual(ip.checks, ["ip:10.0.0.1"], "IP bucket still observed");
});

test("a blocked IP short-circuits before authentication", async () => {
  const identifier = createLimiter();
  const ip = createLimiter(["ip:203.0.113.9"], 20_000);
  let authenticateCalls = 0;

  const result = await attemptStudentLogin(
    {
      studentId: "RMD15003",
      password: "CorrectPass1",
      ipAddress: "203.0.113.9",
    },
    {
      identifierLimiter: identifier,
      ipLimiter: ip,
      async authenticate() {
        authenticateCalls += 1;
        return STUDENT;
      },
    }
  );

  assert.deepEqual(result, { status: "rate_limited", retryAfterMs: 20_000 });
  assert.equal(authenticateCalls, 0);
  assert.deepEqual(identifier.checks, ["student:RMD15003"]);
});

test("when both buckets are blocked, the longer retry wins", async () => {
  const identifier = createLimiter(["student:RMD15003"], 10_000);
  const ip = createLimiter(["ip:10.0.0.1"], 25_000);

  const result = await attemptStudentLogin(
    { studentId: "RMD15003", password: "x", ipAddress: "10.0.0.1" },
    {
      identifierLimiter: identifier,
      ipLimiter: ip,
      async authenticate() {
        return STUDENT;
      },
    }
  );

  assert.deepEqual(result, { status: "rate_limited", retryAfterMs: 25_000 });
});

test("blank IP addresses share an 'unknown' bucket and are normalized", async () => {
  const identifier = createLimiter();
  const ip = createLimiter();

  await attemptStudentLogin(
    { studentId: "A", password: "x", ipAddress: "   " },
    {
      identifierLimiter: identifier,
      ipLimiter: ip,
      async authenticate() {
        return STUDENT;
      },
    }
  );

  assert.deepEqual(ip.checks, ["ip:unknown"]);
});

test("successful staff login uses the staff prefix and returns the role", async () => {
  const identifier = createLimiter();
  const ip = createLimiter();
  const calls: string[] = [];

  const result = await attemptStaffLogin(
    { username: "registrar", password: "CorrectPass1", ipAddress: "10.0.0.1" },
    {
      identifierLimiter: identifier,
      ipLimiter: ip,
      async authenticate(username) {
        calls.push(username);
        return STAFF;
      },
    }
  );

  assert.deepEqual(result, { status: "success", staff: STAFF });
  assert.deepEqual(calls, ["registrar"]);
  assert.deepEqual(identifier.checks, ["staff:registrar"]);
  assert.deepEqual(identifier.resets, ["staff:registrar"]);
});

test("rate-limited results expose only status and retry delay", async () => {
  const identifier = createLimiter(["student:RMD15003"], 5_000);
  const ip = createLimiter();

  const result = await attemptStudentLogin(
    { studentId: "RMD15003", password: "x", ipAddress: "10.0.0.1" },
    {
      identifierLimiter: identifier,
      ipLimiter: ip,
      async authenticate() {
        return STUDENT;
      },
    }
  );

  assert.deepEqual(Object.keys(result).sort(), ["retryAfterMs", "status"]);
});
