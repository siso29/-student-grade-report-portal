import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type * as CourseValidationModule from "../../src/lib/admin/course-validation";

const require = createRequire(import.meta.url);
const { validateCourseInput, COURSE_CODE_PATTERN } = require(
  "../../src/lib/admin/course-validation.ts"
) as typeof CourseValidationModule;

test("course code pattern accepts official-style codes", () => {
  for (const code of ["SOEng3122", "CS101", "MATH-201", "A1", "Eng.201"]) {
    assert.equal(COURSE_CODE_PATTERN.test(code), true, code);
  }
});

test("course code pattern rejects invalid codes", () => {
  for (const code of ["", "1CS101", " CS101", "CS 101", "<script>", "A"]) {
    assert.equal(COURSE_CODE_PATTERN.test(code), false, code);
  }
});

test("accepts and normalizes a valid course", () => {
  const result = validateCourseInput({
    code: "  soeng3122 ",
    title: "  Internet   Programming ",
    credits: "5",
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.deepEqual(result.data, {
      code: "SOENG3122",
      title: "Internet Programming",
      credits: 5,
    });
  }
});

test("rejects missing and malformed fields", () => {
  assert.equal(validateCourseInput({}).success, false);
  assert.equal(
    validateCourseInput({ code: "CS101", title: "Course", credits: 0 }).success,
    false
  );
  assert.equal(
    validateCourseInput({ code: "CS101", title: "Course", credits: 13 }).success,
    false
  );
  assert.equal(
    validateCourseInput({ code: "CS101", title: "Course", credits: 2.5 })
      .success,
    false
  );
  assert.equal(
    validateCourseInput({ code: "CS101", title: "<b>Bad</b>", credits: 3 })
      .success,
    false
  );
});

test("rejects overlong titles and codes", () => {
  assert.equal(
    validateCourseInput({
      code: "CS101",
      title: "A".repeat(161),
      credits: 3,
    }).success,
    false
  );
  assert.equal(
    validateCourseInput({
      code: "A".repeat(21),
      title: "Course",
      credits: 3,
    }).success,
    false
  );
});
