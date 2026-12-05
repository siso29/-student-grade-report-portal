import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type * as GradeImportModule from "../../src/lib/import/grades";

const require = createRequire(import.meta.url);
const {
  parseGradeImportCsv,
  IMPORT_COLUMN_KEYS,
  MAX_IMPORT_DATA_ROWS,
} = require("../../src/lib/import/grades.ts") as typeof GradeImportModule;

const HEADER =
  "studentId,courseCode,courseTitle,credits,academicYear,studyYear,semester,numericGrade,letterGrade,gradePoint";

function row(overrides: Partial<Record<string, string>> = {}): string {
  const values: Record<string, string> = {
    studentId: "RMD15003",
    courseCode: "CS101",
    courseTitle: "Introduction to Computing",
    credits: "3",
    academicYear: "2024/25",
    studyYear: "2",
    semester: "I",
    numericGrade: "85",
    letterGrade: "A",
    gradePoint: "4.00",
    ...overrides,
  };

  return IMPORT_COLUMN_KEYS.map((key) => values[key]).join(",");
}

test("parses a valid CSV row with quoted commas", () => {
  const csv = `${HEADER}\r\nRMD15003,CS101,"Intro, to CS",3,2024/25,2,I,85,A,4.00\r\n`;

  const result = parseGradeImportCsv(csv);

  assert.equal(result.ok, true);
  assert.deepEqual(result.headerErrors, []);
  assert.equal(result.totalDataRows, 1);
  assert.equal(result.rejected.length, 0);
  assert.equal(result.accepted.length, 1);
  assert.deepEqual(result.accepted[0].data, {
    studentId: "RMD15003",
    courseCode: "CS101",
    courseTitle: "Intro, to CS",
    credits: 3,
    academicYear: "2024/25",
    studyYear: 2,
    semester: "I",
    numericGrade: 85,
    letterGrade: "A",
    gradePoint: 4,
  });
  assert.equal(result.accepted[0].rowNumber, 2);
});

test("accepts spaced headers, BOM, CRLF, normalized semester and year", () => {
  const csv =
    "\uFEFFStudent ID,Course Code,Course Title,Credits,Academic Year,Study Year,Semester,Numeric Grade,Letter Grade,Grade Point\r\n" +
    'RMD15003,CS101,"Intro ""CS""",3,2024-25,2,ii,85,a,4.0\r\n';

  const result = parseGradeImportCsv(csv);

  assert.equal(result.ok, true);
  assert.equal(result.accepted.length, 1);

  const data = result.accepted[0].data;
  assert.equal(data.courseTitle, 'Intro "CS"');
  assert.equal(data.academicYear, "2024/25");
  assert.equal(data.semester, "II");
  assert.equal(data.letterGrade, "A");
  assert.equal(data.gradePoint, 4);
});

test("reports missing required columns and returns no rows", () => {
  const result = parseGradeImportCsv(
    "studentId,courseCode\nRMD15003,CS101\n"
  );

  assert.equal(result.ok, false);
  assert.equal(result.accepted.length, 0);
  assert.equal(result.rejected.length, 0);
  assert.ok(
    result.headerErrors.some((error) => error.includes('"courseTitle"'))
  );
  assert.ok(
    result.headerErrors.some((error) => error.includes('"gradePoint"'))
  );
});

test("reports duplicate header columns", () => {
  const result = parseGradeImportCsv(
    `${HEADER},studentId\n${row()},RMD15003\n`
  );

  assert.equal(result.ok, false);
  assert.ok(
    result.headerErrors.some((error) =>
      error.includes('Duplicate column "studentId"')
    )
  );
});

test("rejects an unclosed quoted field", () => {
  const result = parseGradeImportCsv(`${HEADER}\nRMD15003,CS101,"unclosed\n`);

  assert.equal(result.ok, false);
  assert.equal(result.headerErrors[0], "Unclosed quoted field in the CSV file.");
});

test("collects per-field validation issues for a bad row", () => {
  const csv = `${HEADER}\n${row({
    studentId: "",
    courseCode: "CS#101",
    credits: "0",
    semester: "III",
    numericGrade: "101",
    letterGrade: "Z",
    gradePoint: "abc",
  })}\n`;

  const result = parseGradeImportCsv(csv);

  assert.equal(result.ok, true);
  assert.equal(result.accepted.length, 0);
  assert.equal(result.rejected.length, 1);

  const failed = result.rejected[0];
  assert.equal(failed.rowNumber, 2);

  const fields = new Set(failed.issues.map((issue) => issue.field));
  assert.ok(fields.has("studentId"));
  assert.ok(fields.has("courseCode"));
  assert.ok(fields.has("credits"));
  assert.ok(fields.has("semester"));
  assert.ok(fields.has("numericGrade"));
  assert.ok(fields.has("letterGrade"));
  assert.ok(fields.has("gradePoint"));
});

test("rejects a duplicate student/course/term row", () => {
  const csv = `${HEADER}\n${row()}\n${row()}\n`;

  const result = parseGradeImportCsv(csv);

  assert.equal(result.ok, true);
  assert.equal(result.accepted.length, 1);
  assert.equal(result.rejected.length, 1);
  assert.equal(result.rejected[0].rowNumber, 3);
  assert.equal(result.rejected[0].issues[0].field, null);
  assert.ok(result.rejected[0].issues[0].message.includes("Duplicate row"));
});

test("rejects a row whose column count differs from the header", () => {
  const csv = `${HEADER}\nRMD15003,CS101,Title,3,2024/25,2,I,85,A\n`;

  const result = parseGradeImportCsv(csv);

  assert.equal(result.ok, true);
  assert.equal(result.accepted.length, 0);
  assert.equal(result.rejected.length, 1);
  assert.equal(result.rejected[0].issues[0].field, null);
  assert.ok(result.rejected[0].issues[0].message.includes("9 columns"));
});

test("skips blank lines in the file", () => {
  const csv = `${HEADER}\n\n${row()}\n\n`;

  const result = parseGradeImportCsv(csv);

  assert.equal(result.ok, true);
  assert.equal(result.totalDataRows, 1);
  assert.equal(result.accepted.length, 1);
});

test("rejects files that exceed the row limit", () => {
  const lines = [HEADER];
  for (let index = 0; index <= MAX_IMPORT_DATA_ROWS; index += 1) {
    lines.push(row({ courseCode: `CS${index}` }));
  }

  const result = parseGradeImportCsv(lines.join("\n"));

  assert.equal(result.ok, false);
  assert.equal(result.accepted.length, 0);
  assert.equal(result.rejected.length, 0);
  assert.ok(result.headerErrors[0].includes("maximum"));
});

test("reports an empty file", () => {
  for (const input of ["", "   \n  \r\n"]) {
    const result = parseGradeImportCsv(input);
    assert.equal(result.ok, false);
    assert.equal(result.headerErrors[0], "The file is empty.");
  }
});
