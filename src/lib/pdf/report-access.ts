import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  parseStudentGradeReportPdf,
  type ParsedStudentGradeReport,
} from "@/lib/pdf/grade-report-parser";
import { resolveSafeReportPath } from "@/lib/pdf/grade-report-splitter";
import type { PdfManifest, PdfManifestEntry } from "@/lib/pdf/pipeline";
import {
  isValidPdfBytes,
  parseReportManifestJson,
  type ReportStorage,
} from "@/lib/pdf/report-storage";
import { normalizeStudentId } from "@/lib/pdf/roster";

export interface StudentReportIdentity {
  readonly studentId: string;
  readonly mustChangePassword: boolean;
  readonly isActive: boolean;
}

export interface StudentReportMetadata {
  readonly hasReport: boolean;
  readonly academicYear: string | null;
  readonly studyYear: number | null;
  readonly semester: "I" | "II" | null;
}

export type StudentReportAccessOutcome =
  | { readonly status: "unauthenticated" }
  | { readonly status: "password_change_required" }
  | {
      readonly status: "unavailable";
      readonly metadata: StudentReportMetadata;
    }
  | {
      readonly status: "available";
      readonly pdfBytes: Uint8Array;
      readonly downloadFilename: string;
      readonly metadata: StudentReportMetadata;
    };

const EMPTY_METADATA: StudentReportMetadata = {
  hasReport: false,
  academicYear: null,
  studyYear: null,
  semester: null,
};

/**
 * Resolves the private directory containing per-student single-page PDFs
 * outside `public/`.
 */
export function getPrivateReportsDir(cwd: string = process.cwd()): string {
  return join(cwd, "private-data", "reports");
}

/**
 * Safely parses `private-data/reports/manifest.json` if present.
 */
export function readReportManifest(reportsDir: string): PdfManifest | null {
  const manifestPath = join(reportsDir, "manifest.json");
  if (!existsSync(manifestPath)) {
    return null;
  }

  return parseReportManifestJson(readFileSync(manifestPath, "utf8"));
}

function findManifestEntry(
  manifest: PdfManifest | null,
  studentId: string
): PdfManifestEntry | null {
  if (!manifest) {
    return null;
  }

  const normalized = normalizeStudentId(studentId);
  return (
    manifest.entries.find(
      (entry) => normalizeStudentId(entry.studentId) === normalized
    ) ?? null
  );
}

/**
 * Builds a clean ASCII filename for downloading an authenticated student's
 * grade report PDF.
 */
export function buildSafePdfDownloadFilename(
  studentId: string,
  academicYear?: string | null,
  semester?: "I" | "II" | null
): string {
  const safeId = normalizeStudentId(studentId).replace(/[^A-Za-z0-9._-]/g, "");
  const parts = [safeId || "student", "grade-report"];

  if (academicYear) {
    const safeYear = academicYear.replace(/[^0-9]/g, "-").replace(/^-+|-+$/g, "");
    if (safeYear) {
      parts.push(safeYear);
    }
  }

  if (semester) {
    parts.push(`sem-${semester}`);
  }

  return `${parts.join("-")}.pdf`;
}

/**
 * Returns report metadata for the authenticated student without reading PDF
 * bytes.
 */
export function getStudentReportMetadata(
  student: StudentReportIdentity | null,
  reportsDir: string = getPrivateReportsDir()
): StudentReportMetadata {
  if (!student || !student.isActive || student.mustChangePassword) {
    return EMPTY_METADATA;
  }

  const manifest = readReportManifest(reportsDir);
  const entry = findManifestEntry(manifest, student.studentId);

  let reportPath: string;
  try {
    reportPath = resolveSafeReportPath(reportsDir, student.studentId);
  } catch {
    return EMPTY_METADATA;
  }

  const fileExists = existsSync(reportPath);
  const manifestAllows = entry ? entry.hasReport : true;
  const hasReport = fileExists && manifestAllows;

  return {
    hasReport,
    academicYear: entry?.academicYear ?? null,
    studyYear: entry?.studyYear ?? null,
    semester: entry?.semester ?? null,
  };
}

/**
 * Resolves and reads only the authenticated student's own single-page PDF.
 */
export function resolveStudentReportAccess(
  student: StudentReportIdentity | null,
  reportsDir: string = getPrivateReportsDir()
): StudentReportAccessOutcome {
  if (!student || !student.isActive) {
    return { status: "unauthenticated" };
  }

  if (student.mustChangePassword) {
    return { status: "password_change_required" };
  }

  const manifest = readReportManifest(reportsDir);
  const entry = findManifestEntry(manifest, student.studentId);

  const metadata: StudentReportMetadata = {
    hasReport: false,
    academicYear: entry?.academicYear ?? null,
    studyYear: entry?.studyYear ?? null,
    semester: entry?.semester ?? null,
  };

  if (entry && !entry.hasReport) {
    return { status: "unavailable", metadata };
  }

  let reportPath: string;
  try {
    reportPath = resolveSafeReportPath(reportsDir, student.studentId);
  } catch {
    return { status: "unavailable", metadata };
  }

  if (!existsSync(reportPath)) {
    return { status: "unavailable", metadata };
  }

  const pdfBytes = readFileSync(reportPath);
  if (!isValidPdfBytes(pdfBytes)) {
    return { status: "unavailable", metadata };
  }

  return {
    status: "available",
    pdfBytes,
    downloadFilename: buildSafePdfDownloadFilename(
      student.studentId,
      metadata.academicYear,
      metadata.semester
    ),
    metadata: {
      ...metadata,
      hasReport: true,
    },
  };
}

/**
 * Storage-abstracted metadata lookup for the authenticated student.
 * Checks student authorization and password state before touching storage.
 */
export async function getStudentReportMetadataFromStorage(
  student: StudentReportIdentity | null,
  storage: ReportStorage
): Promise<StudentReportMetadata> {
  if (!student || !student.isActive || student.mustChangePassword) {
    return EMPTY_METADATA;
  }

  const [manifest, exists] = await Promise.all([
    storage.readManifest(),
    storage.reportExists(student.studentId),
  ]);
  const entry = findManifestEntry(manifest, student.studentId);
  const manifestAllows = entry ? entry.hasReport : true;

  return {
    hasReport: exists && manifestAllows,
    academicYear: entry?.academicYear ?? null,
    studyYear: entry?.studyYear ?? null,
    semester: entry?.semester ?? null,
  };
}

/**
 * Storage-abstracted single-page PDF retrieval for the authenticated student.
 * Always enforces active session and password-change checks before reading
 * from storage, and uses only the session student's ID.
 */
export async function resolveStudentReportAccessFromStorage(
  student: StudentReportIdentity | null,
  storage: ReportStorage
): Promise<StudentReportAccessOutcome> {
  if (!student || !student.isActive) {
    return { status: "unauthenticated" };
  }

  if (student.mustChangePassword) {
    return { status: "password_change_required" };
  }

  const manifest = await storage.readManifest();
  const entry = findManifestEntry(manifest, student.studentId);

  const metadata: StudentReportMetadata = {
    hasReport: false,
    academicYear: entry?.academicYear ?? null,
    studyYear: entry?.studyYear ?? null,
    semester: entry?.semester ?? null,
  };

  if (entry && !entry.hasReport) {
    return { status: "unavailable", metadata };
  }

  const pdfBytes = await storage.readReportPdf(student.studentId);
  if (!pdfBytes || !isValidPdfBytes(pdfBytes)) {
    return { status: "unavailable", metadata };
  }

  return {
    status: "available",
    pdfBytes,
    downloadFilename: buildSafePdfDownloadFilename(
      student.studentId,
      metadata.academicYear,
      metadata.semester
    ),
    metadata: {
      ...metadata,
      hasReport: true,
    },
  };
}

export type StudentParsedReportAccessOutcome =
  | { readonly status: "unauthenticated" }
  | { readonly status: "password_change_required" }
  | {
      readonly status: "unavailable";
      readonly metadata: StudentReportMetadata;
    }
  | { readonly status: "parse_error" }
  | {
      readonly status: "available";
      readonly report: ParsedStudentGradeReport;
    };

/**
 * Resolves and extracts structured grades exclusively from the authenticated
 * student's own single-page PDF in storage.
 */
export async function resolveStudentParsedReportFromStorage(
  student: StudentReportIdentity | null,
  storage: ReportStorage,
  parsePdf: (
    pdfBytes: Uint8Array,
    expectedStudentId: string
  ) => Promise<ParsedStudentGradeReport> = parseStudentGradeReportPdf
): Promise<StudentParsedReportAccessOutcome> {
  const access = await resolveStudentReportAccessFromStorage(student, storage);

  if (access.status === "unauthenticated") {
    return { status: "unauthenticated" };
  }

  if (access.status === "password_change_required") {
    return { status: "password_change_required" };
  }

  if (access.status === "unavailable") {
    return { status: "unavailable", metadata: access.metadata };
  }

  try {
    const report = await parsePdf(access.pdfBytes, student!.studentId);
    return { status: "available", report };
  } catch {
    return { status: "parse_error" };
  }
}
