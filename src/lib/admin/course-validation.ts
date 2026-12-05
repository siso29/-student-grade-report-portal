/**
 * Framework-free validation for course catalogue management.
 *
 * Course codes are the stable academic key used by grade imports and grade
 * records, so the rules are strict and shared by every Server Action.
 */

export const COURSE_CODE_PATTERN = /^[A-Za-z][A-Za-z0-9._-]{1,19}$/;
export const COURSE_TITLE_MAX_LENGTH = 160;
export const COURSE_CREDITS_MIN = 1;
export const COURSE_CREDITS_MAX = 12;

export interface CourseInput {
  readonly code: string;
  readonly title: string;
  readonly credits: number;
}

export interface CourseValidationFailure {
  readonly success: false;
  readonly error: string;
  readonly fieldErrors: Record<string, string>;
}

export interface CourseValidationSuccess {
  readonly success: true;
  readonly data: CourseInput;
}

export type CourseValidationResult =
  | CourseValidationSuccess
  | CourseValidationFailure;

const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function failure(fieldErrors: Record<string, string>): CourseValidationFailure {
  return {
    success: false,
    error: Object.values(fieldErrors)[0] ?? "Please check the provided input.",
    fieldErrors,
  };
}

export function validateCourseInput(
  payload: unknown
): CourseValidationResult {
  if (!isPlainRecord(payload)) {
    return failure({});
  }

  const fieldErrors: Record<string, string> = {};

  const rawCode = payload.code;
  const code =
    typeof rawCode === "string" ? rawCode.trim().toUpperCase() : "";

  if (code.length === 0) {
    fieldErrors.code = "Course code is required.";
  } else if (!COURSE_CODE_PATTERN.test(code)) {
    fieldErrors.code =
      "Course code must start with a letter and may contain letters, numbers, dots, underscores, and hyphens (2–20 characters).";
  }

  const rawTitle = payload.title;
  const title =
    typeof rawTitle === "string"
      ? rawTitle.trim().replace(/\s+/g, " ")
      : "";

  if (title.length === 0) {
    fieldErrors.title = "Course title is required.";
  } else if (title.length > COURSE_TITLE_MAX_LENGTH) {
    fieldErrors.title = `Course title must be at most ${COURSE_TITLE_MAX_LENGTH} characters.`;
  } else if (CONTROL_CHARS_REGEX.test(title) || /[<>]/.test(title)) {
    fieldErrors.title = "Course title contains invalid characters.";
  }

  const rawCredits =
    typeof payload.credits === "string" || typeof payload.credits === "number"
      ? Number(payload.credits)
      : Number.NaN;
  const credits = Number.isInteger(rawCredits) ? rawCredits : Number.NaN;

  if (!Number.isInteger(credits)) {
    fieldErrors.credits = "Credit hours must be a whole number.";
  } else if (credits < COURSE_CREDITS_MIN || credits > COURSE_CREDITS_MAX) {
    fieldErrors.credits = `Credit hours must be between ${COURSE_CREDITS_MIN} and ${COURSE_CREDITS_MAX}.`;
  }

  if (Object.keys(fieldErrors).length > 0) {
    return failure(fieldErrors);
  }

  return { success: true, data: { code, title, credits } };
}
