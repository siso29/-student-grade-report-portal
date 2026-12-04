"use server";

import { revalidatePath } from "next/cache";

import { validateTermInput } from "@/lib/admin/term-validation";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/server/dal/auth";

export interface AdminTermState {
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

function revalidateTermViews(termId?: string): void {
  revalidatePath("/admin/terms");
  if (termId) {
    revalidatePath(`/admin/terms/${termId}`);
  }
}

export async function createTermAction(
  _previousState: AdminTermState,
  formData: FormData
): Promise<AdminTermState> {
  const staff = await requireAdmin();

  const validation = validateTermInput({
    academicYear: formData.get("academicYear"),
    studyYear: formData.get("studyYear"),
    semester: formData.get("semester"),
  });

  if (!validation.success) {
    return { error: validation.error, fieldErrors: validation.fieldErrors };
  }

  try {
    const term = await prisma.$transaction(async (tx) => {
      const created = await tx.academicTerm.create({
        data: validation.data,
        select: { id: true },
      });

      await tx.auditLog.create({
        data: {
          staffAccountId: staff.id,
          action: "TERM_CREATED",
          entityType: "AcademicTerm",
          entityId: created.id,
          metadata: {
            academicYear: validation.data.academicYear,
            studyYear: validation.data.studyYear,
            semester: validation.data.semester,
          },
        },
      });

      return created;
    });

    revalidateTermViews(term.id);

    return {
      success: `${validation.data.academicYear} · Year ${validation.data.studyYear} · Semester ${validation.data.semester} was added.`,
      createdId: term.id,
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        error: "That academic term already exists.",
        fieldErrors: {
          academicYear: "That academic term already exists.",
        },
      };
    }

    console.error(
      "Term creation failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return { error: "Unable to add the academic term right now." };
  }
}

export async function updateTermAction(
  _previousState: AdminTermState,
  formData: FormData
): Promise<AdminTermState> {
  const staff = await requireAdmin();
  const id = String(formData.get("id") ?? "");

  if (!id) {
    return { error: "Academic term is required." };
  }

  const validation = validateTermInput({
    academicYear: formData.get("academicYear"),
    studyYear: formData.get("studyYear"),
    semester: formData.get("semester"),
  });

  if (!validation.success) {
    return { error: validation.error, fieldErrors: validation.fieldErrors };
  }

  try {
    const existing = await prisma.academicTerm.findUnique({
      where: { id },
      select: {
        id: true,
        academicYear: true,
        studyYear: true,
        semester: true,
      },
    });

    if (!existing) {
      return { error: "Academic term not found." };
    }

    await prisma.$transaction([
      prisma.academicTerm.update({
        where: { id },
        data: validation.data,
      }),
      prisma.auditLog.create({
        data: {
          staffAccountId: staff.id,
          action: "TERM_UPDATED",
          entityType: "AcademicTerm",
          entityId: id,
          metadata: {
            previous: {
              academicYear: existing.academicYear,
              studyYear: existing.studyYear,
              semester: existing.semester,
            },
            updated: {
              academicYear: validation.data.academicYear,
              studyYear: validation.data.studyYear,
              semester: validation.data.semester,
            },
          },
        },
      }),
    ]);

    revalidateTermViews(id);

    return { success: "Academic term updated." };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        error: "That academic term already exists.",
        fieldErrors: {
          academicYear: "That academic term already exists.",
        },
      };
    }

    console.error(
      "Term update failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return { error: "Unable to update the academic term right now." };
  }
}
