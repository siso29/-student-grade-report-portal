import "server-only";

import { prisma } from "@/lib/prisma";
import { assertStaff } from "@/server/dal/auth";

export type GradeStatusFilter = "all" | "draft" | "published";

export interface GradeListParams {
  readonly q?: string;
  readonly termId?: string;
  readonly status?: GradeStatusFilter;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface GradeListItem {
  readonly id: string;
  readonly studentId: string;
  readonly studentName: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly academicYear: string;
  readonly studyYear: number;
  readonly semester: "I" | "II";
  readonly numericGrade: number;
  readonly letterGrade: string;
  readonly gradePoint: number;
  readonly status: "DRAFT" | "PUBLISHED";
  readonly updatedAt: Date;
}

export interface GradeListResult {
  readonly items: readonly GradeListItem[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly pageCount: number;
}

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;
const MAX_QUERY_LENGTH = 100;

function normalizePage(value: number | undefined): number {
  if (!value || !Number.isFinite(value) || value < 1) {
    return 1;
  }

  return Math.trunc(value);
}

function normalizePageSize(value: number | undefined): number {
  if (!value || !Number.isFinite(value) || value < 1) {
    return DEFAULT_PAGE_SIZE;
  }

  return Math.min(MAX_PAGE_SIZE, Math.trunc(value));
}

/**
 * Paginated grade search for staff. Draft and published rows are both shown;
 * only students are restricted to published rows.
 */
export async function listGrades(
  params: GradeListParams = {}
): Promise<GradeListResult> {
  await assertStaff();

  const q = (params.q ?? "").trim().slice(0, MAX_QUERY_LENGTH);
  const status = params.status ?? "all";
  const pageSize = normalizePageSize(params.pageSize);

  const where = {
    ...(status === "draft"
      ? { status: "DRAFT" as const }
      : status === "published"
        ? { status: "PUBLISHED" as const }
        : {}),
    ...(params.termId ? { academicTermId: params.termId } : {}),
    ...(q
      ? {
          OR: [
            {
              student: {
                studentId: { contains: q, mode: "insensitive" as const },
              },
            },
            {
              student: {
                fullName: { contains: q, mode: "insensitive" as const },
              },
            },
            {
              course: {
                code: { contains: q, mode: "insensitive" as const },
              },
            },
            {
              course: {
                title: { contains: q, mode: "insensitive" as const },
              },
            },
          ],
        }
      : {}),
  };

  const total = await prisma.grade.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(normalizePage(params.page), pageCount);

  const grades = await prisma.grade.findMany({
    where,
    orderBy: [
      { academicTerm: { academicYear: "desc" } },
      { student: { studentId: "asc" } },
      { course: { code: "asc" } },
    ],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      numericGrade: true,
      letterGrade: true,
      gradePoint: true,
      status: true,
      updatedAt: true,
      student: { select: { studentId: true, fullName: true } },
      course: { select: { code: true, title: true } },
      academicTerm: {
        select: { academicYear: true, studyYear: true, semester: true },
      },
    },
  });

  return {
    items: grades.map((grade) => ({
      id: grade.id,
      studentId: grade.student.studentId,
      studentName: grade.student.fullName,
      courseCode: grade.course.code,
      courseTitle: grade.course.title,
      academicYear: grade.academicTerm.academicYear,
      studyYear: grade.academicTerm.studyYear,
      semester: grade.academicTerm.semester,
      numericGrade: grade.numericGrade.toNumber(),
      letterGrade: grade.letterGrade,
      gradePoint: grade.gradePoint.toNumber(),
      status: grade.status,
      updatedAt: grade.updatedAt,
    })),
    total,
    page,
    pageSize,
    pageCount,
  };
}

export interface GradeDetail {
  readonly id: string;
  readonly studentId: string;
  readonly studentName: string;
  readonly studentNumber: string;
  readonly courseId: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly academicTermId: string;
  readonly academicYear: string;
  readonly studyYear: number;
  readonly semester: "I" | "II";
  readonly numericGrade: number;
  readonly letterGrade: string;
  readonly gradePoint: number;
  readonly status: "DRAFT" | "PUBLISHED";
  readonly updatedAt: Date;
}

export async function getGradeDetail(id: string): Promise<GradeDetail | null> {
  await assertStaff();

  const grade = await prisma.grade.findUnique({
    where: { id },
    select: {
      id: true,
      numericGrade: true,
      letterGrade: true,
      gradePoint: true,
      status: true,
      updatedAt: true,
      student: { select: { id: true, studentId: true, fullName: true } },
      course: { select: { id: true, code: true, title: true } },
      academicTerm: {
        select: {
          id: true,
          academicYear: true,
          studyYear: true,
          semester: true,
        },
      },
    },
  });

  if (!grade) {
    return null;
  }

  return {
    id: grade.id,
    studentId: grade.student.id,
    studentName: grade.student.fullName,
    studentNumber: grade.student.studentId,
    courseId: grade.course.id,
    courseCode: grade.course.code,
    courseTitle: grade.course.title,
    academicTermId: grade.academicTerm.id,
    academicYear: grade.academicTerm.academicYear,
    studyYear: grade.academicTerm.studyYear,
    semester: grade.academicTerm.semester,
    numericGrade: grade.numericGrade.toNumber(),
    letterGrade: grade.letterGrade,
    gradePoint: grade.gradePoint.toNumber(),
    status: grade.status,
    updatedAt: grade.updatedAt,
  };
}

export interface GradeFormOption {
  readonly id: string;
  readonly label: string;
}

export interface GradeFormOptions {
  readonly students: readonly GradeFormOption[];
  readonly courses: readonly GradeFormOption[];
  readonly terms: readonly GradeFormOption[];
  readonly selectedTermId: string | null;
}

const MAX_OPTIONS = 1000;

/**
 * Options for the manual grade form. Lists are bounded so a pathological
 * database cannot produce an unbounded page.
 */
export async function getGradeFormOptions(): Promise<GradeFormOptions> {
  await assertStaff();

  const [students, courses, terms] = await Promise.all([
    prisma.student.findMany({
      where: { isActive: true },
      orderBy: [{ studentId: "asc" }],
      take: MAX_OPTIONS,
      select: { id: true, studentId: true, fullName: true },
    }),
    prisma.course.findMany({
      orderBy: [{ code: "asc" }],
      take: MAX_OPTIONS,
      select: { id: true, code: true, title: true },
    }),
    prisma.academicTerm.findMany({
      orderBy: [
        { academicYear: "desc" },
        { studyYear: "asc" },
        { semester: "asc" },
      ],
      take: MAX_OPTIONS,
      select: {
        id: true,
        academicYear: true,
        studyYear: true,
        semester: true,
      },
    }),
  ]);

  return {
    students: students.map((student) => ({
      id: student.id,
      label: `${student.studentId} · ${student.fullName}`,
    })),
    courses: courses.map((course) => ({
      id: course.id,
      label: `${course.code} · ${course.title}`,
    })),
    terms: terms.map((term) => ({
      id: term.id,
      label: `${term.academicYear} · Year ${term.studyYear} · Semester ${term.semester}`,
    })),
    selectedTermId: terms[0]?.id ?? null,
  };
}

export interface GradeCounts {
  readonly total: number;
  readonly drafts: number;
  readonly published: number;
}

export async function getGradeCounts(): Promise<GradeCounts> {
  await assertStaff();

  const [total, drafts, published] = await Promise.all([
    prisma.grade.count(),
    prisma.grade.count({ where: { status: "DRAFT" } }),
    prisma.grade.count({ where: { status: "PUBLISHED" } }),
  ]);

  return { total, drafts, published };
}
