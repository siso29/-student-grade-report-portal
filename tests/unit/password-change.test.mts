import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type * as PasswordChangeModule from "../../src/lib/auth/password-change";

const require = createRequire(import.meta.url);
const { changeAccountPassword } = require(
  "../../src/lib/auth/password-change.ts"
) as typeof PasswordChangeModule;

const CURRENT_HASH = "current-hash";
const NEXT_HASH = "next-hash";
const CURRENT_PASSWORD = "OldPass123";
const NEW_PASSWORD = "NewPass456";

interface Harness {
  store: PasswordChangeModule.PasswordChangeStore;
  hasher: PasswordChangeModule.PasswordHasher;
  calls: {
    lookups: string[];
    verifications: Array<{ password: string; hash: string }>;
    hashes: string[];
    updates: Array<{ id: string; hash: string }>;
  };
}

function createHarness(options: {
  student?: PasswordChangeModule.PasswordChangeStudentRecord | null;
  currentMatches?: boolean;
}): Harness {
  const calls: Harness["calls"] = {
    lookups: [],
    verifications: [],
    hashes: [],
    updates: [],
  };

  const store: PasswordChangeModule.PasswordChangeStore = {
    async findStudentById(id) {
      calls.lookups.push(id);
      return options.student ?? null;
    },
    async updatePasswordHash(id, hash) {
      calls.updates.push({ id, hash });
    },
  };

  const hasher: PasswordChangeModule.PasswordHasher = {
    async verify(password, hash) {
      calls.verifications.push({ password, hash });
      return options.currentMatches ?? false;
    },
    async hash(password) {
      calls.hashes.push(password);
      return NEXT_HASH;
    },
  };

  return { store, hasher, calls };
}

test("changes the password when the current password matches", async () => {
  const harness = createHarness({
    student: {
      id: "internal-1",
      passwordHash: CURRENT_HASH,
      isActive: true,
    },
    currentMatches: true,
  });

  const outcome = await changeAccountPassword(
    {
      studentId: "internal-1",
      currentPassword: CURRENT_PASSWORD,
      newPassword: NEW_PASSWORD,
    },
    harness.store,
    harness.hasher
  );

  assert.deepEqual(outcome, { status: "changed" });
  assert.deepEqual(harness.calls.lookups, ["internal-1"]);
  assert.deepEqual(harness.calls.verifications, [
    { password: CURRENT_PASSWORD, hash: CURRENT_HASH },
  ]);
  assert.deepEqual(harness.calls.hashes, [NEW_PASSWORD]);
  assert.deepEqual(harness.calls.updates, [
    { id: "internal-1", hash: NEXT_HASH },
  ]);
});

test("rejects an incorrect current password without hashing or updating", async () => {
  const harness = createHarness({
    student: {
      id: "internal-2",
      passwordHash: CURRENT_HASH,
      isActive: true,
    },
    currentMatches: false,
  });

  const outcome = await changeAccountPassword(
    {
      studentId: "internal-2",
      currentPassword: "WrongPass999",
      newPassword: NEW_PASSWORD,
    },
    harness.store,
    harness.hasher
  );

  assert.deepEqual(outcome, { status: "invalid_current_password" });
  assert.deepEqual(harness.calls.hashes, []);
  assert.deepEqual(harness.calls.updates, []);
});

test("reports an unavailable account for missing, inactive, or passwordless records", async () => {
  const cases: Array<
    PasswordChangeModule.PasswordChangeStudentRecord | null
  > = [
    null,
    { id: "internal-3", passwordHash: CURRENT_HASH, isActive: false },
    { id: "internal-4", passwordHash: null, isActive: true },
  ];

  for (const student of cases) {
    const harness = createHarness({ student, currentMatches: true });

    const outcome = await changeAccountPassword(
      {
        studentId: student?.id ?? "missing",
        currentPassword: CURRENT_PASSWORD,
        newPassword: NEW_PASSWORD,
      },
      harness.store,
      harness.hasher
    );

    assert.deepEqual(outcome, { status: "account_unavailable" });
    assert.deepEqual(harness.calls.verifications, []);
    assert.deepEqual(harness.calls.hashes, []);
    assert.deepEqual(harness.calls.updates, []);
  }
});
