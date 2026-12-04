import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type * as ProfileValidationModule from "../../src/lib/profile/validation";

const require = createRequire(import.meta.url);
const { validateStudentProfileInput } = require(
  "../../src/lib/profile/validation.ts"
) as typeof ProfileValidationModule;

test("accepts a normal full name and normalizes whitespace", () => {
  const result = validateStudentProfileInput({
    fullName: "  Abdi   Abiot Tesfa  ",
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.fullName, "Abdi Abiot Tesfa");
  }
});

test("accepts letters with diacritics, apostrophes, hyphens, and periods", () => {
  for (const fullName of [
    "Élodie N'Guessan",
    "Jean-Luc Okafor",
    "Mariam bint Yusuf",
    "St. John Mensah",
  ]) {
    const result = validateStudentProfileInput({ fullName });
    assert.equal(result.success, true, fullName);
  }
});

test("rejects missing, non-string, too short, and too long names", () => {
  assert.equal(validateStudentProfileInput({}).success, false);
  assert.equal(validateStudentProfileInput({ fullName: 42 }).success, false);
  assert.equal(validateStudentProfileInput({ fullName: " A " }).success, false);
  assert.equal(
    validateStudentProfileInput({ fullName: "A".repeat(121) }).success,
    false
  );
});

test("rejects markup, control characters, and digits", () => {
  for (const fullName of [
    "<script>alert(1)</script>",
    "Abdi\u0000Tesfa",
    "Student 123",
    "Abdi/Tesfa",
  ]) {
    const result = validateStudentProfileInput({ fullName });
    assert.equal(result.success, false, fullName);
  }
});

test("rejects non-object payloads", () => {
  assert.equal(validateStudentProfileInput(null).success, false);
  assert.equal(validateStudentProfileInput([]).success, false);
  assert.equal(validateStudentProfileInput("Abdi").success, false);
});
