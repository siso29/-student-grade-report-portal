import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type * as TermValidationModule from "../../src/lib/admin/term-validation";

const require = createRequire(import.meta.url);
const { validateTermInput, validateAcademicYear } = require(
  "../../src/lib/admin/term-validation.ts"
) as typeof TermValidationModule;

test("accepts consecutive academic years", () => {
  assert.equal(validateAcademicYear("2025/2026"), "2025/2026");
  assert.equal(validateAcademicYear(" 2024/2025 "), "2024/2025");
});

test("rejects non-consecutive and malformed academic years", () => {
  for (const value of [
    "2025/2027",
    "2025-2026",
    "25/26",
    "2025/2026/1",
    "",
    null,
    20252026,
  ]) {
    assert.equal(validateAcademicYear(value), null, String(value));
  }
});

test("accepts a complete term", () => {
  const result = validateTermInput({
    academicYear: "2025/2026",
    studyYear: "3",
    semester: "II",
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.deepEqual(result.data, {
      academicYear: "2025/2026",
      studyYear: 3,
      semester: "II",
    });
  }
});

test("rejects out-of-range study years and invalid semesters", () => {
  for (const studyYear of [0, 8, 1.5, "three"]) {
    const result = validateTermInput({
      academicYear: "2025/2026",
      studyYear,
      semester: "I",
    });
    assert.equal(result.success, false, String(studyYear));
  }

  for (const semester of ["III", "i", "", null]) {
    const result = validateTermInput({
      academicYear: "2025/2026",
      studyYear: 1,
      semester,
    });
    assert.equal(result.success, false, String(semester));
  }
});
