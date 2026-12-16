import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument } from "pdf-lib";

import type * as ReportAccessModule from "../../src/lib/pdf/report-access";

const require = createRequire(import.meta.url);
const {
  buildSafePdfDownloadFilename,
  getStudentReportMetadata,
  resolveStudentReportAccess,
} = require("../../src/lib/pdf/report-access.ts") as typeof ReportAccessModule;

async function createOnePagePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage([600, 800]);
  return doc.save();
}

test("resolveStudentReportAccess blocks unauthenticated, inactive, and password-change-pending students", async () => {
  const reportsDir = mkdtempSync(join(tmpdir(), "report-access-auth-"));

  try {
    writeFileSync(join(reportsDir, "RMD15001.pdf"), await createOnePagePdf());

    assert.equal(resolveStudentReportAccess(null, reportsDir).status, "unauthenticated");

    assert.equal(
      resolveStudentReportAccess(
        { studentId: "RMD15001", mustChangePassword: false, isActive: false },
        reportsDir
      ).status,
      "unauthenticated"
    );

    assert.equal(
      resolveStudentReportAccess(
        { studentId: "RMD15001", mustChangePassword: true, isActive: true },
        reportsDir
      ).status,
      "password_change_required"
    );
  } finally {
    rmSync(reportsDir, { recursive: true, force: true });
  }
});

test("resolveStudentReportAccess serves only the authenticated student's PDF and returns unavailable for RMD15003", async () => {
  const reportsDir = mkdtempSync(join(tmpdir(), "report-access-ok-"));

  try {
    const pdfBytes = await createOnePagePdf();
    writeFileSync(join(reportsDir, "RMD15001.pdf"), pdfBytes);
    writeFileSync(
      join(reportsDir, "manifest.json"),
      JSON.stringify({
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
            fullName: "ABEL TESFAYE",
            hasReport: true,
            reportFileName: "RMD15001.pdf",
            pageNumber: 5,
            nameMatched: true,
            academicYear: "2025/2026",
            studyYear: 4,
            semester: "II",
          },
          {
            studentId: "RMD15003",
            fullName: "ISAK SHEREFEDIN MOHAMMED",
            hasReport: false,
            reportFileName: null,
            pageNumber: null,
            nameMatched: false,
            academicYear: null,
            studyYear: null,
            semester: null,
          },
        ],
      })
    );

    const allowed = resolveStudentReportAccess(
      { studentId: "RMD15001", mustChangePassword: false, isActive: true },
      reportsDir
    );
    assert.equal(allowed.status, "available");
    if (allowed.status === "available") {
      assert.equal(allowed.metadata.hasReport, true);
      assert.equal(allowed.metadata.academicYear, "2025/2026");
      assert.equal(allowed.metadata.semester, "II");
      assert.equal(allowed.downloadFilename, "RMD15001-grade-report-2025-2026-sem-II.pdf");
      const loaded = await PDFDocument.load(allowed.pdfBytes);
      assert.equal(loaded.getPageCount(), 1);
    }

    const missing = resolveStudentReportAccess(
      { studentId: "RMD15003", mustChangePassword: false, isActive: true },
      reportsDir
    );
    assert.equal(missing.status, "unavailable");
    if (missing.status === "unavailable") {
      assert.equal(missing.metadata.hasReport, false);
    }

    // Even if a stale file existed for RMD15003, manifest hasReport: false keeps it unavailable.
    writeFileSync(join(reportsDir, "RMD15003.pdf"), pdfBytes);
    assert.equal(
      resolveStudentReportAccess(
        { studentId: "RMD15003", mustChangePassword: false, isActive: true },
        reportsDir
      ).status,
      "unavailable"
    );
    assert.equal(
      getStudentReportMetadata(
        { studentId: "RMD15003", mustChangePassword: false, isActive: true },
        reportsDir
      ).hasReport,
      false
    );
  } finally {
    rmSync(reportsDir, { recursive: true, force: true });
  }
});

test("resolveStudentReportAccess rejects non-PDF files and traversal IDs", async () => {
  const reportsDir = mkdtempSync(join(tmpdir(), "report-access-bad-"));

  try {
    writeFileSync(join(reportsDir, "RMD15002.pdf"), "not a real pdf");

    assert.equal(
      resolveStudentReportAccess(
        { studentId: "RMD15002", mustChangePassword: false, isActive: true },
        reportsDir
      ).status,
      "unavailable"
    );

    assert.equal(
      resolveStudentReportAccess(
        { studentId: "../RMD15001", mustChangePassword: false, isActive: true },
        reportsDir
      ).status,
      "unavailable"
    );

    assert.equal(
      buildSafePdfDownloadFilename("rmd15001", "2025/2026", "I"),
      "RMD15001-grade-report-2025-2026-sem-I.pdf"
    );
  } finally {
    rmSync(reportsDir, { recursive: true, force: true });
  }
});
