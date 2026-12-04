/**
 * Framework-free validation for student-editable profile fields.
 *
 * Students may change only permitted identity fields. Academic records,
 * student IDs, account status, and administrative fields are never accepted
 * from this input.
 */

export const FULL_NAME_MIN_LENGTH = 2;
export const FULL_NAME_MAX_LENGTH = 120;

export interface StudentProfileInput {
  readonly fullName: string;
}

export interface ProfileValidationFailure {
  readonly success: false;
  readonly error: string;
  readonly fieldErrors: Record<string, string>;
}

export interface ProfileValidationSuccess {
  readonly success: true;
  readonly data: StudentProfileInput;
}

export type ProfileValidationResult =
  | ProfileValidationSuccess
  | ProfileValidationFailure;

const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/;
const FULL_NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function validateStudentProfileInput(
  payload: unknown
): ProfileValidationResult {
  if (!isPlainRecord(payload)) {
    return {
      success: false,
      error: "Invalid request body.",
      fieldErrors: {},
    };
  }

  const raw = payload.fullName;

  if (typeof raw !== "string") {
    return {
      success: false,
      error: "Full name is required.",
      fieldErrors: { fullName: "Full name is required." },
    };
  }

  const fullName = raw.trim().replace(/\s+/g, " ");

  if (fullName.length < FULL_NAME_MIN_LENGTH) {
    return {
      success: false,
      error: "Full name is required.",
      fieldErrors: { fullName: "Full name is required." },
    };
  }

  if (fullName.length > FULL_NAME_MAX_LENGTH) {
    return {
      success: false,
      error: `Full name must be at most ${FULL_NAME_MAX_LENGTH} characters.`,
      fieldErrors: {
        fullName: `Full name must be at most ${FULL_NAME_MAX_LENGTH} characters.`,
      },
    };
  }

  if (CONTROL_CHARS_REGEX.test(fullName) || !FULL_NAME_PATTERN.test(fullName)) {
    return {
      success: false,
      error:
        "Full name may contain letters, spaces, hyphens, apostrophes, and periods only.",
      fieldErrors: {
        fullName:
          "Full name may contain letters, spaces, hyphens, apostrophes, and periods only.",
      },
    };
  }

  return { success: true, data: { fullName } };
}
