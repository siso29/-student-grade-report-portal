/**
 * Framework-free validation for administrator student management.
 *
 * These rules are shared by the Server Actions that mutate student records.
 * Client-side form checks are convenience only; the Server Action always
 * re-validates the submitted FormData.
 */

import {
  validatePasswordStrength,
} from "@/lib/auth/validation";
import { validateStudentProfileInput } from "@/lib/profile/validation";

export const STUDENT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export interface StudentCreateInput {
  readonly studentId: string;
  readonly fullName: string;
  readonly initialPassword: string;
}

export interface StudentUpdateInput {
  readonly fullName: string;
}

export interface StudentPasswordResetInput {
  readonly newPassword: string;
  readonly confirmPassword: string;
}

export interface AdminValidationFailure {
  readonly success: false;
  readonly error: string;
  readonly fieldErrors: Record<string, string>;
}

export interface AdminValidationSuccess<T> {
  readonly success: true;
  readonly data: T;
}

export type AdminValidationResult<T> =
  | AdminValidationSuccess<T>
  | AdminValidationFailure;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function failure(fieldErrors: Record<string, string>): AdminValidationFailure {
  return {
    success: false,
    error: Object.values(fieldErrors)[0] ?? "Please check the provided input.",
    fieldErrors,
  };
}

function validateStudentId(
  raw: unknown
): { value: string } | { error: string } {
  if (typeof raw !== "string") {
    return { error: "Student ID is required." };
  }

  const value = raw.trim();

  if (value.length === 0) {
    return { error: "Student ID is required." };
  }

  if (!STUDENT_ID_PATTERN.test(value)) {
    return {
      error:
        "Student ID may contain letters, numbers, dots, underscores, and hyphens only.",
    };
  }

  return { value };
}

export function validateStudentCreateInput(
  payload: unknown
): AdminValidationResult<StudentCreateInput> {
  if (!isPlainRecord(payload)) {
    return failure({});
  }

  const fieldErrors: Record<string, string> = {};

  const idResult = validateStudentId(payload.studentId);
  const nameResult = validateStudentProfileInput({
    fullName: payload.fullName,
  });
  const passwordResult = validatePasswordStrength(
    payload.initialPassword,
    "Initial password"
  );

  if ("error" in idResult) {
    fieldErrors.studentId = idResult.error;
  }

  if (!nameResult.success) {
    fieldErrors.fullName =
      nameResult.fieldErrors.fullName ?? nameResult.error;
  }

  if ("error" in passwordResult) {
    fieldErrors.initialPassword = passwordResult.error;
  }

  if (
    Object.keys(fieldErrors).length > 0 ||
    !("value" in idResult) ||
    !nameResult.success ||
    !("value" in passwordResult)
  ) {
    return failure(fieldErrors);
  }

  return {
    success: true,
    data: {
      studentId: idResult.value,
      fullName: nameResult.data.fullName,
      initialPassword: passwordResult.value,
    },
  };
}

export function validateStudentUpdateInput(
  payload: unknown
): AdminValidationResult<StudentUpdateInput> {
  if (!isPlainRecord(payload)) {
    return failure({});
  }

  const nameResult = validateStudentProfileInput({
    fullName: payload.fullName,
  });

  if (!nameResult.success) {
    return failure({
      fullName: nameResult.fieldErrors.fullName ?? nameResult.error,
    });
  }

  return { success: true, data: { fullName: nameResult.data.fullName } };
}

export function validateStudentPasswordResetInput(
  payload: unknown
): AdminValidationResult<StudentPasswordResetInput> {
  if (!isPlainRecord(payload)) {
    return failure({});
  }

  const fieldErrors: Record<string, string> = {};
  const passwordResult = validatePasswordStrength(
    payload.newPassword,
    "Temporary password"
  );

  if ("error" in passwordResult) {
    fieldErrors.newPassword = passwordResult.error;
  }

  if (typeof payload.confirmPassword !== "string") {
    fieldErrors.confirmPassword = "Password confirmation is required.";
  } else if (
    "value" in passwordResult &&
    payload.confirmPassword !== passwordResult.value
  ) {
    fieldErrors.confirmPassword = "Passwords do not match.";
  }

  if (
    Object.keys(fieldErrors).length > 0 ||
    !("value" in passwordResult) ||
    typeof payload.confirmPassword !== "string"
  ) {
    return failure(fieldErrors);
  }

  return {
    success: true,
    data: {
      newPassword: passwordResult.value,
      confirmPassword: payload.confirmPassword,
    },
  };
}
