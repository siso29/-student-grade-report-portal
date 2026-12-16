import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";

import type * as ExtractTextModule from "../../src/lib/pdf/extract-text";
import type * as SplitterModule from "../../src/lib/pdf/grade-report-splitter";

const require = createRequire(import.meta.url);
const {
  extractSinglePagePdf,
  extractTermMetadataFromPageText,
  matchRosterToGradePages,
  resolveSafeReportPath,
} = require(
  "../../src/lib/pdf/grade-report-splitter.ts"
) as typeof SplitterModule;
const { extractPdfPagesText } = require(
  "../../src/lib/pdf/extract-text.ts"
) as typeof ExtractTextModule;

async function buildSyntheticPdf(pageTexts: readonly string[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  for (const text of pageTexts) {
    const page = doc.addPage([600, 800]);
    const lines = text.split("\n");
    lines.forEach((line, index) => {
      page.drawText(line, {
        x: 50,
        y: 740 - index * 20,
        size: 12,
        font,
      });
    });
  }

  return doc.save();
}

test("matchRosterToGradePages matches exact IDs, verifies names, extracts terms, and preserves missing RMD15003", () => {
  const roster = [
    { studentId: "RMD15001", fullName: "ABEL TESFAYE BEKELE" },
    { studentId: "RMD1500", fullName: "DAWIT KEBEDE" },
    { studentId: "RMD15003", fullName: "ISAK SHEREFEDIN MOHAMMED" },
  ];

  const pages = [
    {
      pageNumber: 1,
      text: "Other Department Student\nID: RMD99999\nAcademic Year: 2025/2026\nSemester: II",
    },
    {
      pageNumber: 2,
      text: "Student Name: ABEL TESFAYE BEKELE\nID No: RMD15001\nAcademic Year: 2025/2026\nYear 4\nSemester: II",
    },
    {
      pageNumber: 3,
      text: "Student Name: DIFFERENT NAME\nID No: RMD1500\nAcademic Year: 2025/26\nSemester: 1st",
    },
  ];

  const result = matchRosterToGradePages(roster, pages);

  assert.equal(result.conflicts.length, 0);
  assert.equal(result.matched.length, 2);
  assert.deepEqual(result.unmatchedPages, [1]);
  assert.deepEqual(result.missing, [
    {
      studentId: "RMD15003",
      fullName: "ISAK SHEREFEDIN MOHAMMED",
      reason: "not_found_in_pdf",
    },
  ]);

  const abel = result.matched.find((m) => m.studentId === "RMD15001");
  assert.ok(abel);
  assert.equal(abel.pageNumber, 2);
  assert.equal(abel.nameMatched, true);
  assert.equal(abel.term.academicYear, "2025/2026");
  assert.equal(abel.term.studyYear, 4);
  assert.equal(abel.term.semester, "II");

  const shortId = result.matched.find((m) => m.studentId === "RMD1500");
  assert.ok(shortId);
  assert.equal(shortId.pageNumber, 3);
  assert.equal(shortId.nameMatched, false);
  assert.equal(shortId.term.semester, "I");
  assert.ok(result.warnings.some((w) => w.includes("RMD1500")));
});

test("matchRosterToGradePages detects duplicate student pages and multi-student shared pages", () => {
  const roster = [
    { studentId: "RMD15001", fullName: "ABEL TESFAYE" },
    { studentId: "RMD15002", fullName: "BETELHEM DAWIT" },
  ];

  const result = matchRosterToGradePages(roster, [
    { pageNumber: 1, text: "RMD15001 ABEL TESFAYE" },
    { pageNumber: 2, text: "RMD15001 RMD15002 shared page" },
  ]);

  assert.equal(result.conflicts.length, 2);
  assert.ok(
    result.conflicts.some((c) => c.reason === "multiple_students_on_page")
  );
  assert.ok(
    result.conflicts.some((c) => c.reason === "duplicate_student_pages")
  );
});

test("extractSinglePagePdf extracts strictly 1 page and preserves only that page text", async () => {
  const pdfBytes = await buildSyntheticPdf([
    "Page One - Other Student RMD99999",
    "Page Two - ABEL TESFAYE RMD15001\nAcademic Year: 2025/2026\nSemester: II",
    "Page Three - Other Student RMD88888",
  ]);

  const extracted = await extractSinglePagePdf(pdfBytes, 2);
  const loaded = await PDFDocument.load(extracted);
  assert.equal(loaded.getPageCount(), 1);

  const parsed = await extractPdfPagesText(extracted);
  assert.equal(parsed.totalPages, 1);
  assert.match(parsed.pages[0].text, /RMD15001/);
  assert.doesNotMatch(parsed.pages[0].text, /RMD99999/);
  assert.doesNotMatch(parsed.pages[0].text, /RMD88888/);

  await assert.rejects(() => extractSinglePagePdf(pdfBytes, 0), /Invalid page/);
  await assert.rejects(() => extractSinglePagePdf(pdfBytes, 4), /exceeds/);
});

test("extractTermMetadataFromPageText returns nulls when term labels are absent", () => {
  assert.deepEqual(extractTermMetadataFromPageText("Student Grade Report"), {
    academicYear: null,
    studyYear: null,
    semester: null,
  });
});

test("resolveSafeReportPath blocks path traversal", () => {
  const base = join(process.cwd(), "private-data", "reports");
  const valid = resolveSafeReportPath(base, "RMD15003");
  assert.equal(valid, join(base, "RMD15003.pdf"));

  assert.throws(() => resolveSafeReportPath(base, "../secret"), /Unsafe/);
  assert.throws(() => resolveSafeReportPath(base, "RMD/../../x"), /Unsafe/);
  assert.throws(() => resolveSafeReportPath(base, ".."), /Unsafe/);
});
