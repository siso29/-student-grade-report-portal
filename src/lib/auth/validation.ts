export const IDENTIFIER_MIN_LENGTH = 1;
export const IDENTIFIER_MAX_LENGTH = 64;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export interface ValidationFailure {
  success: false;
  error: string;
  fieldErrors: Record<string, string>;
}

export interface ValidationSuccess<T> {
  success: true;
  data: T;
}

export type ValidationResult<T> = ValidationSuccess<T> | ValidationFailure;

export interface StudentLoginInput {
  studentId: string;
  password: string;
}

export interface StaffLoginInput {
  username: string;
  password: string;
}

export interface ChangePasswordInput {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

const CONTROL_CHARS_REGEX = /[\u0000-\u001F\u007F]/;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateIdentifier(
  raw: unknown,
  label: string
): { value: string } | { error: string } {
  if (typeof raw !== "string") {
    return { error: `${label} is required.` };
  }

  const normalized = raw.trim();

  if (normalized.length < IDENTIFIER_MIN_LENGTH) {
    return { error: `${label} is required.` };
  }

  if (normalized.length > IDENTIFIER_MAX_LENGTH) {
    return {
      error: `${label} must be at most ${IDENTIFIER_MAX_LENGTH} characters.`,
    };
  }

  if (CONTROL_CHARS_REGEX.test(normalized)) {
    return { error: `${label} contains invalid characters.` };
  }

  return { value: normalized };
}

function validateLoginPassword(
  raw: unknown,
  label = "Password"
): { value: string } | { error: string } {
  if (typeof raw !== "string" || raw.length === 0) {
    return { error: `${label} is required.` };
  }

  if (raw.length > PASSWORD_MAX_LENGTH) {
    return {
      error: `${label} must be at most ${PASSWORD_MAX_LENGTH} characters.`,
    };
  }

  return { value: raw };
}

/**
 * Validates a new password against baseline security strength rules.
 */
export function validatePasswordStrength(
  raw: unknown,
  label = "New password"
): { value: string } | { error: string } {
  if (typeof raw !== "string" || raw.length === 0) {
    return { error: `${label} is required.` };
  }

  if (raw.length < PASSWORD_MIN_LENGTH) {
    return {
      error: `${label} must be at least ${PASSWORD_MIN_LENGTH} characters.`,
    };
  }

  if (raw.length > PASSWORD_MAX_LENGTH) {
    return {
      error: `${label} must be at most ${PASSWORD_MAX_LENGTH} characters.`,
    };
  }

  if (
    !/[a-z]/.test(raw) ||
    !/[A-Z]/.test(raw) ||
    !/[0-9]/.test(raw)
  ) {
    return {
      error: `${label} must include uppercase, lowercase, and numeric characters.`,
    };
  }

  return { value: raw };
}

function buildFailure(
  fieldErrors: Record<string, string>,
  fallbackMessage = "Please check the provided input."
): ValidationFailure {
  const firstError = Object.values(fieldErrors)[0] ?? fallbackMessage;
  return {
    success: false,
    error: firstError,
    fieldErrors,
  };
}

function validateLoginFields(
  payload: unknown,
  identifierKey: string,
  identifierLabel: string
): ValidationResult<{ identifier: string; password: string }> {
  if (!isPlainRecord(payload)) {
    return buildFailure({}, "Invalid request body.");
  }

  const fieldErrors: Record<string, string> = {};
  const identifierResult = validateIdentifier(
    payload[identifierKey],
    identifierLabel
  );
  const passwordResult = validateLoginPassword(payload.password);

  if ("error" in identifierResult) {
    fieldErrors[identifierKey] = identifierResult.error;
  }

  if ("error" in passwordResult) {
    fieldErrors.password = passwordResult.error;
  }

  if (
    Object.keys(fieldErrors).length > 0 ||
    !("value" in identifierResult) ||
    !("value" in passwordResult)
  ) {
    return buildFailure(fieldErrors);
  }

  return {
    success: true,
    data: {
      identifier: identifierResult.value,
      password: passwordResult.value,
    },
  };
}

/**
 * Validates and normalizes student login credentials.
 */
export function validateStudentLoginInput(
  payload: unknown
): ValidationResult<StudentLoginInput> {
  const result = validateLoginFields(payload, "studentId", "Student ID");

  if (!result.success) {
    return result;
  }

  return {
    success: true,
    data: {
      studentId: result.data.identifier.toUpperCase(),
      password: result.data.password,
    },
  };
}

/**
 * Validates and normalizes staff login credentials.
 */
export function validateStaffLoginInput(
  payload: unknown
): ValidationResult<StaffLoginInput> {
  const result = validateLoginFields(payload, "username", "Username");

  if (!result.success) {
    return result;
  }

  return {
    success: true,
    data: {
      username: result.data.identifier,
      password: result.data.password,
    },
  };
}

/**
 * Validates a password change request, ensuring strength and confirmation match.
 */
export function validateChangePasswordInput(
  payload: unknown
): ValidationResult<ChangePasswordInput> {
  if (!isPlainRecord(payload)) {
    return buildFailure({}, "Invalid request body.");
  }

  const fieldErrors: Record<string, string> = {};
  const currentResult = validateLoginPassword(
    payload.currentPassword,
    "Current password"
  );
  const newResult = validatePasswordStrength(payload.newPassword, "New password");

  if ("error" in currentResult) {
    fieldErrors.currentPassword = currentResult.error;
  }

  if ("error" in newResult) {
    fieldErrors.newPassword = newResult.error;
  } else if (
    "value" in currentResult &&
    newResult.value === currentResult.value
  ) {
    fieldErrors.newPassword =
      "New password must be different from the current password.";
  }

  if (
    typeof payload.confirmPassword !== "string" ||
    payload.confirmPassword.length === 0
  ) {
    fieldErrors.confirmPassword = "Password confirmation is required.";
  } else if (
    "value" in newResult &&
    payload.confirmPassword !== newResult.value
  ) {
    fieldErrors.confirmPassword = "Passwords do not match.";
  }

  if (
    Object.keys(fieldErrors).length > 0 ||
    !("value" in currentResult) ||
    !("value" in newResult) ||
    typeof payload.confirmPassword !== "string"
  ) {
    return buildFailure(fieldErrors);
  }

  return {
    success: true,
    data: {
      currentPassword: currentResult.value,
      newPassword: newResult.value,
      confirmPassword: payload.confirmPassword,
    },
  };
}
