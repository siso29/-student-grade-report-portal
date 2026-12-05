import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type * as VerificationModule from "../../src/lib/auth/credential-verification";

const require = createRequire(import.meta.url);
const { authenticateStaff, authenticateStudent } = require(
  "../../src/lib/auth/credential-verification.ts"
) as typeof VerificationModule;

const REAL_HASH = "real-hash";
const DUMMY_HASH = "dummy-hash";
const CORRECT_PASSWORD = "CorrectPass1";

interface Harness {
  store: VerificationModule.CredentialStore;
  verifier: VerificationModule.CredentialVerifier;
  calls: {
    studentLookups: string[];
    staffLookups: string[];
    verifications: Array<{ password: string; hash: string }>;
    dummyHashCalls: number;
  };
}

function createHarness(options: {
  student?: VerificationModule.StudentCredentialRecord | null;
  staff?: VerificationModule.StaffCredentialRecord | null;
}): Harness {
  const calls: Harness["calls"] = {
    studentLookups: [],
    staffLookups: [],
    verifications: [],
    dummyHashCalls: 0,
  };

  const store: VerificationModule.CredentialStore = {
    async findStudentByStudentId(studentId) {
      calls.studentLookups.push(studentId);
      return options.student ?? null;
    },
    async findStaffByUsername(username) {
      calls.staffLookups.push(username);
      return options.staff ?? null;
    },
  };

  const verifier: VerificationModule.CredentialVerifier = {
    async verify(password, hash) {
      calls.verifications.push({ password, hash });
      return hash === REAL_HASH && password === CORRECT_PASSWORD;
    },
    async getDummyHash() {
      calls.dummyHashCalls += 1;
      return DUMMY_HASH;
    },
  };

  return { store, verifier, calls };
}

function activeStudent(
  overrides: Partial<VerificationModule.StudentCredentialRecord> = {}
): VerificationModule.StudentCredentialRecord {
  return {
    id: "student_db_1",
    studentId: "RMD15003",
    passwordHash: REAL_HASH,
    isActive: true,
    mustChangePassword: false,
    ...overrides,
  };
}

function activeStaff(
  overrides: Partial<VerificationModule.StaffCredentialRecord> = {}
): VerificationModule.StaffCredentialRecord {
  return {
    id: "staff_db_1",
    username: "registrar",
    passwordHash: REAL_HASH,
    isActive: true,
    role: "STAFF",
    ...overrides,
  };
}

test("authenticates an active student with the correct password", async () => {
  const harness = createHarness({ student: activeStudent() });

  const result = await authenticateStudent(
    "RMD15003",
    CORRECT_PASSWORD,
    harness.store,
    harness.verifier
  );

  assert.deepEqual(result, {
    status: "authenticated",
    kind: "student",
    id: "student_db_1",
    studentId: "RMD15003",
    mustChangePassword: false,
  });
  assert.deepEqual(harness.calls.studentLookups, ["RMD15003"]);
  assert.deepEqual(harness.calls.verifications, [
    { password: CORRECT_PASSWORD, hash: REAL_HASH },
  ]);
  assert.equal(harness.calls.dummyHashCalls, 0);
});

test("rejects a wrong student password without exposing account state", async () => {
  const harness = createHarness({ student: activeStudent() });

  const result = await authenticateStudent(
    "RMD15003",
    "WrongPass1",
    harness.store,
    harness.verifier
  );

  assert.deepEqual(result, { status: "invalid" });
  assert.equal(harness.calls.verifications.length, 1);
});

test("a missing student still performs a dummy verification", async () => {
  const harness = createHarness({ student: null });

  const result = await authenticateStudent(
    "UNKNOWN-1",
    CORRECT_PASSWORD,
    harness.store,
    harness.verifier
  );

  assert.deepEqual(result, { status: "invalid" });
  assert.equal(harness.calls.dummyHashCalls, 1);
  assert.deepEqual(harness.calls.verifications, [
    { password: CORRECT_PASSWORD, hash: DUMMY_HASH },
  ]);
});

test("a student without a configured password uses the dummy hash", async () => {
  const harness = createHarness({
    student: activeStudent({ passwordHash: null }),
  });

  const result = await authenticateStudent(
    "RMD15003",
    CORRECT_PASSWORD,
    harness.store,
    harness.verifier
  );

  assert.deepEqual(result, { status: "invalid" });
  assert.equal(harness.calls.dummyHashCalls, 1);
  assert.equal(harness.calls.verifications[0]?.hash, DUMMY_HASH);
});

test("an inactive student is rejected even with the correct password", async () => {
  const harness = createHarness({
    student: activeStudent({ isActive: false }),
  });

  const result = await authenticateStudent(
    "RMD15003",
    CORRECT_PASSWORD,
    harness.store,
    harness.verifier
  );

  assert.deepEqual(result, { status: "invalid" });
  assert.equal(harness.calls.verifications.length, 1);
  assert.equal(harness.calls.verifications[0]?.hash, REAL_HASH);
  assert.equal(harness.calls.dummyHashCalls, 0);
});

test("authenticates an active staff member and returns the role", async () => {
  const harness = createHarness({ staff: activeStaff({ role: "ADMIN" }) });

  const result = await authenticateStaff(
    "registrar",
    CORRECT_PASSWORD,
    harness.store,
    harness.verifier
  );

  assert.deepEqual(result, {
    status: "authenticated",
    kind: "staff",
    id: "staff_db_1",
    username: "registrar",
    role: "ADMIN",
  });
  assert.deepEqual(harness.calls.staffLookups, ["registrar"]);
});

test("a missing staff account performs a dummy verification", async () => {
  const harness = createHarness({ staff: null });

  const result = await authenticateStaff(
    "nobody",
    CORRECT_PASSWORD,
    harness.store,
    harness.verifier
  );

  assert.deepEqual(result, { status: "invalid" });
  assert.equal(harness.calls.dummyHashCalls, 1);
  assert.equal(harness.calls.verifications[0]?.hash, DUMMY_HASH);
});

test("inactive staff cannot authenticate", async () => {
  const harness = createHarness({
    staff: activeStaff({ isActive: false }),
  });

  const result = await authenticateStaff(
    "registrar",
    CORRECT_PASSWORD,
    harness.store,
    harness.verifier
  );

  assert.deepEqual(result, { status: "invalid" });
});

test("authentication results never include password hashes", async () => {
  const studentHarness = createHarness({ student: activeStudent() });
  const studentResult = await authenticateStudent(
    "RMD15003",
    CORRECT_PASSWORD,
    studentHarness.store,
    studentHarness.verifier
  );

  assert.equal("passwordHash" in studentResult, false);

  const staffHarness = createHarness({ staff: activeStaff() });
  const staffResult = await authenticateStaff(
    "registrar",
    CORRECT_PASSWORD,
    staffHarness.store,
    staffHarness.verifier
  );

  assert.equal("passwordHash" in staffResult, false);
});
