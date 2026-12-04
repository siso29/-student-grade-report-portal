/**
 * Framework-free validation for manual grade entry and correction.
 *
 * The portal never derives letter grades or grade points from a numeric mark.
 * Official values are entered or imported as supplied, so each field is
 * validated independently and only basic range/format rules are enforced.
 */

export const LETTER_GRADE_PATTERN = /^[A-F][+-]?$/;
export const NUMERIC_GRADE_MIN = 0;
export const NUMERIC_GRADE_MAX = 100;
export const GRADE_POINT_MIN = 0;
export const GRADE_POINT_MAX = 5;

export interface GradeInput {
  readonly studentId: string;
  readonly courseId: string;
  readonly academicTermId: string;
  readonly numericGrade: number;
  readonly letterGrade: string;
  readonly gradePoint: number;
}

export interface GradeValidationFailure {
  readonly success: false;
  readonly error: string;
  readonly fieldErrors: Record<string, string>;
}

export interface GradeValidationSuccess {
  readonly success: true;
  readonly data: GradeInput;
}

export type GradeValidationResult =
  | GradeValidationSuccess
  | GradeValidationFailure;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function failure(fieldErrors: Record<string, string>): GradeValidationFailure {
  return {
    success: false,
    error: Object.values(fieldErrors)[0] ?? "Please check the provided input.",
    fieldErrors,
  };
}

function readId(
  raw: unknown,
  field: string,
  label: string,
  fieldErrors: Record<string, string>
): string {
  const value = typeof raw === "string" ? raw.trim() : "";

  if (value.length === 0 || value.length > 64) {
    fieldErrors[field] = `${label} is required.`;
  }

  return value;
}

function readDecimal(
  raw: unknown,
  field: string,
  label: string,
  min: number,
  max: number,
  fieldErrors: Record<string, string>
): number {
  const value =
    typeof raw === "string" || typeof raw === "number"
      ? Number(raw)
      : Number.NaN;

  if (!Number.isFinite(value)) {
    fieldErrors[field] = `${label} must be a number.`;
    return Number.NaN;
  }

  if (value < min || value > max) {
    fieldErrors[field] = `${label} must be between ${min} and ${max}.`;
    return Number.NaN;
  }

  if (Math.abs(Math.round(value * 100) - value * 100) > 1e-9) {
    fieldErrors[field] = `${label} may have at most two decimal places.`;
    return Number.NaN;
  }

  return value;
}

export function validateGradeInput(payload: unknown): GradeValidationResult {
  if (!isPlainRecord(payload)) {
    return failure({});
  }

  const fieldErrors: Record<string, string> = {};

  const studentId = readId(
    payload.studentId,
    "studentId",
    "Student",
    fieldErrors
  );
  const courseId = readId(payload.courseId, "courseId", "Course", fieldErrors);
  const academicTermId = readId(
    payload.academicTermId,
    "academicTermId",
    "Academic term",
    fieldErrors
  );

  const numericGrade = readDecimal(
    payload.numericGrade,
    "numericGrade",
    "Numeric grade",
    NUMERIC_GRADE_MIN,
    NUMERIC_GRADE_MAX,
    fieldErrors
  );

  const rawLetter =
    typeof payload.letterGrade === "string"
      ? payload.letterGrade.trim().toUpperCase()
      : "";
  const letterGrade = rawLetter;

  if (letterGrade.length === 0) {
    fieldErrors.letterGrade = "Letter grade is required.";
  } else if (!LETTER_GRADE_PATTERN.test(letterGrade)) {
    fieldErrors.letterGrade =
      "Letter grade must be A–F with an optional + or -.";
  }

  const gradePoint = readDecimal(
    payload.gradePoint,
    "gradePoint",
    "Grade point",
    GRADE_POINT_MIN,
    GRADE_POINT_MAX,
    fieldErrors
  );

  if (Object.keys(fieldErrors).length > 0) {
    return failure(fieldErrors);
  }

  return {
    success: true,
    data: {
      studentId,
      courseId,
      academicTermId,
      numericGrade,
      letterGrade,
      gradePoint,
    },
  };
}
