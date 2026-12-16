import { resolve, sep } from "node:path";
import { PDFDocument } from "pdf-lib";

import { STUDENT_ID_PATTERN } from "@/lib/admin/student-validation";
import {
  normalizeStudentId,
  type PdfPageText,
  type RosterStudent,
} from "@/lib/pdf/roster";

export interface ExtractedTermInfo {
  readonly academicYear: string | null;
  readonly studyYear: number | null;
  readonly semester: "I" | "II" | null;
}

export interface StudentPageMatch {
  readonly studentId: string;
  readonly fullName: string;
  readonly pageNumber: number;
  readonly nameMatched: boolean;
  readonly matchedNameTokens: number;
  readonly totalNameTokens: number;
  readonly term: ExtractedTermInfo;
}

export interface MissingStudentRecord {
  readonly studentId: string;
  readonly fullName: string;
  readonly reason: "not_found_in_pdf";
}

export interface PageMatchConflict {
  readonly reason: "duplicate_student_pages" | "multiple_students_on_page";
  readonly studentIds: readonly string[];
  readonly pageNumbers: readonly number[];
  readonly message: string;
}

export interface GradeReportMatchResult {
  readonly totalPages: number;
  readonly matched: readonly StudentPageMatch[];
  readonly missing: readonly MissingStudentRecord[];
  readonly unmatchedPages: readonly number[];
  readonly conflicts: readonly PageMatchConflict[];
  readonly warnings: readonly string[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Builds a regex that matches a student ID even if separators/spaces differ
 * slightly in PDF text extraction (e.g. `RMD15003` vs `RMD 15003`), while
 * enforcing alphanumeric boundaries so `RMD1500` never matches `RMD15003`.
 */
function buildStudentIdMatcher(studentId: string): RegExp {
  const compact = normalizeStudentId(studentId).replace(/[^A-Z0-9]/g, "");
  const chars = compact.split("").map((ch) => escapeRegExp(ch));
  const pattern = chars.join("[\\s./-]*");
  return new RegExp(`(?<![A-Za-z0-9])${pattern}(?![A-Za-z0-9])`, "i");
}

const NAME_STOP_WORDS = new Set(["ID", "NO", "STUDENT", "NAME"]);

function tokenizeName(fullName: string): string[] {
  return fullName
    .toUpperCase()
    .replace(/[^A-Z\p{L}\s]/gu, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !NAME_STOP_WORDS.has(token));
}

function evaluateNameMatch(
  fullName: string,
  pageText: string
): { nameMatched: boolean; matchedNameTokens: number; totalNameTokens: number } {
  const tokens = tokenizeName(fullName);
  if (tokens.length === 0) {
    return { nameMatched: false, matchedNameTokens: 0, totalNameTokens: 0 };
  }

  const normalizedPage = pageText.toUpperCase();
  let matched = 0;

  for (const token of tokens) {
    const tokenPattern = new RegExp(
      `(?<![\\p{L}])${escapeRegExp(token)}(?![\\p{L}])`,
      "u"
    );
    if (tokenPattern.test(normalizedPage)) {
      matched += 1;
    }
  }

  // Consider a name verified when at least 2 tokens match (or all tokens if
  // the name has fewer than 2 tokens).
  const required = Math.min(2, tokens.length);
  return {
    nameMatched: matched >= required,
    matchedNameTokens: matched,
    totalNameTokens: tokens.length,
  };
}

/**
 * Extracts academic year, study year, and semester labels when explicitly
 * present on a grade report page. Never guesses or fabricates missing values.
 */
export function extractTermMetadataFromPageText(
  text: string
): ExtractedTermInfo {
  let academicYear: string | null = null;
  const academicYearMatch =
    text.match(/academic\s*year\s*[:\-]?\s*(\d{4}\s*\/\s*\d{2,4})/i) ??
    text.match(/\b(20\d{2}\s*\/\s*(?:20)?\d{2})\b/);

  if (academicYearMatch) {
    academicYear = academicYearMatch[1].replace(/\s+/g, "");
  }

  let studyYear: number | null = null;
  const studyYearMatch =
    text.match(/\b(?:year|study\s*year)\s*[:\-]?\s*([1-6])\b/i) ??
    text.match(/\b([1-6])(?:st|nd|rd|th)\s*year\b/i);

  if (studyYearMatch) {
    const parsedYear = Number.parseInt(studyYearMatch[1], 10);
    if (Number.isInteger(parsedYear) && parsedYear >= 1 && parsedYear <= 6) {
      studyYear = parsedYear;
    }
  }

  let semester: "I" | "II" | null = null;
  const semesterMatch = text.match(
    /\bsemester\s*[:\-]?\s*(II|I|2nd|1st|second|first|2|1)\b/i
  );

  if (semesterMatch) {
    const rawSemester = semesterMatch[1].toUpperCase();
    if (
      rawSemester === "I" ||
      rawSemester === "1" ||
      rawSemester === "1ST" ||
      rawSemester === "FIRST"
    ) {
      semester = "I";
    } else if (
      rawSemester === "II" ||
      rawSemester === "2" ||
      rawSemester === "2ND" ||
      rawSemester === "SECOND"
    ) {
      semester = "II";
    }
  }

  return {
    academicYear,
    studyYear,
    semester,
  };
}

/**
 * Matches all roster students against extracted grade report pages with strict
 * checks for duplicate student pages, shared multi-student pages, and name
 * mismatches.
 */
export function matchRosterToGradePages(
  roster: readonly RosterStudent[],
  pages: readonly PdfPageText[]
): GradeReportMatchResult {
  const normalizedRoster = roster.map((student) => ({
    studentId: normalizeStudentId(student.studentId),
    fullName: student.fullName.trim().replace(/\s+/g, " "),
    matcher: buildStudentIdMatcher(student.studentId),
  }));

  const pagesByStudentId = new Map<string, number[]>();
  const studentsByPage = new Map<number, string[]>();
  const pageTextByNumber = new Map<number, string>();

  for (const page of pages) {
    pageTextByNumber.set(page.pageNumber, page.text);
    const matchedIdsOnPage: string[] = [];

    for (const entry of normalizedRoster) {
      if (entry.matcher.test(page.text)) {
        matchedIdsOnPage.push(entry.studentId);
        const existingPages = pagesByStudentId.get(entry.studentId) ?? [];
        existingPages.push(page.pageNumber);
        pagesByStudentId.set(entry.studentId, existingPages);
      }
    }

    if (matchedIdsOnPage.length > 0) {
      studentsByPage.set(page.pageNumber, matchedIdsOnPage);
    }
  }

  const conflicts: PageMatchConflict[] = [];
  const warnings: string[] = [];

  for (const [pageNumber, studentIds] of studentsByPage.entries()) {
    if (studentIds.length > 1) {
      conflicts.push({
        reason: "multiple_students_on_page",
        studentIds,
        pageNumbers: [pageNumber],
        message: `Page ${pageNumber} matched multiple roster student IDs (${studentIds.join(", ")}); refusing to share a page across students.`,
      });
    }
  }

  for (const entry of normalizedRoster) {
    const matchedPages = pagesByStudentId.get(entry.studentId) ?? [];
    if (matchedPages.length > 1) {
      conflicts.push({
        reason: "duplicate_student_pages",
        studentIds: [entry.studentId],
        pageNumbers: matchedPages,
        message: `Student ${entry.studentId} matched multiple pages (${matchedPages.join(", ")}).`,
      });
    }
  }

  const matched: StudentPageMatch[] = [];
  const missing: MissingStudentRecord[] = [];
  const matchedPageSet = new Set<number>();

  for (const entry of normalizedRoster) {
    const matchedPages = pagesByStudentId.get(entry.studentId) ?? [];

    if (matchedPages.length === 0) {
      missing.push({
        studentId: entry.studentId,
        fullName: entry.fullName,
        reason: "not_found_in_pdf",
      });
      continue;
    }

    if (matchedPages.length === 1) {
      const pageNumber = matchedPages[0];
      const studentsOnThisPage = studentsByPage.get(pageNumber) ?? [];
      if (studentsOnThisPage.length !== 1) {
        continue;
      }

      const pageText = pageTextByNumber.get(pageNumber) ?? "";
      const nameCheck = evaluateNameMatch(entry.fullName, pageText);

      if (!nameCheck.nameMatched) {
        warnings.push(
          `Page ${pageNumber} matched ID ${entry.studentId}, but only ${nameCheck.matchedNameTokens}/${nameCheck.totalNameTokens} name tokens for "${entry.fullName}" were found.`
        );
      }

      matchedPageSet.add(pageNumber);
      matched.push({
        studentId: entry.studentId,
        fullName: entry.fullName,
        pageNumber,
        nameMatched: nameCheck.nameMatched,
        matchedNameTokens: nameCheck.matchedNameTokens,
        totalNameTokens: nameCheck.totalNameTokens,
        term: extractTermMetadataFromPageText(pageText),
      });
    }
  }

  const unmatchedPages = pages
    .map((page) => page.pageNumber)
    .filter((pageNumber) => !studentsByPage.has(pageNumber));

  return {
    totalPages: pages.length,
    matched,
    missing,
    unmatchedPages,
    conflicts,
    warnings,
  };
}

/**
 * Extracts a single 1-based page from a source PDF into a standalone 1-page PDF
 * and verifies that the generated PDF contains strictly 1 page.
 */
export async function extractSinglePagePdf(
  sourcePdfBytes: Uint8Array,
  pageNumber: number
): Promise<Uint8Array> {
  if (!Number.isInteger(pageNumber) || pageNumber < 1) {
    throw new Error(`Invalid page number: ${pageNumber}`);
  }

  const sourceDoc = await PDFDocument.load(sourcePdfBytes, {
    ignoreEncryption: false,
  });
  const totalPages = sourceDoc.getPageCount();

  if (pageNumber > totalPages) {
    throw new Error(
      `Requested page ${pageNumber} exceeds source PDF page count (${totalPages}).`
    );
  }

  const outputDoc = await PDFDocument.create();
  const [copiedPage] = await outputDoc.copyPages(sourceDoc, [pageNumber - 1]);
  outputDoc.addPage(copiedPage);

  const outputBytes = await outputDoc.save();

  // Verify the saved PDF reloads as strictly 1 page.
  const verificationDoc = await PDFDocument.load(outputBytes);
  if (verificationDoc.getPageCount() !== 1) {
    throw new Error(
      `Extracted PDF for page ${pageNumber} failed 1-page verification (got ${verificationDoc.getPageCount()} pages).`
    );
  }

  return outputBytes;
}

/**
 * Resolves a private per-student PDF file path and enforces containment within
 * `reportsDir` so path traversal is impossible.
 */
export function resolveSafeReportPath(
  reportsDir: string,
  studentId: string
): string {
  const trimmed = studentId.trim();
  if (/[/\\]|\.\./.test(trimmed)) {
    throw new Error(`Unsafe student ID for report path: "${studentId}"`);
  }

  const normalized = normalizeStudentId(trimmed);
  if (!STUDENT_ID_PATTERN.test(normalized)) {
    throw new Error(`Unsafe student ID for report path: "${studentId}"`);
  }

  const baseDir = resolve(reportsDir);
  const candidate = resolve(baseDir, `${normalized}.pdf`);

  if (!candidate.startsWith(`${baseDir}${sep}`)) {
    throw new Error("Resolved report path escapes the private reports directory.");
  }

  return candidate;
}
