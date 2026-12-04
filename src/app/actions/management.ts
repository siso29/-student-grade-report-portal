"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getStaffSession } from "@/lib/auth/session";
import { hashPassword } from "@/lib/auth/crypto";
import { calculateGpa, gradeFromNumber, letterFromGpa } from "@/lib/grades";

export type ManagementState = { error?: string; success?: string };

async function requireStaff() {
  const session = await getStaffSession();
  if (!session) throw new Error("Unauthorized");
  return session;
}

async function requireAdmin() {
  const session = await requireStaff();
  if (session.staffAccount.role !== "ADMIN") {
    throw new Error("Administrator access required.");
  }
  return session;
}

async function recalculateSummary(studentId: string, academicTermId: string) {
  const term = await prisma.academicTerm.findUnique({
    where: { id: academicTermId },
  });
  if (!term) return;

  const allTerms = await prisma.academicTerm.findMany({
    orderBy: [
      { academicYear: "asc" },
      { studyYear: "asc" },
      { semester: "asc" },
    ],
  });
  const termIndex = allTerms.findIndex((item) => item.id === academicTermId);
  const previousTerms = allTerms.slice(0, termIndex);
  const termIds = allTerms.slice(0, termIndex + 1).map((item) => item.id);

  const [semesterGrades, cumulativeGrades, previousGrades] = await Promise.all([
    prisma.grade.findMany({
      where: { studentId, academicTermId },
      include: { course: true },
    }),
    prisma.grade.findMany({
      where: { studentId, academicTermId: { in: termIds } },
      include: { course: true },
    }),
    prisma.grade.findMany({
      where: {
        studentId,
        academicTermId: { in: previousTerms.map((item) => item.id) },
      },
      include: { course: true },
    }),
  ]);

  const mapGrade = (
    grade: (typeof semesterGrades)[number]
  ) => ({
    credits: grade.course.credits,
    gradePoint: Number(grade.gradePoint),
  });
  const semester = calculateGpa(semesterGrades.map(mapGrade));
  const cumulative = calculateGpa(cumulativeGrades.map(mapGrade));
  const previous = calculateGpa(previousGrades.map(mapGrade));

  await prisma.studentTermSummary.upsert({
    where: {
      studentId_academicTermId: { studentId, academicTermId },
    },
    create: {
      studentId,
      academicTermId,
      previousTotalCredits: previous.credits || null,
      previousTotalGradePoints: previous.gradePoints,
      previousGpa: previous.gpa,
      previousLetterGrade: previous.credits ? letterFromGpa(previous.gpa) : null,
      semesterTotalCredits: semester.credits,
      semesterTotalGradePoints: semester.gradePoints,
      semesterGpa: semester.gpa,
      semesterLetterGrade: semester.credits ? letterFromGpa(semester.gpa) : null,
      cumulativeCredits: cumulative.credits,
      cumulativeGradePoints: cumulative.gradePoints,
      cumulativeGpa: cumulative.gpa,
      cumulativeLetterGrade: cumulative.credits
        ? letterFromGpa(cumulative.gpa)
        : null,
      academicStanding: cumulative.gpa >= 2 ? "Good Standing" : "Probation",
    },
    update: {
      previousTotalCredits: previous.credits || null,
      previousTotalGradePoints: previous.gradePoints,
      previousGpa: previous.gpa,
      previousLetterGrade: previous.credits ? letterFromGpa(previous.gpa) : null,
      semesterTotalCredits: semester.credits,
      semesterTotalGradePoints: semester.gradePoints,
      semesterGpa: semester.gpa,
      semesterLetterGrade: semester.credits ? letterFromGpa(semester.gpa) : null,
      cumulativeCredits: cumulative.credits,
      cumulativeGradePoints: cumulative.gradePoints,
      cumulativeGpa: cumulative.gpa,
      cumulativeLetterGrade: cumulative.credits
        ? letterFromGpa(cumulative.gpa)
        : null,
      academicStanding: cumulative.gpa >= 2 ? "Good Standing" : "Probation",
    },
  });
}

export async function saveGrade(
  _previousState: ManagementState,
  formData: FormData
): Promise<ManagementState> {
  try {
    await requireStaff();
    const studentId = String(formData.get("studentId") ?? "");
    const courseId = String(formData.get("courseId") ?? "");
    const academicTermId = String(formData.get("academicTermId") ?? "");
    const numericGrade = Number(formData.get("numericGrade"));

    if (!studentId || !courseId || !academicTermId) {
      return { error: "Select a student, course, and academic term." };
    }
    if (!Number.isFinite(numericGrade) || numericGrade < 0 || numericGrade > 100) {
      return { error: "Grade must be between 0 and 100." };
    }

    const result = gradeFromNumber(numericGrade);
    await prisma.grade.upsert({
      where: {
        studentId_courseId_academicTermId: {
          studentId,
          courseId,
          academicTermId,
        },
      },
      create: {
        studentId,
        courseId,
        academicTermId,
        numericGrade: result.numericGrade,
        letterGrade: result.letterGrade,
        gradePoint: result.gradePoint,
      },
      update: {
        numericGrade: result.numericGrade,
        letterGrade: result.letterGrade,
        gradePoint: result.gradePoint,
      },
    });
    await recalculateSummary(studentId, academicTermId);
    revalidatePath("/staff");
    revalidatePath("/student");
    return { success: "Grade saved successfully." };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Unable to save grade.",
    };
  }
}

export async function createStudent(
  _previousState: ManagementState,
  formData: FormData
): Promise<ManagementState> {
  try {
    await requireAdmin();
    const studentId = String(formData.get("studentId") ?? "").trim();
    const fullName = String(formData.get("fullName") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    if (!studentId || !fullName) {
      return { error: "Student ID and full name are required." };
    }

    await prisma.student.upsert({
      where: { studentId },
      create: {
        studentId,
        fullName,
        passwordHash: password ? await hashPassword(password) : null,
        mustChangePassword: Boolean(password),
      },
      update: {
        fullName,
        ...(password
          ? {
              passwordHash: await hashPassword(password),
              mustChangePassword: true,
            }
          : {}),
      },
    });
    revalidatePath("/staff");
    return { success: "Student saved successfully." };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : "Unable to save student.",
    };
  }
}
