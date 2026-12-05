import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type * as GradeValidationModule from "../../src/lib/admin/grade-validation";

const require = createRequire(import.meta.url);
const { validateGradeInput, LETTER_GRADE_PATTERN } = require(
  "../../src/lib/admin/grade-validation.ts"
) as typeof GradeValidationModule;

const valid = {
  studentId: "student_1",
  courseId: "course_1",
  academicTermId: "term_1",
  numericGrade: 92,
  letterGrade: "A",
  gradePoint: 4,
};

test("letter grade pattern accepts official grades and rejects others", () => {
  for (const grade of ["A+", "A", "A-", "B+", "C", "D-", "F"]) {
    assert.equal(LETTER_GRADE_PATTERN.test(grade), true, grade);
  }

  for (const grade of ["", "G", "A++", "AA", "a", "P"]) {
    assert.equal(LETTER_GRADE_PATTERN.test(grade), false, grade);
  }
});

test("accepts and normalizes a valid grade", () => {
  const result = validateGradeInput({ ...valid, letterGrade: " a+ " });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.letterGrade, "A+");
    assert.equal(result.data.numericGrade, 92);
  }
});

test("accepts decimal marks with up to two places", () => {
  const result = validateGradeInput({
    ...valid,
    numericGrade: "88.75",
    gradePoint: "3.75",
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.numericGrade, 88.75);
    assert.equal(result.data.gradePoint, 3.75);
  }
});

test("rejects out-of-range and over-precise numbers", () => {
  for (const numericGrade of [-1, 101, "88.755", "abc"]) {
    assert.equal(
      validateGradeInput({ ...valid, numericGrade }).success,
      false,
      String(numericGrade)
    );
  }

  for (const gradePoint of [-0.1, 5.1, "4.001"]) {
    assert.equal(
      validateGradeInput({ ...valid, gradePoint }).success,
      false,
      String(gradePoint)
    );
  }
});

test("rejects missing identifiers and invalid letter grades", () => {
  assert.equal(validateGradeInput({ ...valid, studentId: "" }).success, false);
  assert.equal(validateGradeInput({ ...valid, courseId: "" }).success, false);
  assert.equal(
    validateGradeInput({ ...valid, academicTermId: "" }).success,
    false
  );
  assert.equal(
    validateGradeInput({ ...valid, letterGrade: "Z" }).success,
    false
  );
  assert.equal(validateGradeInput(null).success, false);
});
