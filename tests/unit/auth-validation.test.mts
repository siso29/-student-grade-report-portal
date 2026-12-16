import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type * as ValidationModule from "../../src/lib/auth/validation";

const require = createRequire(import.meta.url);
const {
  IDENTIFIER_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  validateChangePasswordInput,
  validatePasswordStrength,
  validateStaffLoginInput,
  validateStudentLoginInput,
} = require("../../src/lib/auth/validation.ts") as typeof ValidationModule;

test("validateStudentLoginInput accepts valid student credentials and trims/uppercases studentId", () => {
  const result = validateStudentLoginInput({
    studentId: "  ddu1600669  ",
    password: " MySecret123 ",
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.studentId, "DDU1600669");
    assert.equal(result.data.password, " MySecret123 ");
  }
});

test("validateStudentLoginInput rejects empty, non-object, control-char, and oversized inputs", () => {
  assert.equal(validateStudentLoginInput(null).success, false);
  assert.equal(validateStudentLoginInput([]).success, false);

  const empty = validateStudentLoginInput({ studentId: "   ", password: "" });
  assert.equal(empty.success, false);
  if (!empty.success) {
    assert.ok(empty.fieldErrors.studentId);
    assert.ok(empty.fieldErrors.password);
  }

  const controlChars = validateStudentLoginInput({
    studentId: "STU\n001",
    password: "Password1",
  });
  assert.equal(controlChars.success, false);

  const tooLongId = validateStudentLoginInput({
    studentId: "A".repeat(IDENTIFIER_MAX_LENGTH + 1),
    password: "Password1",
  });
  assert.equal(tooLongId.success, false);

  const tooLongPassword = validateStudentLoginInput({
    studentId: "STU-001",
    password: "P".repeat(PASSWORD_MAX_LENGTH + 1),
  });
  assert.equal(tooLongPassword.success, false);
});

test("validateStaffLoginInput accepts valid staff credentials and rejects missing fields", () => {
  const valid = validateStaffLoginInput({
    username: " registrar_admin ",
    password: "StrongPassword1",
  });
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.username, "registrar_admin");
  }

  const missing = validateStaffLoginInput({ username: "", password: "" });
  assert.equal(missing.success, false);
  if (!missing.success) {
    assert.ok(missing.fieldErrors.username);
    assert.ok(missing.fieldErrors.password);
  }
});

test("validatePasswordStrength enforces minimum length, max length, and character classes", () => {
  assert.equal(
    "error" in validatePasswordStrength("Abc1234"),
    true,
    `Expected length < ${PASSWORD_MIN_LENGTH} to fail`
  );
  assert.equal("error" in validatePasswordStrength("lowercase123"), true);
  assert.equal("error" in validatePasswordStrength("UPPERCASE123"), true);
  assert.equal("error" in validatePasswordStrength("NoDigitsHere"), true);
  assert.equal(
    "error" in validatePasswordStrength("Aa1" + "x".repeat(PASSWORD_MAX_LENGTH)),
    true
  );

  const ok = validatePasswordStrength("SecurePass123");
  assert.equal("value" in ok, true);
});

test("validateChangePasswordInput rejects mismatched confirmation and reused password", () => {
  const mismatch = validateChangePasswordInput({
    currentPassword: "OldPassword1",
    newPassword: "NewPassword1",
    confirmPassword: "DifferentPassword1",
  });
  assert.equal(mismatch.success, false);
  if (!mismatch.success) {
    assert.equal(mismatch.fieldErrors.confirmPassword, "Passwords do not match.");
  }

  const same = validateChangePasswordInput({
    currentPassword: "SamePassword1",
    newPassword: "SamePassword1",
    confirmPassword: "SamePassword1",
  });
  assert.equal(same.success, false);
  if (!same.success) {
    assert.ok(same.fieldErrors.newPassword);
  }

  const valid = validateChangePasswordInput({
    currentPassword: "OldPassword1",
    newPassword: "NewPassword2",
    confirmPassword: "NewPassword2",
  });
  assert.equal(valid.success, true);
});
