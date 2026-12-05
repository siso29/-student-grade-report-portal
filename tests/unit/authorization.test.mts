import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type * as AuthorizationModule from "../../src/lib/auth/authorization";

const require = createRequire(import.meta.url);
const {
  ADMIN_ONLY,
  ALL_STAFF_ROLES,
  authorizeStaff,
  authorizeStudent,
  isAllowedStaffRole,
} = require("../../src/lib/auth/authorization.ts") as typeof AuthorizationModule;

test("authorizeStudent rejects missing identities and returns the original value", () => {
  assert.deepEqual(authorizeStudent(null), {
    ok: false,
    reason: "UNAUTHENTICATED",
  });
  assert.deepEqual(authorizeStudent(undefined), {
    ok: false,
    reason: "UNAUTHENTICATED",
  });

  const student = { id: "stu_1", studentId: "RMD15003" };
  const result = authorizeStudent(student);

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value, student);
  }
});

test("authorizeStaff rejects missing identities as unauthenticated", () => {
  assert.deepEqual(authorizeStaff(null), {
    ok: false,
    reason: "UNAUTHENTICATED",
  });
  assert.deepEqual(authorizeStaff(undefined), {
    ok: false,
    reason: "UNAUTHENTICATED",
  });
});

test("authorizeStaff allows both ADMIN and STAFF by default", () => {
  const admin = authorizeStaff({ id: "staff_1", role: "ADMIN" });
  const staff = authorizeStaff({ id: "staff_2", role: "STAFF" });

  assert.equal(admin.ok, true);
  assert.equal(staff.ok, true);

  if (admin.ok) {
    assert.equal(admin.value.id, "staff_1");
  }
  if (staff.ok) {
    assert.equal(staff.value.id, "staff_2");
  }
});

test("authorizeStaff rejects STAFF when only ADMIN is allowed", () => {
  assert.deepEqual(authorizeStaff({ id: "staff_2", role: "STAFF" }, ADMIN_ONLY), {
    ok: false,
    reason: "FORBIDDEN",
  });

  const admin = authorizeStaff({ id: "staff_1", role: "ADMIN" }, ADMIN_ONLY);
  assert.equal(admin.ok, true);
});

test("role allow-lists are frozen at runtime", () => {
  assert.deepEqual(ALL_STAFF_ROLES, ["ADMIN", "STAFF"]);
  assert.deepEqual(ADMIN_ONLY, ["ADMIN"]);
  assert.equal(Object.isFrozen(ALL_STAFF_ROLES), true);
  assert.equal(Object.isFrozen(ADMIN_ONLY), true);
});

test("isAllowedStaffRole matches the supplied allow-list", () => {
  assert.equal(isAllowedStaffRole("ADMIN"), true);
  assert.equal(isAllowedStaffRole("STAFF"), true);
  assert.equal(isAllowedStaffRole("STAFF", ADMIN_ONLY), false);
  assert.equal(isAllowedStaffRole("ADMIN", ADMIN_ONLY), true);
});
