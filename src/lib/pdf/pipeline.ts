import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";

import { hashPassword } from "@/lib/auth/crypto";
import {
  generateTemporaryPin,
  writeProtectedInitialPinsCsv,
  type InitialPinRecord,
} from "@/lib/auth/pin";
import {
  extractPdfPagesText,
  type ExtractedPdfPages,
} from "@/lib/pdf/extract-text";
import {
  extractSinglePagePdf,
  matchRosterToGradePages,
  resolveSafeReportPath,
  type ExtractedTermInfo,
  type GradeReportMatchResult,
} from "@/lib/pdf/grade-report-splitter";
import { parseRosterPages, type RosterParseResult } from "@/lib/pdf/roster";

export interface ExistingStudentCredentialRow {
  readonly id: string;
  readonly studentId: string;
  readonly passwordHash: string | null;
}

export interface StudentProvisioningStore {
  findStudentsByIds(
    studentIds: readonly string[]
  ): Promise<readonly ExistingStudentCredentialRow[]>;
  createStudentWithPin(input: {
    readonly studentId: string;
    readonly fullName: string;
    readonly passwordHash: string;
  }): Promise<void>;
  setStudentInitialPin(input: {
    readonly id: string;
    readonly passwordHash: string;
  }): Promise<void>;
}

export interface PdfManifestEntry {
  readonly studentId: string;
  readonly fullName: string;
  readonly hasReport: boolean;
  readonly reportFileName: string | null;
  readonly pageNumber: number | null;
  readonly nameMatched: boolean;
  readonly academicYear: string | null;
  readonly studyYear: number | null;
  readonly semester: "I" | "II" | null;
}

export interface PdfManifest {
  readonly processedAt: string;
  readonly rosterPdfName: string;
  readonly gradeReportPdfName: string;
  readonly totalRosterStudents: number;
  readonly matchedCount: number;
  readonly missingCount: number;
  readonly sourceTotalPages: number;
  readonly entries: readonly PdfManifestEntry[];
}

export interface ProcessGradePdfsOptions {
  readonly rosterPdfPath: string;
  readonly gradeReportPdfPath: string;
  readonly reportsDir: string;
  readonly initialPinsCsvPath: string;
  readonly store: StudentProvisioningStore;
  readonly extractPages?: (pdfBytes: Uint8Array) => Promise<ExtractedPdfPages>;
  readonly hashPin?: (pin: string) => Promise<string>;
  readonly generatePin?: (studentId: string) => string;
  readonly dryRun?: boolean;
}

export interface ProcessGradePdfsSummary {
  readonly dryRun: boolean;
  readonly roster: RosterParseResult;
  readonly matching: GradeReportMatchResult;
  readonly createdAccounts: number;
  readonly credentialedExistingAccounts: number;
  readonly preservedExistingAccounts: number;
  readonly writtenReportsCount: number;
  readonly manifestPath: string | null;
  readonly writtenPinsFilePath: string | null;
}

export class PdfProcessingError extends Error {
  readonly details: readonly string[];

  constructor(message: string, details: readonly string[] = []) {
    super(message);
    this.name = "PdfProcessingError";
    this.details = details;
  }
}

function writeRestrictedFile(filePath: string, data: Uint8Array | string): void {
  writeFileSync(filePath, data, { mode: 0o600 });
  try {
    chmodSync(filePath, 0o600);
  } catch {
    // Best-effort on platforms with ACLs where chmod mode bits are limited.
  }
}

function buildManifestEntries(
  roster: RosterParseResult,
  matching: GradeReportMatchResult
): PdfManifestEntry[] {
  const matchById = new Map(
    matching.matched.map((item) => [item.studentId, item])
  );

  return roster.students.map((student) => {
    const match = matchById.get(student.studentId);
    if (!match) {
      return {
        studentId: student.studentId,
        fullName: student.fullName,
        hasReport: false,
        reportFileName: null,
        pageNumber: null,
        nameMatched: false,
        academicYear: null,
        studyYear: null,
        semester: null,
      };
    }

    const term: ExtractedTermInfo = match.term;
    return {
      studentId: student.studentId,
      fullName: student.fullName,
      hasReport: true,
      reportFileName: `${student.studentId}.pdf`,
      pageNumber: match.pageNumber,
      nameMatched: match.nameMatched,
      academicYear: term.academicYear,
      studyYear: term.studyYear,
      semester: term.semester,
    };
  });
}

/**
 * Idempotently processes the roster PDF and multi-page department grade report
 * PDF:
 * - Validates every student ID/name and page match before writing anything.
 * - Extracts 1-page PDFs into `reportsDir` (outside `public/`), verifying each
 *   extracted PDF has strictly 1 page.
 * - Preserves existing student credentials (never regenerates PINs or resets
 *   passwords for existing accounts).
 * - Generates random temporary PINs only for genuinely new/uncredentialed
 *   students and writes them to `initialPinsCsvPath` without overwriting any
 *   existing PIN file.
 */
export async function processGradePdfPipeline(
  options: ProcessGradePdfsOptions
): Promise<ProcessGradePdfsSummary> {
  if (!existsSync(options.rosterPdfPath)) {
    throw new PdfProcessingError(
      `Roster PDF not found at ${options.rosterPdfPath}.`
    );
  }

  if (!existsSync(options.gradeReportPdfPath)) {
    throw new PdfProcessingError(
      `Grade report PDF not found at ${options.gradeReportPdfPath}.`
    );
  }

  const extractPages = options.extractPages ?? extractPdfPagesText;
  const hashPin = options.hashPin ?? hashPassword;
  const generatePin = options.generatePin ?? generateTemporaryPin;
  const dryRun = options.dryRun ?? false;

  const rosterBytes = readFileSync(options.rosterPdfPath);
  const reportBytes = readFileSync(options.gradeReportPdfPath);

  const [rosterExtracted, reportExtracted] = await Promise.all([
    extractPages(rosterBytes),
    extractPages(reportBytes),
  ]);

  const roster = parseRosterPages(rosterExtracted.pages);

  if (roster.students.length === 0) {
    throw new PdfProcessingError(
      "No student records could be parsed from the roster PDF.",
      roster.issues.map((issue) => `Page ${issue.pageNumber}: ${issue.message}`)
    );
  }

  if (roster.issues.length > 0) {
    throw new PdfProcessingError(
      "Roster PDF contained unparseable student rows; aborting so no partial roster is provisioned.",
      roster.issues.map(
        (issue) => `Page ${issue.pageNumber}: ${issue.message} (${issue.line})`
      )
    );
  }

  const conflictingDuplicates = roster.duplicates.filter(
    (dup) => dup.names.length > 1
  );
  if (conflictingDuplicates.length > 0) {
    throw new PdfProcessingError(
      "Roster PDF contains duplicate student IDs with conflicting names.",
      conflictingDuplicates.map(
        (dup) =>
          `${dup.studentId}: ${dup.names.join(" / ")} (pages ${dup.pageNumbers.join(", ")})`
      )
    );
  }

  const matching = matchRosterToGradePages(
    roster.students,
    reportExtracted.pages
  );

  if (matching.conflicts.length > 0) {
    throw new PdfProcessingError(
      "Grade report PDF matching detected conflicts; aborting before writing student PDFs.",
      matching.conflicts.map((conflict) => conflict.message)
    );
  }

  // Extract and 1-page-verify every matched student PDF in memory before writing.
  const extractedPdfBuffers = new Map<string, Uint8Array>();
  for (const match of matching.matched) {
    const singlePageBytes = await extractSinglePagePdf(
      reportBytes,
      match.pageNumber
    );
    extractedPdfBuffers.set(match.studentId, singlePageBytes);
  }

  if (dryRun) {
    return {
      dryRun: true,
      roster,
      matching,
      createdAccounts: 0,
      credentialedExistingAccounts: 0,
      preservedExistingAccounts: 0,
      writtenReportsCount: 0,
      manifestPath: null,
      writtenPinsFilePath: null,
    };
  }

  mkdirSync(options.reportsDir, { recursive: true, mode: 0o700 });

  for (const [studentId, bytes] of extractedPdfBuffers.entries()) {
    const targetReportPath = resolveSafeReportPath(options.reportsDir, studentId);
    writeRestrictedFile(targetReportPath, bytes);
  }

  // Ensure missing students (such as RMD15003) never retain a stale PDF.
  for (const missingStudent of matching.missing) {
    const candidate = resolveSafeReportPath(
      options.reportsDir,
      missingStudent.studentId
    );
    if (existsSync(candidate)) {
      unlinkSync(candidate);
    }
  }

  const manifest: PdfManifest = {
    processedAt: new Date().toISOString(),
    rosterPdfName: basename(options.rosterPdfPath),
    gradeReportPdfName: basename(options.gradeReportPdfPath),
    totalRosterStudents: roster.students.length,
    matchedCount: matching.matched.length,
    missingCount: matching.missing.length,
    sourceTotalPages: matching.totalPages,
    entries: buildManifestEntries(roster, matching),
  };

  const manifestPath = join(options.reportsDir, "manifest.json");
  writeRestrictedFile(manifestPath, JSON.stringify(manifest, null, 2));

  const existingRows = await options.store.findStudentsByIds(
    roster.students.map((student) => student.studentId)
  );
  const existingById = new Map(
    existingRows.map((row) => [row.studentId.toUpperCase(), row])
  );

  const newlyProvisionedPins: InitialPinRecord[] = [];
  let createdAccounts = 0;
  let credentialedExistingAccounts = 0;
  let preservedExistingAccounts = 0;

  for (const student of roster.students) {
    const existing = existingById.get(student.studentId);

    if (existing && existing.passwordHash) {
      // Idempotency guarantee: preserve existing credentials and account state.
      preservedExistingAccounts += 1;
      continue;
    }

    const temporaryPin = generatePin(student.studentId);
    const passwordHash = await hashPin(temporaryPin);

    if (existing) {
      await options.store.setStudentInitialPin({
        id: existing.id,
        passwordHash,
      });
      credentialedExistingAccounts += 1;
    } else {
      await options.store.createStudentWithPin({
        studentId: student.studentId,
        fullName: student.fullName,
        passwordHash,
      });
      createdAccounts += 1;
    }

    newlyProvisionedPins.push({
      studentId: student.studentId,
      fullName: student.fullName,
      temporaryPin,
    });
  }

  const writtenPinsFilePath = writeProtectedInitialPinsCsv(
    options.initialPinsCsvPath,
    newlyProvisionedPins
  );

  return {
    dryRun: false,
    roster,
    matching,
    createdAccounts,
    credentialedExistingAccounts,
    preservedExistingAccounts,
    writtenReportsCount: extractedPdfBuffers.size,
    manifestPath,
    writtenPinsFilePath,
  };
}
