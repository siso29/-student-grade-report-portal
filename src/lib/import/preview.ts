/**
 * Pure shaping of grade import results for the staff preview API.
 *
 * Keeps large files from producing large JSON responses: totals always reflect
 * the full parse, while only the first N accepted/rejected rows are returned.
 */

import type {
  AcceptedImportRow,
  ImportFileResult,
  RejectedImportRow,
} from "@/lib/import/grades";

export const IMPORT_PREVIEW_LIMIT = 100;

export interface ImportPreviewPayload {
  readonly ok: boolean;
  readonly headerErrors: readonly string[];
  readonly totalDataRows: number;
  readonly acceptedCount: number;
  readonly rejectedCount: number;
  /** Distinct students across all accepted rows (not just the preview). */
  readonly acceptedStudentCount: number;
  /** Distinct course codes across all accepted rows. */
  readonly acceptedCourseCount: number;
  /** Distinct academic terms across all accepted rows. */
  readonly acceptedTermCount: number;
  readonly accepted: readonly AcceptedImportRow[];
  readonly rejected: readonly RejectedImportRow[];
  readonly acceptedTruncated: boolean;
  readonly rejectedTruncated: boolean;
}

function countDistinct<T>(
  rows: readonly AcceptedImportRow[],
  keyOf: (row: AcceptedImportRow) => T
): number {
  const seen = new Set<T>();

  for (const row of rows) {
    seen.add(keyOf(row));
  }

  return seen.size;
}

function termKey(row: AcceptedImportRow): string {
  const { academicYear, studyYear, semester } = row.data;

  return `${academicYear}|${studyYear}|${semester}`;
}

export function toImportPreview(
  result: ImportFileResult,
  limit = IMPORT_PREVIEW_LIMIT
): ImportPreviewPayload {
  const safeLimit = Math.max(0, Math.trunc(limit));

  return {
    ok: result.ok,
    headerErrors: result.headerErrors,
    totalDataRows: result.totalDataRows,
    acceptedCount: result.accepted.length,
    rejectedCount: result.rejected.length,
    acceptedStudentCount: countDistinct(
      result.accepted,
      (row) => row.data.studentId
    ),
    acceptedCourseCount: countDistinct(
      result.accepted,
      (row) => row.data.courseCode
    ),
    acceptedTermCount: countDistinct(result.accepted, termKey),
    accepted: result.accepted.slice(0, safeLimit),
    rejected: result.rejected.slice(0, safeLimit),
    acceptedTruncated: result.accepted.length > safeLimit,
    rejectedTruncated: result.rejected.length > safeLimit,
  };
}
