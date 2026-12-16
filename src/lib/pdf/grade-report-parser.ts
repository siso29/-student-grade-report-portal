import { STUDENT_ID_PATTERN } from "@/lib/admin/student-validation";
import { extractPdfPagesText } from "@/lib/pdf/extract-text";
import { isValidPdfBytes } from "@/lib/pdf/report-storage";
import { normalizeStudentId } from "@/lib/pdf/roster";

export interface ParsedCourseGrade {
  readonly courseTitle: string;
  readonly courseCode: string;
  readonly credit: number;
  readonly numericGrade: number;
  readonly letterGrade: string;
  readonly gradePoint: number;
}

export interface ParsedTermSummaryMetricRow {
  readonly credit: number;
  readonly gradePoint: number;
  readonly ang: number;
  readonly alg: string;
}

export interface ParsedStudentGradeReport {
  readonly studentId: string;
  readonly academicYear: string;
  readonly studyYear: number;
  readonly semester: "I" | "II";
  readonly admissionClassification: string | null;
  readonly program: string | null;
  readonly major: string | null;
  readonly courses: readonly ParsedCourseGrade[];
  readonly total: {
    readonly credit: number;
    readonly gradePoint: number;
  };
  readonly summary: {
    readonly previousTotal: ParsedTermSummaryMetricRow | null;
    readonly semesterTotal: ParsedTermSummaryMetricRow | null;
    readonly cumulative: ParsedTermSummaryMetricRow | null;
  };
  readonly remarks: readonly string[];
}

export class GradeReportParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GradeReportParseError";
  }
}

const ACADEMIC_YEAR_LINE_REGEX = /^(\d{4}\/\d{4})$/;
const SEMESTER_YEAR_LINE_REGEX = /^(I|II)\s+Year:\s*(\d+)$/;
const COURSE_ROW_REGEX =
  /^(.+?)\s+([A-Za-z]{2,10}\d{3,6})\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+([A-Za-z][+-]?|[A-Z]{1,3})\s+(\d+(?:\.\d+)?)$/;
const TOTAL_ROW_REGEX = /^Total\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)$/;
const SUMMARY_ROW_REGEX =
  /^(Previous Total|Semester Total|Cumulative)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+([A-Za-z][+-]?|[A-Z]{1,3})$/;

function extractSingleValueAfterLabel(
  lines: readonly string[],
  labelRegex: RegExp
): string | null {
  for (const line of lines) {
    const match = labelRegex.exec(line);
    if (match?.[1]) {
      const value = match[1].trim();
      if (value.length > 0) {
        return value;
      }
    }
  }
  return null;
}

function parseNonEmptyNumber(raw: string, fieldName: string): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    throw new GradeReportParseError(`Invalid numeric field: ${fieldName}.`);
  }
  return num;
}

/**
 * Parses strictly structured academic results from a single-page department PDF.
 * Fails closed whenever the document is malformed, multi-page, mismatched to
 * `expectedStudentId`, or internally inconsistent with its own official totals.
 */
export function parseStudentGradeReportText(
  pageText: string,
  expectedStudentId: string
): ParsedStudentGradeReport {
  const normalizedExpectedId = normalizeStudentId(expectedStudentId);
  if (!STUDENT_ID_PATTERN.test(normalizedExpectedId)) {
    throw new GradeReportParseError("Invalid student identifier.");
  }

  const lines = pageText
    .split(/\r?\n/)
    .map((line) => line.replace(/\t+/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean);

  if (lines.length === 0) {
    throw new GradeReportParseError("Empty grade report page.");
  }

  // Verify the PDF itself belongs to the authenticated student.
  const idTokenPattern = normalizedExpectedId.replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&"
  );
  const idBoundaryRegex = new RegExp(`(^|[^A-Z0-9])${idTokenPattern}([^A-Z0-9]|$)`, "i");
  const studentLineMatched = lines.some((line) => idBoundaryRegex.test(line));
  if (!studentLineMatched) {
    throw new GradeReportParseError(
      "Grade report student identifier mismatch."
    );
  }

  const acYearLine = lines.find((line) => ACADEMIC_YEAR_LINE_REGEX.test(line));
  if (!acYearLine) {
    throw new GradeReportParseError("Missing academic year in grade report.");
  }

  let semester: "I" | "II" | null = null;
  let studyYear: number | null = null;
  for (const line of lines) {
    const semMatch = SEMESTER_YEAR_LINE_REGEX.exec(line);
    if (semMatch) {
      semester = semMatch[1] as "I" | "II";
      studyYear = Number.parseInt(semMatch[2], 10);
      break;
    }
  }

  if (!semester || studyYear === null || !Number.isFinite(studyYear)) {
    throw new GradeReportParseError(
      "Missing semester or study year in grade report."
    );
  }

  const pointHeaderIdx = lines.findIndex((line) => line === "Point");
  const totalIdx = lines.findIndex((line) => TOTAL_ROW_REGEX.test(line));
  if (pointHeaderIdx === -1 || totalIdx === -1 || totalIdx <= pointHeaderIdx + 1) {
    throw new GradeReportParseError("Unable to locate course table boundaries.");
  }

  const courseLines = lines.slice(pointHeaderIdx + 1, totalIdx);
  const courses: ParsedCourseGrade[] = [];
  for (const row of courseLines) {
    const match = COURSE_ROW_REGEX.exec(row);
    if (!match) {
      throw new GradeReportParseError("Unable to parse course row cleanly.");
    }

    courses.push({
      courseTitle: match[1].trim(),
      courseCode: match[2].trim(),
      credit: parseNonEmptyNumber(match[3], "credit"),
      numericGrade: parseNonEmptyNumber(match[4], "numericGrade"),
      letterGrade: match[5].trim(),
      gradePoint: parseNonEmptyNumber(match[6], "gradePoint"),
    });
  }

  if (courses.length === 0) {
    throw new GradeReportParseError("No courses found in grade report.");
  }

  const totalMatch = TOTAL_ROW_REGEX.exec(lines[totalIdx]);
  if (!totalMatch) {
    throw new GradeReportParseError("Unable to parse course totals row.");
  }

  const totalCredit = parseNonEmptyNumber(totalMatch[1], "totalCredit");
  const totalGradePoint = parseNonEmptyNumber(totalMatch[2], "totalGradePoint");

  const computedCreditSum = courses.reduce((sum, c) => sum + c.credit, 0);
  const computedGpSum = courses.reduce((sum, c) => sum + c.gradePoint, 0);
  if (
    Math.abs(computedCreditSum - totalCredit) > 0.05 ||
    Math.abs(computedGpSum - totalGradePoint) > 0.05
  ) {
    throw new GradeReportParseError(
      "Extracted course totals do not match official totals."
    );
  }

  let previousTotal: ParsedTermSummaryMetricRow | null = null;
  let semesterTotal: ParsedTermSummaryMetricRow | null = null;
  let cumulative: ParsedTermSummaryMetricRow | null = null;

  for (const line of lines) {
    const m = SUMMARY_ROW_REGEX.exec(line);
    if (!m) continue;
    const row: ParsedTermSummaryMetricRow = {
      credit: parseNonEmptyNumber(m[2], "summaryCredit"),
      gradePoint: parseNonEmptyNumber(m[3], "summaryGradePoint"),
      ang: parseNonEmptyNumber(m[4], "summaryAng"),
      alg: m[5].trim(),
    };
    if (m[1] === "Previous Total") previousTotal = row;
    else if (m[1] === "Semester Total") semesterTotal = row;
    else if (m[1] === "Cumulative") cumulative = row;
  }

  if (!previousTotal && !semesterTotal && !cumulative) {
    throw new GradeReportParseError("Missing official summary rows.");
  }

  const remarkIdx = lines.findIndex((line) => line === "Remark");
  const studentFooterIdx = lines.findIndex((line) =>
    line.startsWith("Student Name:")
  );
  const remarkLines =
    remarkIdx !== -1 && studentFooterIdx !== -1 && studentFooterIdx > remarkIdx
      ? lines.slice(remarkIdx + 1, studentFooterIdx)
      : [];

  const remarks = remarkLines
    .filter((line) => /^X\s+/.test(line))
    .map((line) => line.replace(/^X\s+/, "").trim())
    .filter(Boolean);

  const admissionClassification = lines.includes("Regular")
    ? "Regular"
    : extractSingleValueAfterLabel(lines, /^Admission Classification:\s*(.+)$/);
  const program = lines.includes("Degree")
    ? "Degree"
    : extractSingleValueAfterLabel(lines, /^Program:\s*(.+)$/);
  const major = extractSingleValueAfterLabel(lines, /^Major:\s*(.+)$/);

  return {
    studentId: normalizedExpectedId,
    academicYear: acYearLine,
    studyYear,
    semester,
    admissionClassification,
    program,
    major,
    courses,
    total: {
      credit: totalCredit,
      gradePoint: totalGradePoint,
    },
    summary: {
      previousTotal,
      semesterTotal,
      cumulative,
    },
    remarks,
  };
}

/**
 * Extracts and validates structured academic results from a 1-page student PDF.
 */
export async function parseStudentGradeReportPdf(
  pdfBytes: Uint8Array,
  expectedStudentId: string
): Promise<ParsedStudentGradeReport> {
  if (!isValidPdfBytes(pdfBytes)) {
    throw new GradeReportParseError("Invalid PDF report bytes.");
  }

  const extracted = await extractPdfPagesText(pdfBytes);
  if (extracted.totalPages !== 1 || extracted.pages.length !== 1) {
    throw new GradeReportParseError(
      "Expected a single-page student grade report PDF."
    );
  }

  return parseStudentGradeReportText(
    extracted.pages[0].text,
    expectedStudentId
  );
}
