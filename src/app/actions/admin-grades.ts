"use server";

import { revalidatePath } from "next/cache";

import { validateGradeInput } from "@/lib/admin/grade-validation";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireStaff } from "@/server/dal/auth";

export interface AdminGradeState {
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

function revalidateGradeViews(gradeId?: string): void {
  revalidatePath("/admin/grades");
  revalidatePath("/admin/dashboard");
  revalidatePath("/dashboard");
  revalidatePath("/results");
  if (gradeId) {
    revalidatePath(`/admin/grades/${gradeId}`);
  }
}

export async function createGradeAction(
  _previousState: AdminGradeState,
  formData: FormData
): Promise<AdminGradeState> {
  const staff = await requireStaff();

  const validation = validateGradeInput({
    studentId: formData.get("studentId"),
    courseId: formData.get("courseId"),
    academicTermId: formData.get("academicTermId"),
    numericGrade: formData.get("numericGrade"),
    letterGrade: formData.get("letterGrade"),
    gradePoint: formData.get("gradePoint"),
  });

  if (!validation.success) {
    return { error: validation.error, fieldErrors: validation.fieldErrors };
  }

  try {
    const grade = await prisma.$transaction(async (tx) => {
      const created = await tx.grade.create({
        data: {
          ...validation.data,
          status: "DRAFT",
        },
        select: {
          id: true,
          student: { select: { studentId: true } },
          course: { select: { code: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          staffAccountId: staff.id,
          action: "GRADE_CREATED",
          entityType: "Grade",
          entityId: created.id,
          metadata: {
            studentId: created.student.studentId,
            courseCode: created.course.code,
            numericGrade: validation.data.numericGrade,
            letterGrade: validation.data.letterGrade,
            gradePoint: validation.data.gradePoint,
            status: "DRAFT",
          },
        },
      });

      return created;
    });

    revalidateGradeViews(grade.id);

    return {
      success:
        "Grade saved as a draft. It stays hidden from the student until it is published.",
      createdId: grade.id,
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        error:
          "A grade already exists for that student, course, and academic term.",
        fieldErrors: {
          courseId:
            "A grade already exists for that student, course, and academic term.",
        },
      };
    }

    console.error(
      "Grade creation failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return { error: "Unable to save the grade right now." };
  }
}

export async function updateGradeAction(
  _previousState: AdminGradeState,
  formData: FormData
): Promise<AdminGradeState> {
  const staff = await requireStaff();
  const id = String(formData.get("id") ?? "");

  if (!id) {
    return { error: "Grade record is required." };
  }

  const validation = validateGradeInput({
    studentId: formData.get("studentId"),
    courseId: formData.get("courseId"),
    academicTermId: formData.get("academicTermId"),
    numericGrade: formData.get("numericGrade"),
    letterGrade: formData.get("letterGrade"),
    gradePoint: formData.get("gradePoint"),
  });

  if (!validation.success) {
    return { error: validation.error, fieldErrors: validation.fieldErrors };
  }

  try {
    const existing = await prisma.grade.findUnique({
      where: { id },
      select: {
        id: true,
        numericGrade: true,
        letterGrade: true,
        gradePoint: true,
        status: true,
      },
    });

    if (!existing) {
      return { error: "Grade record not found." };
    }

    await prisma.$transaction([
      prisma.grade.update({
        where: { id },
        data: {
          ...validation.data,
          status: "DRAFT",
        },
      }),
      prisma.auditLog.create({
        data: {
          staffAccountId: staff.id,
          action: "GRADE_UPDATED",
          entityType: "Grade",
          entityId: id,
          metadata: {
            previous: {
              numericGrade: existing.numericGrade.toNumber(),
              letterGrade: existing.letterGrade,
              gradePoint: existing.gradePoint.toNumber(),
              status: existing.status,
            },
            updated: {
              numericGrade: validation.data.numericGrade,
              letterGrade: validation.data.letterGrade,
              gradePoint: validation.data.gradePoint,
              status: "DRAFT",
            },
          },
        },
      }),
    ]);

    revalidateGradeViews(id);

    return {
      success:
        "Grade updated and returned to draft. Publish it again when the correction is verified.",
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        error:
          "A grade already exists for that student, course, and academic term.",
        fieldErrors: {
          courseId:
            "A grade already exists for that student, course, and academic term.",
        },
      };
    }

    console.error(
      "Grade update failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return { error: "Unable to update the grade right now." };
  }
}

export async function publishGradeAction(
  _previousState: AdminGradeState,
  formData: FormData
): Promise<AdminGradeState> {
  return setGradeStatus(formData, "PUBLISHED");
}

export async function unpublishGradeAction(
  _previousState: AdminGradeState,
  formData: FormData
): Promise<AdminGradeState> {
  return setGradeStatus(formData, "DRAFT");
}

async function setGradeStatus(
  formData: FormData,
  status: "PUBLISHED" | "DRAFT"
): Promise<AdminGradeState> {
  const staff = await requireAdmin();
  const id = String(formData.get("id") ?? "");

  if (!id) {
    return { error: "Grade record is required." };
  }

  try {
    const existing = await prisma.grade.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        studentId: true,
        student: { select: { studentId: true } },
        course: { select: { code: true } },
      },
    });

    if (!existing) {
      return { error: "Grade record not found." };
    }

    if (existing.status === status) {
      return {
        success:
          status === "PUBLISHED"
            ? "This grade is already published."
            : "This grade is already a draft.",
      };
    }

    await prisma.$transaction([
      prisma.grade.update({ where: { id }, data: { status } }),
      prisma.auditLog.create({
        data: {
          staffAccountId: staff.id,
          action:
            status === "PUBLISHED" ? "GRADE_PUBLISHED" : "GRADE_UNPUBLISHED",
          entityType: "Grade",
          entityId: id,
          metadata: {
            studentId: existing.student.studentId,
            courseCode: existing.course.code,
            previousStatus: existing.status,
            status,
          },
        },
      }),
    ]);

    revalidateGradeViews(id);

    return {
      success:
        status === "PUBLISHED"
          ? "Grade published. The student can now see it."
          : "Grade unpublished and hidden from the student.",
    };
  } catch (error) {
    console.error(
      "Grade status update failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return { error: "Unable to change the grade status right now." };
  }
}
