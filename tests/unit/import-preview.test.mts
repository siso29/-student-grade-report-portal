import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type * as PreviewModule from "../../src/lib/import/preview";
import type * as GradeImportModule from "../../src/lib/import/grades";

const require = createRequire(import.meta.url);
const { toImportPreview, IMPORT_PREVIEW_LIMIT } = require(
  "../../src/lib/import/preview.ts"
) as typeof PreviewModule;

function acceptedRow(rowNumber: number): GradeImportModule.AcceptedImportRow {
  return {
    rowNumber,
    data: {
      studentId: `STU${rowNumber}`,
      courseCode: `CS${rowNumber}`,
      courseTitle: `Course ${rowNumber}`,
      credits: 3,
      academicYear: "2024/25",
      studyYear: 2,
      semester: "I",
      numericGrade: 85,
      letterGrade: "A",
      gradePoint: 4,
    },
  };
}

function rejectedRow(rowNumber: number): GradeImportModule.RejectedImportRow {
  return {
    rowNumber,
    data: { studentId: "", courseCode: `CS${rowNumber}` },
    issues: [{ field: "studentId", message: "Student ID is required." }],
  };
}

function resultWith(
  acceptedCount: number,
  rejectedCount: number
): GradeImportModule.ImportFileResult {
  return {
    ok: true,
    headerErrors: [],
    accepted: Array.from({ length: acceptedCount }, (_, index) =>
      acceptedRow(index + 2)
    ),
    rejected: Array.from({ length: rejectedCount }, (_, index) =>
      rejectedRow(index + 2)
    ),
    totalDataRows: acceptedCount + rejectedCount,
  };
}

test("caps previews while keeping full counts", () => {
  const preview = toImportPreview(resultWith(250, 180), 100);

  assert.equal(preview.acceptedCount, 250);
  assert.equal(preview.rejectedCount, 180);
  assert.equal(preview.totalDataRows, 430);
  assert.equal(preview.accepted.length, 100);
  assert.equal(preview.rejected.length, 100);
  assert.equal(preview.acceptedTruncated, true);
  assert.equal(preview.rejectedTruncated, true);
  assert.equal(preview.accepted[0].rowNumber, 2);
  assert.equal(preview.accepted[99].rowNumber, 101);
  // Distinct counts cover the full file, not just the returned preview rows.
  assert.equal(preview.acceptedStudentCount, 250);
  assert.equal(preview.acceptedCourseCount, 250);
  assert.equal(preview.acceptedTermCount, 1);
});

test("counts distinct students, courses, and terms across rows", () => {
  const rows: GradeImportModule.AcceptedImportRow[] = [
    {
      ...acceptedRow(2),
      data: {
        ...acceptedRow(2).data,
        studentId: "STU1",
        courseCode: "CS1",
      },
    },
    {
      ...acceptedRow(3),
      data: {
        ...acceptedRow(3).data,
        studentId: "STU2",
        courseCode: "CS2",
        semester: "II",
      },
    },
    {
      ...acceptedRow(4),
      data: {
        ...acceptedRow(4).data,
        studentId: "STU2",
        courseCode: "CS2",
        studyYear: 3,
      },
    },
  ];

  const preview = toImportPreview(
    {
      ok: true,
      headerErrors: [],
      accepted: rows,
      rejected: [],
      totalDataRows: rows.length,
    },
    100
  );

  assert.equal(preview.acceptedStudentCount, 2);
  assert.equal(preview.acceptedCourseCount, 2);
  assert.equal(preview.acceptedTermCount, 3);
});

test("does not mark previews as truncated below the limit", () => {
  const preview = toImportPreview(resultWith(3, 2), 100);

  assert.equal(preview.accepted.length, 3);
  assert.equal(preview.rejected.length, 2);
  assert.equal(preview.acceptedTruncated, false);
  assert.equal(preview.rejectedTruncated, false);
});

test("preserves structural header errors", () => {
  const preview = toImportPreview(
    {
      ok: false,
      headerErrors: ['Missing required column "gradePoint".'],
      accepted: [],
      rejected: [],
      totalDataRows: 0,
    },
    100
  );

  assert.equal(preview.ok, false);
  assert.deepEqual(preview.headerErrors, [
    'Missing required column "gradePoint".',
  ]);
  assert.equal(preview.acceptedCount, 0);
  assert.equal(preview.rejectedCount, 0);
});

test("supports a zero limit", () => {
  const preview = toImportPreview(resultWith(2, 1), 0);

  assert.equal(preview.accepted.length, 0);
  assert.equal(preview.rejected.length, 0);
  assert.equal(preview.acceptedTruncated, true);
  assert.equal(preview.rejectedTruncated, true);
});

test("uses a 100-row default limit", () => {
  assert.equal(IMPORT_PREVIEW_LIMIT, 100);
});
