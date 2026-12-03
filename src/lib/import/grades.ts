/**
 * Framework-free grade import CSV parsing and validation.
 *
 * Staff uploads are parsed into typed rows before any database work happens.
 * Invalid files and invalid rows are reported individually and nothing is
 * silently coerced or derived: numeric grade, letter grade, and grade point
 * must all be supplied explicitly.
 *
 * This module performs no I/O and never touches the database.
 */

export const MAX_IMPORT_DATA_ROWS = 5_000;

export const IMPORT_COLUMN_KEYS = [
  "studentId",
  "courseCode",
  "courseTitle",
  "credits",
  "academicYear",
  "studyYear",
  "semester",
  "numericGrade",
  "letterGrade",
  "gradePoint",
] as const;

export type ImportColumnKey = (typeof IMPORT_COLUMN_KEYS)[number];

export const IMPORT_COLUMN_LABELS: Record<ImportColumnKey, string> = {
  studentId: "Student ID",
  courseCode: "Course code",
  courseTitle: "Course title",
  credits: "Credits",
  academicYear: "Academic year",
  studyYear: "Study year",
  semester: "Semester",
  numericGrade: "Numeric grade",
  letterGrade: "Letter grade",
  gradePoint: "Grade point",
};

export type SemesterValue = "I" | "II";

export interface ImportRowData {
  readonly studentId: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly credits: number;
  readonly academicYear: string;
  readonly studyYear: number;
  readonly semester: SemesterValue;
  readonly numericGrade: number;
  readonly letterGrade: string;
  readonly gradePoint: number;
}

export interface ImportRowIssue {
  /** Canonical column key, or null for a whole-row problem. */
  readonly field: ImportColumnKey | null;
  readonly message: string;
}

export interface AcceptedImportRow {
  /** 1-based line number in the uploaded file. */
  readonly rowNumber: number;
  readonly data: ImportRowData;
}

export interface RejectedImportRow {
  readonly rowNumber: number;
  readonly data: Record<string, string>;
  readonly issues: readonly ImportRowIssue[];
}

export interface ImportFileResult {
  /**
   * False only when the file is structurally unusable (empty, missing or
   * duplicate headers, too many rows). Individually rejected rows still leave
   * `ok` true so callers can review and correct them.
   */
  readonly ok: boolean;
  readonly headerErrors: readonly string[];
  readonly accepted: readonly AcceptedImportRow[];
  readonly rejected: readonly RejectedImportRow[];
  readonly totalDataRows: number;
}

interface CsvRow {
  readonly line: number;
  readonly cells: readonly string[];
}

interface CsvParseResult {
  readonly rows: readonly CsvRow[];
  readonly error: string | null;
}

const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/;
const STUDENT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const COURSE_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,31}$/;
const ACADEMIC_YEAR_PATTERN = /^(\d{4})(?:[/-](\d{2,4}))?$/;
const LETTER_GRADE_PATTERN = /^[A-F][+-]?$/;
const DECIMAL_PATTERN = /^\d+(?:\.\d{1,2})?$/;
const INTEGER_PATTERN = /^\d+$/;

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

const NORMALIZED_COLUMNS: Record<string, ImportColumnKey> = Object.fromEntries(
  IMPORT_COLUMN_KEYS.map((key) => [normalizeHeader(key), key])
);

/**
 * Minimal RFC-4180-style CSV parser: supports quoted fields, escaped quotes
 * (""), commas and newlines inside quotes, CRLF/LF, and a leading UTF-8 BOM.
 */
function parseCsv(text: string): CsvParseResult {
  const rows: CsvRow[] = [];
  let cells: string[] = [];
  let field = "";
  let inQuotes = false;
  let line = 1;
  let rowStartLine = 1;
  let startedAnyChar = false;
  let index = text.charCodeAt(0) === 0xfeff ? 1 : 0;

  for (; index < text.length; index += 1) {
    const char = text[index];

    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        if (char === "\n") {
          line += 1;
        }
        field += char;
      }
      continue;
    }

    if (char === '"') {
      if (field.length === 0) {
        inQuotes = true;
        startedAnyChar = true;
      } else {
        field += char;
      }
      continue;
    }

    if (char === ",") {
      cells.push(field);
      field = "";
      startedAnyChar = true;
      continue;
    }

    if (char === "\r" || char === "\n") {
      if (char === "\r" && text[index + 1] === "\n") {
        index += 1;
      }

      cells.push(field);
      field = "";
      rows.push({ line: rowStartLine, cells });
      cells = [];
      line += 1;
      rowStartLine = line;
      startedAnyChar = false;
      continue;
    }

    field += char;
    startedAnyChar = true;
  }

  if (inQuotes) {
    return { rows: [], error: "Unclosed quoted field in the CSV file." };
  }

  if (startedAnyChar || field.length > 0 || cells.length > 0) {
    cells.push(field);
    rows.push({ line: rowStartLine, cells });
  }

  return { rows, error: null };
}

function isBlankRow(row: CsvRow): boolean {
  return row.cells.every((cell) => cell.trim().length === 0);
}

function readText(
  raw: Record<string, string>,
  field: ImportColumnKey,
  issues: ImportRowIssue[],
  maxLength: number
): string {
  const label = IMPORT_COLUMN_LABELS[field];
  const value = (raw[field] ?? "").trim();

  if (value.length === 0) {
    issues.push({ field, message: `${label} is required.` });
    return "";
  }

  if (value.length > maxLength) {
    issues.push({
      field,
      message: `${label} must be at most ${maxLength} characters.`,
    });
    return "";
  }

  if (CONTROL_CHARS_REGEX.test(value)) {
    issues.push({ field, message: `${label} contains invalid characters.` });
    return "";
  }

  return value;
}

function readInteger(
  raw: Record<string, string>,
  field: ImportColumnKey,
  issues: ImportRowIssue[],
  min: number,
  max: number
): number {
  const label = IMPORT_COLUMN_LABELS[field];
  const value = (raw[field] ?? "").trim();

  if (value.length === 0) {
    issues.push({ field, message: `${label} is required.` });
    return 0;
  }

  if (!INTEGER_PATTERN.test(value)) {
    issues.push({ field, message: `${label} must be a whole number.` });
    return 0;
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    issues.push({
      field,
      message: `${label} must be between ${min} and ${max}.`,
    });
    return 0;
  }

  return parsed;
}

function readDecimal(
  raw: Record<string, string>,
  field: ImportColumnKey,
  issues: ImportRowIssue[],
  min: number,
  max: number
): number {
  const label = IMPORT_COLUMN_LABELS[field];
  const value = (raw[field] ?? "").trim();

  if (value.length === 0) {
    issues.push({ field, message: `${label} is required.` });
    return 0;
  }

  if (!DECIMAL_PATTERN.test(value)) {
    issues.push({
      field,
      message: `${label} must be a number with at most 2 decimal places.`,
    });
    return 0;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    issues.push({
      field,
      message: `${label} must be between ${min} and ${max}.`,
    });
    return 0;
  }

  return parsed;
}

function readSemester(
  raw: Record<string, string>,
  issues: ImportRowIssue[]
): SemesterValue {
  const value = (raw.semester ?? "").trim().toLowerCase();

  if (value === "i" || value === "1") {
    return "I";
  }

  if (value === "ii" || value === "2") {
    return "II";
  }

  issues.push({
    field: "semester",
    message: 'Semester must be "I" or "II".',
  });

  return "I";
}

function validateRow(raw: Record<string, string>): {
  data: ImportRowData;
  issues: ImportRowIssue[];
} {
  const issues: ImportRowIssue[] = [];

  const studentId = readText(raw, "studentId", issues, 64);

  if (studentId.length > 0 && !STUDENT_ID_PATTERN.test(studentId)) {
    issues.push({
      field: "studentId",
      message: "Student ID contains unsupported characters.",
    });
  }

  const courseCode = readText(raw, "courseCode", issues, 32);

  if (courseCode.length > 0 && !COURSE_CODE_PATTERN.test(courseCode)) {
    issues.push({
      field: "courseCode",
      message: "Course code contains unsupported characters.",
    });
  }

  const courseTitle = readText(raw, "courseTitle", issues, 200);
  const credits = readInteger(raw, "credits", issues, 1, 30);

  const academicYearRaw = readText(raw, "academicYear", issues, 16);
  let academicYear = academicYearRaw;
  const yearMatch = ACADEMIC_YEAR_PATTERN.exec(academicYearRaw);

  if (academicYearRaw.length > 0 && !yearMatch) {
    issues.push({
      field: "academicYear",
      message: 'Academic year must look like "2024/25".',
    });
  } else if (yearMatch) {
    academicYear = yearMatch[2]
      ? `${yearMatch[1]}/${yearMatch[2]}`
      : yearMatch[1];
  }

  const studyYear = readInteger(raw, "studyYear", issues, 1, 7);
  const semester = readSemester(raw, issues);
  const numericGrade = readDecimal(raw, "numericGrade", issues, 0, 100);

  const letterGradeRaw = readText(raw, "letterGrade", issues, 3);
  const letterGrade = letterGradeRaw.toUpperCase();

  if (letterGrade.length > 0 && !LETTER_GRADE_PATTERN.test(letterGrade)) {
    issues.push({
      field: "letterGrade",
      message: "Letter grade must be A–F with an optional + or -.",
    });
  }

  const gradePoint = readDecimal(raw, "gradePoint", issues, 0, 5);

  return {
    data: {
      studentId,
      courseCode,
      courseTitle,
      credits,
      academicYear,
      studyYear,
      semester,
      numericGrade,
      letterGrade,
      gradePoint,
    },
    issues,
  };
}

/**
 * Parses and validates a grade import CSV.
 *
 * The header is case-insensitive and tolerant of spaces/underscores, so
 * "Student ID", "student_id", and "studentId" all map to the same column.
 */
export function parseGradeImportCsv(text: string): ImportFileResult {
  if (typeof text !== "string" || text.trim().length === 0) {
    return {
      ok: false,
      headerErrors: ["The file is empty."],
      accepted: [],
      rejected: [],
      totalDataRows: 0,
    };
  }

  const csv = parseCsv(text);

  if (csv.error) {
    return {
      ok: false,
      headerErrors: [csv.error],
      accepted: [],
      rejected: [],
      totalDataRows: 0,
    };
  }

  const nonBlankRows = csv.rows.filter((row) => !isBlankRow(row));
  const headerRow = nonBlankRows[0];

  if (!headerRow) {
    return {
      ok: false,
      headerErrors: ["The file is empty."],
      accepted: [],
      rejected: [],
      totalDataRows: 0,
    };
  }

  const headerErrors: string[] = [];
  const columnsByIndex: Array<ImportColumnKey | null> = [];
  const seenColumns = new Set<ImportColumnKey>();

  for (const cell of headerRow.cells) {
    const key = NORMALIZED_COLUMNS[normalizeHeader(cell)] ?? null;

    if (!key) {
      columnsByIndex.push(null);
      continue;
    }

    if (seenColumns.has(key)) {
      headerErrors.push(`Duplicate column "${key}" in the header.`);
      columnsByIndex.push(key);
      continue;
    }

    seenColumns.add(key);
    columnsByIndex.push(key);
  }

  for (const key of IMPORT_COLUMN_KEYS) {
    if (!seenColumns.has(key)) {
      headerErrors.push(`Missing required column "${key}".`);
    }
  }

  if (headerErrors.length > 0) {
    return {
      ok: false,
      headerErrors,
      accepted: [],
      rejected: [],
      totalDataRows: 0,
    };
  }

  const dataRows = nonBlankRows.slice(1);

  if (dataRows.length > MAX_IMPORT_DATA_ROWS) {
    return {
      ok: false,
      headerErrors: [
        `The file contains ${dataRows.length} data rows; the maximum is ${MAX_IMPORT_DATA_ROWS}.`,
      ],
      accepted: [],
      rejected: [],
      totalDataRows: dataRows.length,
    };
  }

  const accepted: AcceptedImportRow[] = [];
  const rejected: RejectedImportRow[] = [];
  const seenKeys = new Set<string>();

  for (const row of dataRows) {
    if (row.cells.length !== headerRow.cells.length) {
      rejected.push({
        rowNumber: row.line,
        data: {},
        issues: [
          {
            field: null,
            message: `Row has ${row.cells.length} columns but the header has ${headerRow.cells.length}.`,
          },
        ],
      });
      continue;
    }

    const raw: Record<string, string> = {};

    columnsByIndex.forEach((key, index) => {
      if (key) {
        raw[key] = (row.cells[index] ?? "").trim();
      }
    });

    const { data, issues } = validateRow(raw);

    if (issues.length > 0) {
      rejected.push({ rowNumber: row.line, data: raw, issues });
      continue;
    }

    const dedupeKey = [
      data.studentId.toLowerCase(),
      data.courseCode.toLowerCase(),
      data.academicYear,
      data.studyYear,
      data.semester,
    ].join("|");

    if (seenKeys.has(dedupeKey)) {
      rejected.push({
        rowNumber: row.line,
        data: raw,
        issues: [
          {
            field: null,
            message:
              "Duplicate row for the same student, course, and academic term.",
          },
        ],
      });
      continue;
    }

    seenKeys.add(dedupeKey);
    accepted.push({ rowNumber: row.line, data });
  }

  return {
    ok: true,
    headerErrors: [],
    accepted,
    rejected,
    totalDataRows: dataRows.length,
  };
}
