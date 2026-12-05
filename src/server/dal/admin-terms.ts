import "server-only";

import { prisma } from "@/lib/prisma";
import { assertStaff } from "@/server/dal/auth";

export interface TermListItem {
  readonly id: string;
  readonly academicYear: string;
  readonly studyYear: number;
  readonly semester: "I" | "II";
  readonly gradeCount: number;
  readonly summaryCount: number;
}

/**
 * Lists every academic term with grade/summary counts. Terms are ordered
 * newest academic year first, then by study year and semester.
 */
export async function listTerms(): Promise<readonly TermListItem[]> {
  await assertStaff();

  const terms = await prisma.academicTerm.findMany({
    orderBy: [
      { academicYear: "desc" },
      { studyYear: "asc" },
      { semester: "asc" },
    ],
    select: {
      id: true,
      academicYear: true,
      studyYear: true,
      semester: true,
      _count: { select: { grades: true, termSummaries: true } },
    },
  });

  return terms.map((term) => ({
    id: term.id,
    academicYear: term.academicYear,
    studyYear: term.studyYear,
    semester: term.semester,
    gradeCount: term._count.grades,
    summaryCount: term._count.termSummaries,
  }));
}

export interface TermDetail {
  readonly id: string;
  readonly academicYear: string;
  readonly studyYear: number;
  readonly semester: "I" | "II";
  readonly gradeCount: number;
  readonly summaryCount: number;
  readonly createdAt: Date;
}

export async function getTermDetail(id: string): Promise<TermDetail | null> {
  await assertStaff();

  const term = await prisma.academicTerm.findUnique({
    where: { id },
    select: {
      id: true,
      academicYear: true,
      studyYear: true,
      semester: true,
      createdAt: true,
      _count: { select: { grades: true, termSummaries: true } },
    },
  });

  if (!term) {
    return null;
  }

  return {
    id: term.id,
    academicYear: term.academicYear,
    studyYear: term.studyYear,
    semester: term.semester,
    gradeCount: term._count.grades,
    summaryCount: term._count.termSummaries,
    createdAt: term.createdAt,
  };
}
