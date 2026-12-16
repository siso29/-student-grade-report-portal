import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type * as GradeParserModule from "../../src/lib/pdf/grade-report-parser";
import type * as ReportAccessModule from "../../src/lib/pdf/report-access";
import type * as ReportHttpModule from "../../src/lib/pdf/report-http";
import type * as MobileGradeReportModule from "../../src/components/student/mobile-grade-report";

const require = createRequire(import.meta.url);

const {
  GradeReportParseError,
  parseStudentGradeReportPdf,
  parseStudentGradeReportText,
} = require(
  "../../src/lib/pdf/grade-report-parser.ts"
) as typeof GradeParserModule;

const { resolveStudentParsedReportFromStorage } = require(
  "../../src/lib/pdf/report-access.ts"
) as typeof ReportAccessModule;

const { buildStudentReportDetailsHttpResult } = require(
  "../../src/lib/pdf/report-http.ts"
) as typeof ReportHttpModule;

const { MobileGradeReport } = require(
  "../../src/components/student/mobile-grade-report.tsx"
) as typeof MobileGradeReportModule;

const SAMPLE_REPORT_TEXT = [
  "Regular",
  "Degree",
  "Admission Classification:",
  "Program:",
  "Major: Software Engineering",
  "Ac. Year:",
  "Semester:",
  "2025/2026",
  "II\tYear: 3",
  "DIRE DAWA UNIVERSITY",
  "Institute of Technology",
  "Grade Report",
  "Course Title Course Code Credit Number",
  "Grade",
  "Letter",
  "Grade",
  "Grade",
  "Point",
  "Advanced Programming SOEng3062 4 86 A 16",
  "System Programming SOEng3064 3 82 A- 11.25",
  "Total 7 27.25",
  "Summary Credit GP ANG ALG",
  "Previous Total 100 350 3.5 A-",
  "Semester Total 7 27.25 3.89 A",
  "Cumulative 107 377.25 3.53 A-",
  "Remark",
  "First Class With Great Distinction",
  "X First Class With Distinction",
  "First Class",
  "X Pass",
  "Student Name: Student ID:\tTEST STUDENT ONE RMD15001",
].join("\n");

test("parseStudentGradeReportText extracts verified fields and totals cleanly", () => {
  const parsed = parseStudentGradeReportText(SAMPLE_REPORT_TEXT, "rmd15001");

  assert.equal(parsed.studentId, "RMD15001");
  assert.equal(parsed.academicYear, "2025/2026");
  assert.equal(parsed.studyYear, 3);
  assert.equal(parsed.semester, "II");
  assert.equal(parsed.admissionClassification, "Regular");
  assert.equal(parsed.program, "Degree");
  assert.equal(parsed.major, "Software Engineering");
  assert.equal(parsed.courses.length, 2);
  assert.deepEqual(parsed.courses[0], {
    courseTitle: "Advanced Programming",
    courseCode: "SOEng3062",
    credit: 4,
    numericGrade: 86,
    letterGrade: "A",
    gradePoint: 16,
  });
  assert.deepEqual(parsed.total, { credit: 7, gradePoint: 27.25 });
  assert.deepEqual(parsed.summary.semesterTotal, {
    credit: 7,
    gradePoint: 27.25,
    ang: 3.89,
    alg: "A",
  });
  assert.deepEqual(parsed.remarks, ["First Class With Distinction", "Pass"]);
});

test("parseStudentGradeReportText fails closed on ID mismatch, ambiguous totals, and malformed input", async () => {
  // Cross-student ID mismatch must throw
  assert.throws(
    () => parseStudentGradeReportText(SAMPLE_REPORT_TEXT, "RMD15002"),
    GradeReportParseError
  );

  // Ambiguous / mismatched total row must throw rather than guessing
  const mismatchedTotals = SAMPLE_REPORT_TEXT.replace(
    "Total 7 27.25",
    "Total 10 27.25"
  );
  assert.throws(
    () => parseStudentGradeReportText(mismatchedTotals, "RMD15001"),
    GradeReportParseError
  );

  // Malformed course row must throw
  const malformedCourse = SAMPLE_REPORT_TEXT.replace(
    "Advanced Programming SOEng3062 4 86 A 16",
    "Advanced Programming ???"
  );
  assert.throws(
    () => parseStudentGradeReportText(malformedCourse, "RMD15001"),
    GradeReportParseError
  );

  // Non-PDF bytes must fail closed
  await assert.rejects(
    () =>
      parseStudentGradeReportPdf(
        new Uint8Array(Buffer.from("<html>not pdf</html>")),
        "RMD15001"
      ),
    GradeReportParseError
  );
});

test("resolveStudentParsedReportFromStorage and details HTTP mapper enforce student-only auth and missing-report rules", async () => {
  let storageReads = 0;
  const fakeStorage = {
    async readManifest() {
      storageReads += 1;
      return {
        processedAt: "2026-12-16T09:00:00.000Z",
        rosterPdfName: "roster.pdf",
        gradeReportPdfName: "reports.pdf",
        totalRosterStudents: 2,
        matchedCount: 1,
        missingCount: 1,
        sourceTotalPages: 98,
        entries: [
          {
            studentId: "RMD15001",
            fullName: "TEST STUDENT ONE",
            hasReport: true,
            reportFileName: "RMD15001.pdf",
            pageNumber: 1,
            nameMatched: true,
            academicYear: "2025/2026",
            studyYear: 3,
            semester: "II" as const,
          },
          {
            studentId: "RMD15003",
            fullName: "ISAK SHEREFEDIN MOHAMMED",
            hasReport: false,
            reportFileName: null,
            pageNumber: null,
            nameMatched: false,
            academicYear: "2025/2026",
            studyYear: 3,
            semester: "II" as const,
          },
        ],
      };
    },
    async reportExists(id: string) {
      storageReads += 1;
      return id.toUpperCase() === "RMD15001";
    },
    async readReportPdf(id: string) {
      storageReads += 1;
      if (id.toUpperCase() === "RMD15001") {
        return new Uint8Array(Buffer.from("%PDF-1.4\n%ok\n"));
      }
      return null;
    },
  };

  // Unauthenticated & password-change-required never touch storage
  const unauthOutcome = await resolveStudentParsedReportFromStorage(
    null,
    fakeStorage
  );
  assert.equal(unauthOutcome.status, "unauthenticated");
  const pwOutcome = await resolveStudentParsedReportFromStorage(
    { studentId: "RMD15001", mustChangePassword: true, isActive: true },
    fakeStorage
  );
  assert.equal(pwOutcome.status, "password_change_required");
  assert.equal(storageReads, 0);

  assert.equal(buildStudentReportDetailsHttpResult(unauthOutcome).status, 401);
  assert.equal(buildStudentReportDetailsHttpResult(pwOutcome).status, 403);

  // RMD15003 missing report returns 404 "Grades not yet available."
  const missingOutcome = await resolveStudentParsedReportFromStorage(
    { studentId: "RMD15003", mustChangePassword: false, isActive: true },
    fakeStorage
  );
  assert.equal(missingOutcome.status, "unavailable");
  const missingHttp = buildStudentReportDetailsHttpResult(missingOutcome);
  assert.equal(missingHttp.status, 404);
  if (missingHttp.status === 404) {
    assert.equal(missingHttp.body.error, "Grades not yet available.");
  }
  assert.equal(missingHttp.headers["Cache-Control"], "no-store, private");

  // Cross-student PDF content mismatch fails closed (422) without returning another student's grades
  const mismatchOutcome = await resolveStudentParsedReportFromStorage(
    { studentId: "RMD15001", mustChangePassword: false, isActive: true },
    fakeStorage,
    async () => {
      throw new GradeReportParseError("Grade report student identifier mismatch.");
    }
  );
  assert.equal(mismatchOutcome.status, "parse_error");
  assert.equal(buildStudentReportDetailsHttpResult(mismatchOutcome).status, 422);

  // Valid authenticated student gets 200 with private/no-store headers
  const expectedReport = parseStudentGradeReportText(
    SAMPLE_REPORT_TEXT,
    "RMD15001"
  );
  const okOutcome = await resolveStudentParsedReportFromStorage(
    { studentId: "RMD15001", mustChangePassword: false, isActive: true },
    fakeStorage,
    async () => expectedReport
  );
  assert.equal(okOutcome.status, "available");
  const okHttp = buildStudentReportDetailsHttpResult(okOutcome);
  assert.equal(okHttp.status, 200);
  assert.equal(okHttp.headers["Cache-Control"], "no-store, private");
  assert.equal(okHttp.headers.Vary, "Cookie");
  if (okHttp.status === 200) {
    assert.equal(okHttp.body.report.courses.length, 2);
  }
});

test("MobileGradeReport renders responsive grade table, summary, remarks, and Download Original PDF button", () => {
  const report = parseStudentGradeReportText(SAMPLE_REPORT_TEXT, "RMD15001");
  const html = renderToStaticMarkup(
    React.createElement(MobileGradeReport, { initialReport: report })
  );

  assert.match(html, /md:hidden/);
  assert.match(html, /2025\/2026/);
  assert.match(html, /Year 3 · Sem II/);
  assert.match(html, /Advanced Programming/);
  assert.match(html, /SOEng3062/);
  assert.match(html, /Official Summary/);
  assert.match(html, /Semester Total/);
  assert.match(html, /Cumulative/);
  assert.match(html, /First Class With Distinction/);
  assert.match(html, /Pass/);
  assert.match(html, /href="\/api\/student\/report\?download=1"/);
  assert.match(html, /Download Original PDF/);
  assert.ok(!html.includes("supabase"));
  assert.ok(!html.includes("r2.cloudflarestorage"));
});

test("extractPdfPagesText lazily installs a DOMMatrix fallback when globalThis.DOMMatrix is absent", async () => {
  const { PDFDocument } = require("pdf-lib") as typeof import("pdf-lib");
  const { extractPdfPagesText } = require(
    "../../src/lib/pdf/extract-text.ts"
  ) as typeof import("../../src/lib/pdf/extract-text");

  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  page.drawText("Grade Report Sample", { x: 40, y: 200 });
  const pdfBytes = await doc.save();

  const g = globalThis as { DOMMatrix?: unknown };
  const originalDomMatrix = g.DOMMatrix;
  delete g.DOMMatrix;

  try {
    const extracted = await extractPdfPagesText(pdfBytes);
    assert.equal(extracted.totalPages, 1);
    assert.match(extracted.pages[0]?.text ?? "", /Grade Report Sample/);
    assert.equal(typeof g.DOMMatrix, "function");
  } finally {
    if (originalDomMatrix === undefined) {
      delete g.DOMMatrix;
    } else {
      g.DOMMatrix = originalDomMatrix;
    }
  }
});
