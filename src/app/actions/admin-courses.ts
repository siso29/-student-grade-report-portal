"use server";

import { revalidatePath } from "next/cache";

import { validateCourseInput } from "@/lib/admin/course-validation";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/server/dal/auth";

export interface AdminCourseState {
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

function revalidateCourseViews(courseId?: string): void {
  revalidatePath("/admin/courses");
  if (courseId) {
    revalidatePath(`/admin/courses/${courseId}`);
  }
}

export async function createCourseAction(
  _previousState: AdminCourseState,
  formData: FormData
): Promise<AdminCourseState> {
  const staff = await requireAdmin();

  const validation = validateCourseInput({
    code: formData.get("code"),
    title: formData.get("title"),
    credits: formData.get("credits"),
  });

  if (!validation.success) {
    return { error: validation.error, fieldErrors: validation.fieldErrors };
  }

  try {
    const course = await prisma.$transaction(async (tx) => {
      const created = await tx.course.create({
        data: validation.data,
        select: { id: true, code: true },
      });

      await tx.auditLog.create({
        data: {
          staffAccountId: staff.id,
          action: "COURSE_CREATED",
          entityType: "Course",
          entityId: created.id,
          metadata: {
            code: created.code,
            title: validation.data.title,
            credits: validation.data.credits,
          },
        },
      });

      return created;
    });

    revalidateCourseViews(course.id);

    return {
      success: `Course ${course.code} was added to the catalogue.`,
      createdId: course.id,
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        error: "A course with that code already exists.",
        fieldErrors: { code: "A course with that code already exists." },
      };
    }

    console.error(
      "Course creation failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return { error: "Unable to add the course right now." };
  }
}

export async function updateCourseAction(
  _previousState: AdminCourseState,
  formData: FormData
): Promise<AdminCourseState> {
  const staff = await requireAdmin();
  const id = String(formData.get("id") ?? "");

  if (!id) {
    return { error: "Course record is required." };
  }

  const validation = validateCourseInput({
    code: formData.get("code"),
    title: formData.get("title"),
    credits: formData.get("credits"),
  });

  if (!validation.success) {
    return { error: validation.error, fieldErrors: validation.fieldErrors };
  }

  try {
    const existing = await prisma.course.findUnique({
      where: { id },
      select: {
        id: true,
        code: true,
        title: true,
        credits: true,
      },
    });

    if (!existing) {
      return { error: "Course record not found." };
    }

    await prisma.$transaction([
      prisma.course.update({
        where: { id },
        data: validation.data,
      }),
      prisma.auditLog.create({
        data: {
          staffAccountId: staff.id,
          action: "COURSE_UPDATED",
          entityType: "Course",
          entityId: id,
          metadata: {
            previous: {
              code: existing.code,
              title: existing.title,
              credits: existing.credits,
            },
            updated: {
              code: validation.data.code,
              title: validation.data.title,
              credits: validation.data.credits,
            },
          },
        },
      }),
    ]);

    revalidateCourseViews(id);

    return { success: "Course details updated." };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        error: "A course with that code already exists.",
        fieldErrors: { code: "A course with that code already exists." },
      };
    }

    console.error(
      "Course update failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return { error: "Unable to update the course right now." };
  }
}
