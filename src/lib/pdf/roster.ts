import { existsSync } from "node:fs";
import { join } from "node:path";

import { STUDENT_ID_PATTERN } from "@/lib/admin/student-validation";

export const ROSTER_PDF_FILENAMES = [
  "SE Internship Payment 2019  - Address 1.pdf",
  "SE Internship Payment 2019 - Address 1.pdf",
] as const;

/**
 * Resolves the roster PDF path inside `privateDataDir`, preferring the exact
 * two-space original filename (`SE Internship Payment 2019  - Address 1.pdf`)
 * without requiring the file to be renamed.
 */
export function resolveExistingRosterPdfPath(privateDataDir: string): string {
  for (const filename of ROSTER_PDF_FILENAMES) {
    const candidate = join(privateDataDir, filename);
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  return join(privateDataDir, ROSTER_PDF_FILENAMES[0]);
}

export interface PdfPageText {
  readonly pageNumber: number;
  readonly text: string;
}

export interface RosterStudent {
  readonly studentId: string;
  readonly fullName: string;
}

export interface RosterDuplicate {
  readonly studentId: string;
  readonly names: readonly string[];
  readonly pageNumbers: readonly number[];
}

export interface RosterIssue {
  readonly pageNumber: number;
  readonly line: string;
  readonly message: string;
}

export interface RosterParseResult {
  readonly students: readonly RosterStudent[];
  readonly duplicates: readonly RosterDuplicate[];
  readonly issues: readonly RosterIssue[];
  readonly warnings: readonly string[];
}

export const EXPECTED_CLASS_SIZE = 45;
export const PROVISIONAL_MISSING_STUDENT: RosterStudent = {
  studentId: "RMD15003",
  fullName: "ISAK SHEREFEDIN MOHAMMED",
};

/**
 * Matches institutional student ID tokens such as `RMD15003`, `RMD 15003`,
 * `RMD-15003`, or `STU-2026001`.
 *
 * Requires either:
 * - No spaces inside the token (e.g. `RMD15003`, `RMD-15003`, `STU-2026001`), or
 * - An uppercase 2–5 letter prefix followed by whitespace and digits (e.g. `RMD 15003`),
 *   so title-case headings like `Payment 2019` or `Semester 2025` are not misread as IDs.
 */
const STUDENT_ID_TOKEN_REGEX =
  /\b([A-Za-z]{2,8}[._/-]?\d{3,10}|[A-Z]{2,5}\s+\d{3,10})\b/g;

/**
 * Normalizes a student ID to its canonical uppercase identifier without spaces.
 */
export function normalizeStudentId(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/\//g, "-");
}

function cleanNameSegment(raw: string): string {
  return raw
    .replace(/^\d+[.)\s-]+/, "")
    .replace(/[|•·—–-]+$/g, "")
    .replace(/^[|•·—–-]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isLikelyPersonName(segment: string): boolean {
  if (segment.length < 3 || segment.length > 120) {
    return false;
  }

  if (/@/.test(segment) || /\d/.test(segment)) {
    return false;
  }

  // Must contain alphabetic words, and exclude common header/status labels.
  const words = segment.split(/\s+/).filter(Boolean);
  if (words.length < 2) {
    return false;
  }

  const lower = segment.toLowerCase();
  const excludedPhrases = [
    "student name",
    "full name",
    "student id",
    "id no",
    "id number",
    "serial no",
    "department",
    "software engineering",
    "internship payment",
    "signature",
    "remarks",
    "address",
    "amount",
    "status",
    "total",
  ];

  if (excludedPhrases.some((phrase) => lower === phrase)) {
    return false;
  }

  return words.every((word) => /^[\p{L}\p{M}.'-]+$/u.test(word));
}

function extractNameFromLine(line: string, idMatchIndex: number, idMatchLength: number): string | null {
  const beforeId = line.slice(0, idMatchIndex);
  const afterId = line.slice(idMatchIndex + idMatchLength);

  // Split multi-column segments (2+ spaces or tabs) and inspect adjacent cells.
  const candidateSegments = [
    ...beforeId.split(/\t|\s{2,}/).reverse(),
    ...afterId.split(/\t|\s{2,}/),
    beforeId,
    afterId,
  ];

  for (const rawSegment of candidateSegments) {
    const cleaned = cleanNameSegment(rawSegment);
    if (isLikelyPersonName(cleaned)) {
      return cleaned;
    }
  }

  // Fallback for single-space delimited lines: take consecutive alphabetic tokens
  // immediately before or after the student ID.
  const beforeAlpha = beforeId.match(/([\p{L}\p{M}'-]+(?:\s+[\p{L}\p{M}'-]+){1,5})\s*$/u);
  if (beforeAlpha) {
    const cleaned = cleanNameSegment(beforeAlpha[1]);
    if (isLikelyPersonName(cleaned)) {
      return cleaned;
    }
  }

  const afterAlpha = afterId.match(/^\s*([\p{L}\p{M}'-]+(?:\s+[\p{L}\p{M}'-]+){1,5})/u);
  if (afterAlpha) {
    const cleaned = cleanNameSegment(afterAlpha[1]);
    if (isLikelyPersonName(cleaned)) {
      return cleaned;
    }
  }

  return null;
}

/**
 * Extracts and validates roster students from page-level text of the roster PDF.
 */
export function parseRosterPages(
  pages: readonly PdfPageText[]
): RosterParseResult {
  const studentsById = new Map<
    string,
    { student: RosterStudent; names: Set<string>; pageNumbers: Set<number> }
  >();
  const issues: RosterIssue[] = [];
  const warnings: string[] = [];

  for (const page of pages) {
    const lines = page.text.split(/\r?\n/);

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        continue;
      }

      STUDENT_ID_TOKEN_REGEX.lastIndex = 0;
      const matches = [...line.matchAll(STUDENT_ID_TOKEN_REGEX)];
      if (matches.length === 0) {
        continue;
      }

      if (matches.length > 1) {
        issues.push({
          pageNumber: page.pageNumber,
          line,
          message: "Multiple student ID tokens found on a single roster line.",
        });
        continue;
      }

      const match = matches[0];
      const studentId = normalizeStudentId(match[1]);

      if (!STUDENT_ID_PATTERN.test(studentId)) {
        issues.push({
          pageNumber: page.pageNumber,
          line,
          message: `Invalid normalized student ID "${studentId}".`,
        });
        continue;
      }

      const fullName = extractNameFromLine(
        line,
        match.index ?? 0,
        match[0].length
      );

      if (!fullName) {
        issues.push({
          pageNumber: page.pageNumber,
          line,
          message: `Could not extract a valid student name for "${studentId}".`,
        });
        continue;
      }

      const existing = studentsById.get(studentId);
      if (existing) {
        existing.names.add(fullName);
        existing.pageNumbers.add(page.pageNumber);
      } else {
        studentsById.set(studentId, {
          student: { studentId, fullName },
          names: new Set([fullName]),
          pageNumbers: new Set([page.pageNumber]),
        });
      }
    }
  }

  const students: RosterStudent[] = [];
  const duplicates: RosterDuplicate[] = [];

  for (const [studentId, entry] of studentsById.entries()) {
    students.push(entry.student);

    if (entry.names.size > 1 || entry.pageNumbers.size > 1) {
      duplicates.push({
        studentId,
        names: [...entry.names],
        pageNumbers: [...entry.pageNumbers].sort((a, b) => a - b),
      });
    }
  }

  if (students.length !== EXPECTED_CLASS_SIZE) {
    warnings.push(
      `Expected ${EXPECTED_CLASS_SIZE} roster students, found ${students.length}.`
    );
  }

  if (
    !studentsById.has(PROVISIONAL_MISSING_STUDENT.studentId)
  ) {
    warnings.push(
      `Provisional student ${PROVISIONAL_MISSING_STUDENT.studentId} (${PROVISIONAL_MISSING_STUDENT.fullName}) was not present in the parsed roster.`
    );
  }

  return {
    students,
    duplicates,
    issues,
    warnings,
  };
}

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let value = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const ch = line[index];
    if (ch === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (ch === "," && !quoted) {
      values.push(value);
      value = "";
    } else {
      value += ch;
    }
  }

  values.push(value);
  return values;
}

/**
 * Parses a simple CSV roster (`studentId,fullName`) using the same validation rules.
 */
export function parseRosterCsv(csvText: string): RosterParseResult {
  const lines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      students: [],
      duplicates: [],
      issues: [{ pageNumber: 1, line: "", message: "Roster CSV is empty." }],
      warnings: [],
    };
  }

  const headers = parseCsvLine(lines[0]).map((header) =>
    header.trim().toLowerCase().replace(/[\s_-]+/g, "")
  );
  const idIndex = headers.indexOf("studentid");
  const nameIndex = headers.indexOf("fullname");

  if (idIndex === -1 || nameIndex === -1) {
    return {
      students: [],
      duplicates: [],
      issues: [
        {
          pageNumber: 1,
          line: lines[0],
          message: 'Roster CSV must contain "studentId" and "fullName" columns.',
        },
      ],
      warnings: [],
    };
  }

  const studentsById = new Map<
    string,
    { student: RosterStudent; names: Set<string>; pageNumbers: Set<number> }
  >();
  const issues: RosterIssue[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const values = parseCsvLine(lines[i]);
    const studentId = normalizeStudentId(values[idIndex] ?? "");
    const fullName = cleanNameSegment(values[nameIndex] ?? "");

    if (!STUDENT_ID_PATTERN.test(studentId)) {
      issues.push({
        pageNumber: i + 1,
        line: lines[i],
        message: `Invalid student ID "${studentId}".`,
      });
      continue;
    }

    if (!fullName || fullName.length < 2) {
      issues.push({
        pageNumber: i + 1,
        line: lines[i],
        message: `Missing student full name for "${studentId}".`,
      });
      continue;
    }

    const existing = studentsById.get(studentId);
    if (existing) {
      existing.names.add(fullName);
      existing.pageNumbers.add(i + 1);
    } else {
      studentsById.set(studentId, {
        student: { studentId, fullName },
        names: new Set([fullName]),
        pageNumbers: new Set([i + 1]),
      });
    }
  }

  const students: RosterStudent[] = [];
  const duplicates: RosterDuplicate[] = [];

  for (const [studentId, entry] of studentsById.entries()) {
    students.push(entry.student);
    if (entry.names.size > 1 || entry.pageNumbers.size > 1) {
      duplicates.push({
        studentId,
        names: [...entry.names],
        pageNumbers: [...entry.pageNumbers].sort((a, b) => a - b),
      });
    }
  }

  const warnings: string[] = [];
  if (students.length !== EXPECTED_CLASS_SIZE) {
    warnings.push(
      `Expected ${EXPECTED_CLASS_SIZE} roster students, found ${students.length}.`
    );
  }

  return { students, duplicates, issues, warnings };
}
