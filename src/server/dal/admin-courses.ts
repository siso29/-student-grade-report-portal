import "server-only";

import { prisma } from "@/lib/prisma";
import { assertStaff } from "@/server/dal/auth";

export interface CourseListParams {
  readonly q?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

export interface CourseListItem {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly credits: number;
  readonly gradeCount: number;
  readonly updatedAt: Date;
}

export interface CourseListResult {
  readonly items: readonly CourseListItem[];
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
 * Paginated course catalogue search for staff. Read-only fields only.
 */
export async function listCourses(
  params: CourseListParams = {}
): Promise<CourseListResult> {
  await assertStaff();

  const q = (params.q ?? "").trim().slice(0, MAX_QUERY_LENGTH);
  const pageSize = normalizePageSize(params.pageSize);

  const where = q
    ? {
        OR: [
          { code: { contains: q, mode: "insensitive" as const } },
          { title: { contains: q, mode: "insensitive" as const } },
        ],
      }
    : {};

  const total = await prisma.course.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(normalizePage(params.page), pageCount);

  const courses = await prisma.course.findMany({
    where,
    orderBy: [{ code: "asc" }],
    skip: (page - 1) * pageSize,
    take: pageSize,
    select: {
      id: true,
      code: true,
      title: true,
      credits: true,
      updatedAt: true,
      _count: { select: { grades: true } },
    },
  });

  return {
    items: courses.map((course) => ({
      id: course.id,
      code: course.code,
      title: course.title,
      credits: course.credits,
      gradeCount: course._count.grades,
      updatedAt: course.updatedAt,
    })),
    total,
    page,
    pageSize,
    pageCount,
  };
}

export interface CourseDetail {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly credits: number;
  readonly gradeCount: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export async function getCourseDetail(
  id: string
): Promise<CourseDetail | null> {
  await assertStaff();

  const course = await prisma.course.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      title: true,
      credits: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { grades: true } },
    },
  });

  if (!course) {
    return null;
  }

  return {
    id: course.id,
    code: course.code,
    title: course.title,
    credits: course.credits,
    gradeCount: course._count.grades,
    createdAt: course.createdAt,
    updatedAt: course.updatedAt,
  };
}
