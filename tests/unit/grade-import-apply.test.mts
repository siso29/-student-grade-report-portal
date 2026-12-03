import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type * as ApplyModule from "../../src/lib/import/apply";
import type * as GradeImportModule from "../../src/lib/import/grades";

const require = createRequire(import.meta.url);
const { planGradeImport, importTermKey } = require(
  "../../src/lib/import/apply.ts"
) as typeof ApplyModule;

function row(
  overrides: Partial<GradeImportModule.ImportRowData> = {}
): GradeImportModule.ImportRowData {
  return {
    studentId: "RMD15003",
    courseCode: "CS101",
    courseTitle: "Introduction to Computing",
    credits: 3,
    academicYear: "2024/25",
    studyYear: 2,
    semester: "I",
    numericGrade: 85,
    letterGrade: "A",
    gradePoint: 4,
    ...overrides,
  };
}

test("returns an empty reason for no rows", () => {
  assert.deepEqual(planGradeImport([]), { ok: false, reason: "empty" });
});

test("deduplicates students, courses, and terms while keeping all rows", () => {
  const rows = [
    row({ studentId: "RMD15003", courseCode: "CS101" }),
    row({ studentId: "RMD15004", courseCode: "CS101" }),
    row({ studentId: "RMD15003", courseCode: "CS102", credits: 4 }),
  ];

  const result = planGradeImport(rows);

  assert.equal(result.ok, true);

  if (!result.ok) {
    return;
  }

  assert.deepEqual([...result.plan.studentIds].sort(), [
    "RMD15003",
    "RMD15004",
  ]);
  assert.deepEqual(
    result.plan.courses.map((course) => course.code).sort(),
    ["CS101", "CS102"]
  );
  assert.equal(result.plan.terms.length, 1);
  assert.equal(result.plan.rows.length, 3);
  assert.equal(result.plan.courses.find((c) => c.code === "CS101")?.credits, 3);
});

test("keeps separate terms for different semesters", () => {
  const rows = [
    row({ semester: "I" }),
    row({ semester: "II" }),
    row({ semester: "II", studyYear: 3 }),
  ];

  const result = planGradeImport(rows);

  assert.equal(result.ok, true);

  if (!result.ok) {
    return;
  }

  assert.equal(result.plan.terms.length, 3);
});

test("flags the same course code with different titles", () => {
  const result = planGradeImport([
    row({ courseTitle: "Introduction to Computing" }),
    row({ studentId: "RMD15004", courseTitle: "Intro to CS" }),
  ]);

  assert.deepEqual(result, {
    ok: false,
    reason: "inconsistent_courses",
    conflicts: [
      {
        code: "CS101",
        titles: ["Introduction to Computing", "Intro to CS"],
        credits: [3],
      },
    ],
  });
});

test("flags the same course code with different credits", () => {
  const result = planGradeImport([
    row({ credits: 3 }),
    row({ studentId: "RMD15004", credits: 4 }),
  ]);

  assert.equal(result.ok, false);

  if (result.ok) {
    return;
  }

  assert.equal(result.reason, "inconsistent_courses");
  assert.deepEqual(result.conflicts[0].credits, [3, 4]);
});

test("does not flag repeated identical course metadata", () => {
  const result = planGradeImport([
    row({ studentId: "RMD15003" }),
    row({ studentId: "RMD15004" }),
    row({ studentId: "RMD15005", semester: "II" }),
  ]);

  assert.equal(result.ok, true);
});

test("builds a stable term key", () => {
  assert.equal(
    importTermKey({ academicYear: "2024/25", studyYear: 2, semester: "I" }),
    "2024/25|2|I"
  );
  assert.equal(
    importTermKey({ academicYear: "2024/25", studyYear: 2, semester: "I" }),
    importTermKey({ academicYear: "2024/25", studyYear: 2, semester: "I" })
  );
});
