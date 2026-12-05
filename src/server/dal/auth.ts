import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import type { StaffRole } from "@/generated/prisma/enums";
import {
  ADMIN_ONLY,
  ALL_STAFF_ROLES,
  authorizeStaff,
  authorizeStudent,
} from "@/lib/auth/authorization";
import { getStaffSession, getStudentSession } from "@/lib/auth/session";
import { ForbiddenError, UnauthenticatedError } from "@/server/dal/errors";

/**
 * Minimal identity shapes returned to the application.
 *
 * Never return password hashes, session tokens, or full database rows from
 * the DAL. Callers only receive what they need.
 */

export interface CurrentStudent {
  readonly id: string;
  readonly studentId: string;
  readonly fullName: string;
  readonly mustChangePassword: boolean;
  readonly isActive: boolean;
}

export interface CurrentStaff {
  readonly id: string;
  readonly username: string;
  readonly role: StaffRole;
}

/**
 * Resolves the authenticated student for the current request, or null.
 *
 * The student identity always comes from the server-side session cookie.
 * Callers must never accept a student ID from the browser for authorization.
 */
export const getCurrentStudent = cache(
  async (): Promise<CurrentStudent | null> => {
    const session = await getStudentSession();

    if (!session) {
      return null;
    }

    return {
      id: session.student.id,
      studentId: session.student.studentId,
      fullName: session.student.fullName,
      mustChangePassword: session.student.mustChangePassword,
      isActive: session.student.isActive,
    };
  }
);

/**
 * Resolves the authenticated staff member for the current request, or null.
 */
export const getCurrentStaff = cache(async (): Promise<CurrentStaff | null> => {
  const session = await getStaffSession();

  if (!session) {
    return null;
  }

  return {
    id: session.staffAccount.id,
    username: session.staffAccount.username,
    role: session.staffAccount.role,
  };
});

/**
 * Page/Server Action guard: redirects unauthenticated visitors to /login.
 */
export async function requireStudent(): Promise<CurrentStudent> {
  const result = authorizeStudent(await getCurrentStudent());

  if (!result.ok) {
    redirect("/login");
  }

  return result.value;
}

export async function requireStudentWithChangedPassword(): Promise<CurrentStudent> {
  const student = await requireStudent();

  if (student.mustChangePassword) {
    redirect("/settings/password");
  }

  return student;
}

/**
 * Page/Server Action guard for any staff member, optionally limited to roles.
 *
 * Unauthenticated visitors go to /login. Authenticated staff without the
 * required role are sent to the shared staff dashboard, which must use
 * requireStaff() (not requireAdmin()) so the redirect cannot loop.
 */
export async function requireStaff(
  allowedRoles: readonly StaffRole[] = ALL_STAFF_ROLES
): Promise<CurrentStaff> {
  const result = authorizeStaff(await getCurrentStaff(), allowedRoles);

  if (!result.ok) {
    if (result.reason === "UNAUTHENTICATED") {
      redirect("/admin/login");
    }

    redirect("/admin/dashboard");
  }

  return result.value;
}

/**
 * Page/Server Action guard for administrator-only screens.
 */
export function requireAdmin(): Promise<CurrentStaff> {
  return requireStaff(ADMIN_ONLY);
}

/**
 * Route Handler/service guard: throws a typed 401 instead of redirecting.
 */
export async function assertStudent(): Promise<CurrentStudent> {
  const result = authorizeStudent(await getCurrentStudent());

  if (!result.ok) {
    throw new UnauthenticatedError();
  }

  return result.value;
}

/**
 * Route Handler/service guard: throws a typed 401/403 instead of redirecting.
 */
export async function assertStaff(
  allowedRoles: readonly StaffRole[] = ALL_STAFF_ROLES
): Promise<CurrentStaff> {
  const result = authorizeStaff(await getCurrentStaff(), allowedRoles);

  if (!result.ok) {
    if (result.reason === "UNAUTHENTICATED") {
      throw new UnauthenticatedError();
    }

    throw new ForbiddenError();
  }

  return result.value;
}

/**
 * Route Handler/service guard for administrator-only operations.
 */
export function assertAdmin(): Promise<CurrentStaff> {
  return assertStaff(ADMIN_ONLY);
}
