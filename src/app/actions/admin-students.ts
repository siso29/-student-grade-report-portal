"use server";

import { revalidatePath } from "next/cache";

import {
  validateStudentCreateInput,
  validateStudentPasswordResetInput,
  validateStudentUpdateInput,
} from "@/lib/admin/student-validation";
import { hashPassword } from "@/lib/auth/crypto";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/server/dal/auth";

export interface AdminStudentState {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string>;
  createdId?: string;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: string }).code === "P2002"
  );
}

function revalidateStudentViews(studentId?: string): void {
  revalidatePath("/admin/students");
  revalidatePath("/admin/dashboard");
  if (studentId) {
    revalidatePath(`/admin/students/${studentId}`);
  }
}

export async function createStudentAction(
  _previousState: AdminStudentState,
  formData: FormData
): Promise<AdminStudentState> {
  const staff = await requireAdmin();

  const validation = validateStudentCreateInput({
    studentId: formData.get("studentId"),
    fullName: formData.get("fullName"),
    initialPassword: formData.get("initialPassword"),
  });

  if (!validation.success) {
    return { error: validation.error, fieldErrors: validation.fieldErrors };
  }

  try {
    const passwordHash = await hashPassword(validation.data.initialPassword);

    const student = await prisma.$transaction(async (tx) => {
      const created = await tx.student.create({
        data: {
          studentId: validation.data.studentId,
          fullName: validation.data.fullName,
          passwordHash,
          mustChangePassword: true,
          isActive: true,
        },
        select: { id: true, studentId: true, fullName: true },
      });

      await tx.auditLog.create({
        data: {
          staffAccountId: staff.id,
          action: "STUDENT_CREATED",
          entityType: "Student",
          entityId: created.id,
          metadata: {
            studentId: created.studentId,
            fullName: created.fullName,
          },
        },
      });

      return created;
    });

    revalidateStudentViews(student.id);

    return {
      success: `Student ${student.studentId} was registered. They must change the temporary password at first sign-in.`,
      createdId: student.id,
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        error: "That student ID is already registered.",
        fieldErrors: { studentId: "That student ID is already registered." },
      };
    }

    console.error(
      "Student creation failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return { error: "Unable to register the student right now." };
  }
}

export async function updateStudentAction(
  _previousState: AdminStudentState,
  formData: FormData
): Promise<AdminStudentState> {
  const staff = await requireAdmin();
  const id = String(formData.get("id") ?? "");

  if (!id) {
    return { error: "Student record is required." };
  }

  const validation = validateStudentUpdateInput({
    fullName: formData.get("fullName"),
  });

  if (!validation.success) {
    return { error: validation.error, fieldErrors: validation.fieldErrors };
  }

  try {
    const existing = await prisma.student.findUnique({
      where: { id },
      select: { id: true, fullName: true },
    });

    if (!existing) {
      return { error: "Student record not found." };
    }

    await prisma.$transaction([
      prisma.student.update({
        where: { id },
        data: { fullName: validation.data.fullName },
      }),
      prisma.auditLog.create({
        data: {
          staffAccountId: staff.id,
          action: "STUDENT_PROFILE_UPDATED",
          entityType: "Student",
          entityId: id,
          metadata: {
            field: "fullName",
            previous: existing.fullName,
            updated: validation.data.fullName,
          },
        },
      }),
    ]);

    revalidateStudentViews(id);

    return { success: "Student name updated." };
  } catch (error) {
    console.error(
      "Student update failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return { error: "Unable to update the student right now." };
  }
}

export async function setStudentActiveAction(
  _previousState: AdminStudentState,
  formData: FormData
): Promise<AdminStudentState> {
  const staff = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const activeValue = String(formData.get("active") ?? "");

  if (!id || (activeValue !== "true" && activeValue !== "false")) {
    return { error: "Invalid student status request." };
  }

  const active = activeValue === "true";

  try {
    const existing = await prisma.student.findUnique({
      where: { id },
      select: { id: true, isActive: true, studentId: true },
    });

    if (!existing) {
      return { error: "Student record not found." };
    }

    await prisma.$transaction(async (tx) => {
      await tx.student.update({
        where: { id },
        data: { isActive: active },
      });

      if (!active) {
        await tx.studentSession.deleteMany({ where: { studentId: id } });
      }

      await tx.auditLog.create({
        data: {
          staffAccountId: staff.id,
          action: active ? "STUDENT_ACTIVATED" : "STUDENT_DEACTIVATED",
          entityType: "Student",
          entityId: id,
          metadata: { studentId: existing.studentId },
        },
      });
    });

    revalidateStudentViews(id);

    return {
      success: active
        ? "Student account activated."
        : "Student account deactivated and all sessions revoked.",
    };
  } catch (error) {
    console.error(
      "Student status update failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return { error: "Unable to change the student status right now." };
  }
}

export async function resetStudentPasswordAction(
  _previousState: AdminStudentState,
  formData: FormData
): Promise<AdminStudentState> {
  const staff = await requireAdmin();
  const id = String(formData.get("id") ?? "");

  if (!id) {
    return { error: "Student record is required." };
  }

  const validation = validateStudentPasswordResetInput({
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!validation.success) {
    return { error: validation.error, fieldErrors: validation.fieldErrors };
  }

  try {
    const existing = await prisma.student.findUnique({
      where: { id },
      select: { id: true, studentId: true },
    });

    if (!existing) {
      return { error: "Student record not found." };
    }

    const passwordHash = await hashPassword(validation.data.newPassword);

    await prisma.$transaction(async (tx) => {
      await tx.student.update({
        where: { id },
        data: {
          passwordHash,
          mustChangePassword: true,
        },
      });

      await tx.studentSession.deleteMany({ where: { studentId: id } });

      await tx.auditLog.create({
        data: {
          staffAccountId: staff.id,
          action: "STUDENT_PASSWORD_RESET",
          entityType: "Student",
          entityId: id,
          metadata: { studentId: existing.studentId },
        },
      });
    });

    revalidateStudentViews(id);

    return {
      success:
        "Temporary password set. All student sessions were revoked; the student must change it at next sign-in.",
    };
  } catch (error) {
    console.error(
      "Student password reset failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return { error: "Unable to reset the password right now." };
  }
}
