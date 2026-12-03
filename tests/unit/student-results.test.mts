import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type * as ResultsModule from "../../src/lib/grades/results";

const require = createRequire(import.meta.url);
const {
  buildStudentResults,
  formatGpa,
  formatGradeValue,
  semesterLabel,
} = require("../../src/lib/grades/results.ts") as typeof ResultsModule;

type TermIdentity = ResultsModule.TermIdentity;
type GradeRow = ResultsModule.GradeRow;
type TermSummaryRow = ResultsModule.TermSummaryRow;

function term(
  id: string,
  academicYear: string,
  studyYear: number,
  semester: "I" | "II"
): TermIdentity {
  return { id, academicYear, studyYear, semester };
}

function grade(
  id: string,
  courseCode: string,
  termIdentity: TermIdentity
): GradeRow {
  return {
    id,
    courseCode,
    courseTitle: `Course ${courseCode}`,
    credits: 3,
    numericGrade: 85,
    letterGrade: "A",
    gradePoint: 4,
    term: termIdentity,
  };
}

function summary(termIdentity: TermIdentity): TermSummaryRow {
  return {
    term: termIdentity,
    previousTotalCredits: 30,
    previousTotalGradePoints: 90,
    previousGpa: 3,
    previousLetterGrade: "B",
    semesterTotalCredits: 15,
    semesterTotalGradePoints: 52.5,
    semesterGpa: 3.5,
    semesterLetterGrade: "A",
    cumulativeCredits: 45,
    cumulativeGradePoints: 142.5,
    cumulativeGpa: 3.17,
    cumulativeLetterGrade: "B+",
    academicStanding: "Good standing",
  };
}

test("groups grades by term and attaches official summaries", () => {
  const termOne = term("term-1", "2024/25", 2, "I");
  const termTwo = term("term-2", "2024/25", 2, "II");

  const results = buildStudentResults(
    [grade("g1", "CS201", termOne), grade("g2", "CS202", termTwo)],
    [summary(termOne)]
  );

  assert.equal(results.length, 2);

  const first = results.find((entry) => entry.id === "term-1");
  assert.ok(first);
  assert.equal(first.courses.length, 1);
  assert.equal(first.summary?.semesterGpa, 3.5);

  const second = results.find((entry) => entry.id === "term-2");
  assert.ok(second);
  assert.equal(second.summary, null);
});

test("orders terms newest first and courses by code", () => {
  const oldTerm = term("old", "2023/24", 3, "II");
  const newTerm = term("new", "2024/25", 2, "I");

  const results = buildStudentResults(
    [
      grade("g1", "CS300", oldTerm),
      grade("g3", "CS102", newTerm),
      grade("g2", "CS101", newTerm),
    ],
    []
  );

  assert.deepEqual(
    results.map((entry) => entry.id),
    ["new", "old"]
  );
  assert.deepEqual(
    results[0].courses.map((course) => course.courseCode),
    ["CS101", "CS102"]
  );
});

test("includes a term that has a summary but no course rows", () => {
  const onlySummary = term("summary-only", "2022/23", 1, "I");

  const results = buildStudentResults([], [summary(onlySummary)]);

  assert.equal(results.length, 1);
  assert.equal(results[0].id, "summary-only");
  assert.deepEqual(results[0].courses, []);
  assert.equal(results[0].summary?.cumulativeGpa, 3.17);
});

test("returns an empty list when no results exist", () => {
  assert.deepEqual(buildStudentResults([], []), []);
});

test("formats GPAs, grade values, and semester labels", () => {
  assert.equal(formatGpa(null), "—");
  assert.equal(formatGpa(3.5), "3.50");
  assert.equal(formatGpa(0), "0.00");
  assert.equal(formatGradeValue(85), "85.00");
  assert.equal(formatGradeValue(3.167), "3.17");
  assert.equal(semesterLabel("I"), "Semester I");
  assert.equal(semesterLabel("II"), "Semester II");
});
