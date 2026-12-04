import "server-only";

import { prisma } from "@/lib/prisma";
import {
  buildStudentResults,
  type GradeRow,
  type StudentTermResult,
  type TermSummaryRow,
} from "@/lib/grades/results";
import { assertAdmin } from "@/server/dal/auth";

type DecimalLike = { toNumber(): number };

function toNumber(value: DecimalLike): number {
  return value.toNumber();
}

function toNullableNumber(value: DecimalLike | null): number | null {
  return value === null ? null : value.toNumber();
}

export type StudentStatusFilter = "all" | "active" | "inactive";

export interface StudentListParams {
  readonly q?: string;
  readonly status?: StudentStatusFilter;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface StudentListItem {
  readonly id: string;
  readonly studentId: string;
  readonly fullName: string;
  readonly isActive: boolean;
  readonly createdAt: Date;
  readonly gradeCount: number;
}

export interface StudentListResult {
  readonly items: readonly StudentListItem[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly pageCount: number;
}

const DEFAULT_PAGE_SIZE = 20;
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
 * Paginated, server-side student search for administrators.
 *
 * Search runs against the database with case-insensitive matching on student ID
 * and full name. Only list fields are selected; password hashes are never
 * loaded.
 */
export async function listStudents(
  params: StudentListParams = {}
): Promise<StudentListResult> {
  await assertAdmin();

  const q = (params.q ?? "").trim().slice(0, MAX_QUERY_LENGTH);
  const status = params.status ?? "all";
  const pageSize = normalizePageSize(params.pageSize);

  const where = {
    ...(status === "active"
      ? { isActive: true }
      : status === "inactive"
        ? { isActive: false }
        : {}),
    ...(q
      ? {
          OR: [
            { studentId: { contains: q, mode: "insensitive" as const } },
            { fullName: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const total = await prisma.student.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(normalizePage(params.page), pageCount);

  const students = await prisma.student.findMany({
    where,
    orderBy: [{ studentId: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      studentId: true,
      fullName: true,
      isActive: true,
      createdAt: true,
      _count: { select: { grades: true } },
    },
  });

  return {
    items: students.map((student) => ({
      id: student.id,
      studentId: student.studentId,
      fullName: student.fullName,
      isActive: student.isActive,
      createdAt: student.createdAt,
      gradeCount: student._count.grades,
    })),
    total,
    page,
    pageSize,
    pageCount,
  };
}

export interface StudentAdminDetail {
  readonly id: string;
  readonly studentId: string;
  readonly fullName: string;
  readonly isActive: boolean;
  readonly createdAt: Date;
  readonly university: { readonly code: string; readonly name: string } | null;
  readonly campus: { readonly code: string; readonly name: string } | null;
  readonly gradeCount: number;
  readonly sessionCount: number;
  readonly results: readonly StudentTermResult[];
}

/**
 * Loads one student's administrative record and academic history.
 * Password hashes are deliberately excluded from the query.
 */
export async function getStudentAdminDetail(
  id: string
): Promise<StudentAdminDetail | null> {
  await assertAdmin();

  const student = await prisma.student.findUnique({
    where: { id },
    select: {
      id: true,
      studentId: true,
      fullName: true,
      isActive: true,
      createdAt: true,
      university: { select: { code: true, name: true } },
      campus: { select: { code: true, name: true } },
      grades: {
        select: {
          id: true,
          numericGrade: true,
          letterGrade: true,
          gradePoint: true,
          course: {
            select: { code: true, title: true, credits: true },
          },
          academicTerm: {
            select: {
              id: true,
              academicYear: true,
              studyYear: true,
              semester: true,
            },
          },
        },
      },
      termSummaries: {
        select: {
          previousTotalCredits: true,
          previousTotalGradePoints: true,
          previousGpa: true,
          previousLetterGrade: true,
          semesterTotalCredits: true,
          semesterTotalGradePoints: true,
          semesterGpa: true,
          semesterLetterGrade: true,
          cumulativeCredits: true,
          cumulativeGradePoints: true,
          cumulativeGpa: true,
          cumulativeLetterGrade: true,
          academicStanding: true,
          academicTerm: {
            select: {
              id: true,
              academicYear: true,
              studyYear: true,
              semester: true,
            },
          },
        },
      },
      _count: { select: { grades: true, sessions: true } },
    },
  });

  if (!student) {
    return null;
  }

  const gradeRows: GradeRow[] = student.grades.map((grade) => ({
    id: grade.id,
    courseCode: grade.course.code,
    courseTitle: grade.course.title,
    credits: grade.course.credits,
    numericGrade: toNumber(grade.numericGrade),
    letterGrade: grade.letterGrade,
    gradePoint: toNumber(grade.gradePoint),
    term: {
      id: grade.academicTerm.id,
      academicYear: grade.academicTerm.academicYear,
      studyYear: grade.academicTerm.studyYear,
      semester: grade.academicTerm.semester,
    },
  }));

  const summaryRows: TermSummaryRow[] = student.termSummaries.map((summary) => ({
    term: {
      id: summary.academicTerm.id,
      academicYear: summary.academicTerm.academicYear,
      studyYear: summary.academicTerm.studyYear,
      semester: summary.academicTerm.semester,
    },
    previousTotalCredits: summary.previousTotalCredits,
    previousTotalGradePoints: toNullableNumber(
      summary.previousTotalGradePoints
    ),
    previousGpa: toNullableNumber(summary.previousGpa),
    previousLetterGrade: summary.previousLetterGrade,
    semesterTotalCredits: summary.semesterTotalCredits,
    semesterTotalGradePoints: toNullableNumber(
      summary.semesterTotalGradePoints
    ),
    semesterGpa: toNullableNumber(summary.semesterGpa),
    semesterLetterGrade: summary.semesterLetterGrade,
    cumulativeCredits: summary.cumulativeCredits,
    cumulativeGradePoints: toNullableNumber(summary.cumulativeGradePoints),
    cumulativeGpa: toNullableNumber(summary.cumulativeGpa),
    cumulativeLetterGrade: summary.cumulativeLetterGrade,
    academicStanding: summary.academicStanding,
  }));

  return {
    id: student.id,
    studentId: student.studentId,
    fullName: student.fullName,
    isActive: student.isActive,
    createdAt: student.createdAt,
    university: student.university,
    campus: student.campus,
    gradeCount: student._count.grades,
    sessionCount: student._count.sessions,
    results: buildStudentResults(gradeRows, summaryRows),
  };
}
