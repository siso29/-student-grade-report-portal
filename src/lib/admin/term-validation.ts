/**
 * Framework-free validation for academic terms.
 *
 * Academic year is stored exactly as printed on official records (for example
 * "2025/2026"), and the tuple (academic year, study year, semester) is unique.
 */

export const ACADEMIC_YEAR_PATTERN = /^\d{4}\/\d{4}$/;
export const STUDY_YEAR_MIN = 1;
export const STUDY_YEAR_MAX = 7;

export interface AcademicTermInput {
  readonly academicYear: string;
  readonly studyYear: number;
  readonly semester: "I" | "II";
}

export interface TermValidationFailure {
  readonly success: false;
  readonly error: string;
  readonly fieldErrors: Record<string, string>;
}

export interface TermValidationSuccess {
  readonly success: true;
  readonly data: AcademicTermInput;
}

export type TermValidationResult =
  | TermValidationSuccess
  | TermValidationFailure;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function failure(fieldErrors: Record<string, string>): TermValidationFailure {
  return {
    success: false,
    error: Object.values(fieldErrors)[0] ?? "Please check the provided input.",
    fieldErrors,
  };
}

export function validateAcademicYear(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null;
  }

  const value = raw.trim();

  if (!ACADEMIC_YEAR_PATTERN.test(value)) {
    return null;
  }

  const [start, end] = value.split("/").map(Number);

  if (end !== start + 1) {
    return null;
  }

  return value;
}

export function validateTermInput(payload: unknown): TermValidationResult {
  if (!isPlainRecord(payload)) {
    return failure({});
  }

  const fieldErrors: Record<string, string> = {};

  const academicYear = validateAcademicYear(payload.academicYear);

  if (!academicYear) {
    fieldErrors.academicYear =
      "Academic year must look like 2025/2026 with consecutive years.";
  }

  const rawStudyYear =
    typeof payload.studyYear === "string" || typeof payload.studyYear === "number"
      ? Number(payload.studyYear)
      : Number.NaN;
  const studyYear = Number.isInteger(rawStudyYear) ? rawStudyYear : Number.NaN;

  if (!Number.isInteger(studyYear)) {
    fieldErrors.studyYear = "Study year must be a whole number.";
  } else if (studyYear < STUDY_YEAR_MIN || studyYear > STUDY_YEAR_MAX) {
    fieldErrors.studyYear = `Study year must be between ${STUDY_YEAR_MIN} and ${STUDY_YEAR_MAX}.`;
  }

  const semester = payload.semester;

  if (semester !== "I" && semester !== "II") {
    fieldErrors.semester = "Semester must be I or II.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return failure(fieldErrors);
  }

  return {
    success: true,
    data: {
      academicYear: academicYear as string,
      studyYear,
      semester: semester as "I" | "II",
    },
  };
}
