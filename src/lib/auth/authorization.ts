import type { StaffRole } from "@/generated/prisma/enums";

/**
 * Framework-free authorization decisions.
 *
 * Keeping these rules pure makes them easy to unit test and lets both the
 * redirect-based page guards and the throw-based API guards share one source
 * of truth.
 */

export type GuardFailureReason = "UNAUTHENTICATED" | "FORBIDDEN";

export type GuardResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly reason: GuardFailureReason };

export const ALL_STAFF_ROLES: readonly StaffRole[] = Object.freeze([
  "ADMIN",
  "STAFF",
] as const);

export const ADMIN_ONLY: readonly StaffRole[] = Object.freeze(["ADMIN"] as const);

/**
 * A student is authorized when a valid session resolved to an active student.
 * Session validity (expiry, deactivation) is enforced by the session layer
 * before this function is called.
 */
export function authorizeStudent<T>(
  student: T | null | undefined
): GuardResult<T> {
  if (!student) {
    return { ok: false, reason: "UNAUTHENTICATED" };
  }

  return { ok: true, value: student };
}

/**
 * Returns true when the staff role is permitted by the supplied role list.
 */
export function isAllowedStaffRole(
  role: StaffRole,
  allowedRoles: readonly StaffRole[] = ALL_STAFF_ROLES
): boolean {
  return allowedRoles.includes(role);
}

/**
 * A staff member is authorized when a valid session resolved to an active
 * account whose role is in the allowed list.
 */
export function authorizeStaff<T extends { role: StaffRole }>(
  staff: T | null | undefined,
  allowedRoles: readonly StaffRole[] = ALL_STAFF_ROLES
): GuardResult<T> {
  if (!staff) {
    return { ok: false, reason: "UNAUTHENTICATED" };
  }

  if (!isAllowedStaffRole(staff.role, allowedRoles)) {
    return { ok: false, reason: "FORBIDDEN" };
  }

  return { ok: true, value: staff };
}
