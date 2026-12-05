import assert from "node:assert/strict";
import test from "node:test";
import { calculateGpa, gradeFromNumber, letterFromGpa } from "./grades";

test("converts numeric grades to letter grades and grade points", () => {
  assert.deepEqual(gradeFromNumber(92), {
    numericGrade: 92,
    letterGrade: "A",
    gradePoint: 4,
  });
  assert.equal(gradeFromNumber(74).letterGrade, "C");
  assert.equal(gradeFromNumber(55).letterGrade, "F");
});

test("calculates credit-weighted GPA", () => {
  const result = calculateGpa([
    { credits: 3, gradePoint: 4 },
    { credits: 4, gradePoint: 3 },
  ]);
  assert.equal(result.credits, 7);
  assert.equal(result.gradePoints, 24);
  assert.equal(result.gpa, 24 / 7);
});

test("maps GPA to letter grade", () => {
  assert.equal(letterFromGpa(3.8), "A");
  assert.equal(letterFromGpa(3.3), "B");
  assert.equal(letterFromGpa(2.5), "C");
});
