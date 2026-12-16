import test from "node:test";
import assert from "node:assert/strict";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";

import type * as CryptoModule from "../../src/lib/auth/crypto";
import type * as PipelineModule from "../../src/lib/pdf/pipeline";

const require = createRequire(import.meta.url);
const {
  PdfProcessingError,
  processGradePdfPipeline,
} = require("../../src/lib/pdf/pipeline.ts") as typeof PipelineModule;
const { verifyPassword } = require(
  "../../src/lib/auth/crypto.ts"
) as typeof CryptoModule;

async function buildSyntheticPdf(pageTexts: readonly string[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  for (const text of pageTexts) {
    const page = doc.addPage([600, 800]);
    text.split("\n").forEach((line, index) => {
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

function createInMemoryStore() {
  const rows = new Map<
    string,
    {
      id: string;
      studentId: string;
      fullName: string;
      passwordHash: string | null;
      mustChangePassword: boolean;
    }
  >();

  let nextId = 1;

  const store: PipelineModule.StudentProvisioningStore = {
    async findStudentsByIds(studentIds) {
      return studentIds
        .map((id) => rows.get(id))
        .filter((row): row is NonNullable<typeof row> => Boolean(row))
        .map((row) => ({
          id: row.id,
          studentId: row.studentId,
          passwordHash: row.passwordHash,
        }));
    },
    async createStudentWithPin(input) {
      rows.set(input.studentId, {
        id: `stu-${nextId++}`,
        studentId: input.studentId,
        fullName: input.fullName,
        passwordHash: input.passwordHash,
        mustChangePassword: true,
      });
    },
    async setStudentInitialPin(input) {
      for (const row of rows.values()) {
        if (row.id === input.id) {
          row.passwordHash = input.passwordHash;
          row.mustChangePassword = true;
        }
      }
    },
  };

  return { rows, store };
}

test("processGradePdfPipeline provisions new students idempotently, extracts 1-page PDFs, and preserves missing RMD15003", async () => {
  const workDir = mkdtempSync(join(tmpdir(), "pdf-pipeline-"));

  try {
    const rosterPdfPath = join(workDir, "roster.pdf");
    const reportPdfPath = join(workDir, "reports.pdf");
    const reportsDir = join(workDir, "reports");
    const initialPinsCsvPath = join(workDir, "initial-pins.csv");

    const rosterPdfBytes = await buildSyntheticPdf([
      [
        "SE Internship Payment 2019",
        "1   ABEL TESFAYE BEKELE        RMD15001   1500",
        "2   ISAK SHEREFEDIN MOHAMMED   RMD15003   1500",
      ].join("\n"),
    ]);

    const reportPdfBytes = await buildSyntheticPdf([
      "Unrelated Student RMD99999",
      "Student Name: ABEL TESFAYE BEKELE\nID: RMD15001\nAcademic Year: 2025/2026\nSemester: II",
    ]);

    writeFileSync(rosterPdfPath, rosterPdfBytes);
    writeFileSync(reportPdfPath, reportPdfBytes);

    const { rows, store } = createInMemoryStore();

    // Run 1: provisions both accounts and extracts only matched RMD15001.pdf.
    const first = await processGradePdfPipeline({
      rosterPdfPath,
      gradeReportPdfPath: reportPdfPath,
      reportsDir,
      initialPinsCsvPath,
      store,
    });

    assert.equal(first.roster.students.length, 2);
    assert.equal(first.matching.matched.length, 1);
    assert.equal(first.matching.missing.length, 1);
    assert.equal(first.matching.missing[0].studentId, "RMD15003");
    assert.equal(first.createdAccounts, 2);
    assert.equal(first.preservedExistingAccounts, 0);
    assert.equal(first.writtenReportsCount, 1);
    assert.equal(first.writtenPinsFilePath, initialPinsCsvPath);

    assert.equal(existsSync(join(reportsDir, "RMD15001.pdf")), true);
    assert.equal(existsSync(join(reportsDir, "RMD15003.pdf")), false);

    const extractedDoc = await PDFDocument.load(
      readFileSync(join(reportsDir, "RMD15001.pdf"))
    );
    assert.equal(extractedDoc.getPageCount(), 1);

    const firstPinsCsv = readFileSync(initialPinsCsvPath, "utf8");
    const abelPinLine = firstPinsCsv
      .split(/\r?\n/)
      .find((line) => line.startsWith("RMD15001,"));
    assert.ok(abelPinLine);
    const abelPin = abelPinLine.split(",")[2];
    const abelRecord = rows.get("RMD15001");
    assert.ok(abelRecord?.passwordHash);
    assert.equal(await verifyPassword(abelPin, abelRecord.passwordHash), true);

    const originalAbelHash = abelRecord.passwordHash;
    const originalIsakHash = rows.get("RMD15003")?.passwordHash;
    assert.ok(originalIsakHash);

    // Simulate ABEL having already changed password.
    abelRecord.mustChangePassword = false;

    // Run 2: idempotent re-run must NOT overwrite PINs, hashes, or initial-pins.csv.
    const second = await processGradePdfPipeline({
      rosterPdfPath,
      gradeReportPdfPath: reportPdfPath,
      reportsDir,
      initialPinsCsvPath,
      store,
    });

    assert.equal(second.createdAccounts, 0);
    assert.equal(second.credentialedExistingAccounts, 0);
    assert.equal(second.preservedExistingAccounts, 2);
    assert.equal(second.writtenPinsFilePath, null);
    assert.equal(rows.get("RMD15001")?.passwordHash, originalAbelHash);
    assert.equal(rows.get("RMD15001")?.mustChangePassword, false);
    assert.equal(rows.get("RMD15003")?.passwordHash, originalIsakHash);
    assert.equal(readFileSync(initialPinsCsvPath, "utf8"), firstPinsCsv);

    // Run 3: adding 1 new student provisions only that student into a sibling PIN file.
    const expandedRosterBytes = await buildSyntheticPdf([
      [
        "SE Internship Payment 2019",
        "1   ABEL TESFAYE BEKELE        RMD15001   1500",
        "2   ISAK SHEREFEDIN MOHAMMED   RMD15003   1500",
        "3   BETELHEM DAWIT             RMD15002   1500",
      ].join("\n"),
    ]);
    writeFileSync(rosterPdfPath, expandedRosterBytes);

    const third = await processGradePdfPipeline({
      rosterPdfPath,
      gradeReportPdfPath: reportPdfPath,
      reportsDir,
      initialPinsCsvPath,
      store,
    });

    assert.equal(third.createdAccounts, 1);
    assert.equal(third.preservedExistingAccounts, 2);
    assert.ok(third.writtenPinsFilePath);
    assert.notEqual(third.writtenPinsFilePath, initialPinsCsvPath);
    assert.equal(readFileSync(initialPinsCsvPath, "utf8"), firstPinsCsv);

    const newPinsCsv = readFileSync(third.writtenPinsFilePath, "utf8");
    assert.match(newPinsCsv, /RMD15002,/);
    assert.doesNotMatch(newPinsCsv, /RMD15001,/);
    assert.doesNotMatch(newPinsCsv, /RMD15003,/);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});

test("processGradePdfPipeline aborts before writing files when a page matches multiple students", async () => {
  const workDir = mkdtempSync(join(tmpdir(), "pdf-conflict-"));

  try {
    const rosterPdfPath = join(workDir, "roster.pdf");
    const reportPdfPath = join(workDir, "reports.pdf");
    const reportsDir = join(workDir, "reports");
    const initialPinsCsvPath = join(workDir, "initial-pins.csv");

    writeFileSync(
      rosterPdfPath,
      await buildSyntheticPdf([
        "1   ABEL TESFAYE   RMD15001\n2   BETELHEM DAWIT   RMD15002",
      ])
    );
    writeFileSync(
      reportPdfPath,
      await buildSyntheticPdf(["Shared page RMD15001 and RMD15002"])
    );

    const { rows, store } = createInMemoryStore();

    await assert.rejects(
      () =>
        processGradePdfPipeline({
          rosterPdfPath,
          gradeReportPdfPath: reportPdfPath,
          reportsDir,
          initialPinsCsvPath,
          store,
        }),
      PdfProcessingError
    );

    assert.equal(rows.size, 0);
    assert.equal(existsSync(reportsDir), false);
    assert.equal(existsSync(initialPinsCsvPath), false);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});

test("processGradePdfPipeline in dryRun mode performs zero DB, PIN, PDF, or manifest writes", async () => {
  const workDir = mkdtempSync(join(tmpdir(), "pdf-dry-run-"));

  try {
    const rosterPdfPath = join(
      workDir,
      "SE Internship Payment 2019  - Address 1.pdf"
    );
    const reportPdfPath = join(workDir, "StudentGradeRepor.pdf");
    const reportsDir = join(workDir, "reports");
    const initialPinsCsvPath = join(workDir, "initial-pins.csv");

    writeFileSync(
      rosterPdfPath,
      await buildSyntheticPdf([
        [
          "SE Internship Payment 2019",
          "1   ABEL TESFAYE BEKELE        RMD15001   1500",
          "2   ISAK SHEREFEDIN MOHAMMED   RMD15003   1500",
        ].join("\n"),
      ])
    );
    writeFileSync(
      reportPdfPath,
      await buildSyntheticPdf([
        "Other Student RMD99999",
        "Student Name: ABEL TESFAYE BEKELE\nID: RMD15001\nAcademic Year: 2025/2026\nSemester: II",
      ])
    );

    const forbiddenStore: PipelineModule.StudentProvisioningStore = {
      async findStudentsByIds() {
        throw new Error("dryRun must not query the database store");
      },
      async createStudentWithPin() {
        throw new Error("dryRun must not create student accounts");
      },
      async setStudentInitialPin() {
        throw new Error("dryRun must not set student PINs");
      },
    };

    const summary = await processGradePdfPipeline({
      rosterPdfPath,
      gradeReportPdfPath: reportPdfPath,
      reportsDir,
      initialPinsCsvPath,
      store: forbiddenStore,
      generatePin() {
        throw new Error("dryRun must not generate PINs");
      },
      async hashPin() {
        throw new Error("dryRun must not hash PINs");
      },
      dryRun: true,
    });

    assert.equal(summary.dryRun, true);
    assert.equal(summary.roster.students.length, 2);
    assert.equal(summary.matching.matched.length, 1);
    assert.equal(summary.matching.missing.length, 1);
    assert.equal(summary.matching.missing[0].studentId, "RMD15003");
    assert.equal(summary.createdAccounts, 0);
    assert.equal(summary.credentialedExistingAccounts, 0);
    assert.equal(summary.preservedExistingAccounts, 0);
    assert.equal(summary.writtenReportsCount, 0);
    assert.equal(summary.manifestPath, null);
    assert.equal(summary.writtenPinsFilePath, null);

    assert.equal(existsSync(reportsDir), false);
    assert.equal(existsSync(join(reportsDir, "manifest.json")), false);
    assert.equal(existsSync(join(reportsDir, "RMD15001.pdf")), false);
    assert.equal(existsSync(initialPinsCsvPath), false);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});
