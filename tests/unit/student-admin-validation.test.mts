import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type * as StudentValidationModule from "../../src/lib/admin/student-validation";

const require = createRequire(import.meta.url);
const {
  validateStudentCreateInput,
  validateStudentUpdateInput,
  validateStudentPasswordResetInput,
  STUDENT_ID_PATTERN,
} = require(
  "../../src/lib/admin/student-validation.ts"
) as typeof StudentValidationModule;

const validCreate = {
  studentId: "RMD15003",
  fullName: "Isak Sherefedin Mohammed",
  initialPassword: "TempPass123",
};

test("student ID pattern accepts official-looking identifiers", () => {
  for (const id of ["RMD15003", "DDU1500744", "STU-2026001", "A1", "a.b_c-d"]) {
    assert.equal(STUDENT_ID_PATTERN.test(id), true, id);
  }
});

test("student ID pattern rejects empty, spaced, and markup identifiers", () => {
  for (const id of ["", " RMD15003", "RMD 15003", "<script>", "A".repeat(65)]) {
    assert.equal(STUDENT_ID_PATTERN.test(id), false, id);
  }
});

test("accepts a complete student creation payload", () => {
  const result = validateStudentCreateInput(validCreate);

  assert.equal(result.success, true);
  if (result.success) {
    assert.deepEqual(result.data, validCreate);
  }
});

test("trims identifiers and normalizes names on creation", () => {
  const result = validateStudentCreateInput({
    studentId: "  RMD15003  ",
    fullName: "  Isak   Sherefedin  ",
    initialPassword: "TempPass123",
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.studentId, "RMD15003");
    assert.equal(result.data.fullName, "Isak Sherefedin");
  }
});

test("rejects weak, short, and mismatched initial passwords", () => {
  for (const initialPassword of ["short", "alllowercase1", "ALLUPPER123", "NoDigitsHere"]) {
    const result = validateStudentCreateInput({
      ...validCreate,
      initialPassword,
    });
    assert.equal(result.success, false, initialPassword);
  }
});

test("rejects duplicate-shaped and invalid student IDs", () => {
  for (const studentId of ["", "RMD 15003", "<script>", "A".repeat(65)]) {
    const result = validateStudentCreateInput({ ...validCreate, studentId });
    assert.equal(result.success, false, studentId);
  }
});

test("update accepts only a valid full name", () => {
  const ok = validateStudentUpdateInput({ fullName: "Abdi Abiot Tesfa" });
  assert.equal(ok.success, true);

  const bad = validateStudentUpdateInput({ fullName: "Student 123" });
  assert.equal(bad.success, false);
});

test("password reset requires a strong password and matching confirmation", () => {
  const ok = validateStudentPasswordResetInput({
    newPassword: "ResetPass123",
    confirmPassword: "ResetPass123",
  });
  assert.equal(ok.success, true);

  const mismatch = validateStudentPasswordResetInput({
    newPassword: "ResetPass123",
    confirmPassword: "ResetPass124",
  });
  assert.equal(mismatch.success, false);

  const weak = validateStudentPasswordResetInput({
    newPassword: "weak",
    confirmPassword: "weak",
  });
  assert.equal(weak.success, false);
});
