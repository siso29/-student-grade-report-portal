/**
 * Pure planning for applying a validated grade import.
 *
 * The database service uses this to decide which students, courses, and terms
 * are involved before opening a transaction. It also rejects a file where the
 * same course code carries different titles or credits, which would otherwise
 * make the stored course ambiguous.
 *
 * This module performs no I/O.
 */

import type { ImportRowData } from "@/lib/import/grades";

export interface ImportCoursePlan {
  readonly code: string;
  readonly title: string;
  readonly credits: number;
}

export interface ImportTermPlan {
  readonly academicYear: string;
  readonly studyYear: number;
  readonly semester: "I" | "II";
}

export interface CourseConflict {
  readonly code: string;
  readonly titles: readonly string[];
  readonly credits: readonly number[];
}

export interface GradeImportPlan {
  readonly studentIds: readonly string[];
  readonly courses: readonly ImportCoursePlan[];
  readonly terms: readonly ImportTermPlan[];
  readonly rows: readonly ImportRowData[];
}

export type GradeImportPlanResult =
  | { readonly ok: true; readonly plan: GradeImportPlan }
  | { readonly ok: false; readonly reason: "empty" }
  | {
      readonly ok: false;
      readonly reason: "inconsistent_courses";
      readonly conflicts: readonly CourseConflict[];
    };

export function importTermKey(term: {
  readonly academicYear: string;
  readonly studyYear: number;
  readonly semester: string;
}): string {
  return `${term.academicYear}|${term.studyYear}|${term.semester}`;
}

export function planGradeImport(
  rows: readonly ImportRowData[]
): GradeImportPlanResult {
  if (rows.length === 0) {
    return { ok: false, reason: "empty" };
  }

  const studentIds = new Set<string>();
  const courses = new Map<string, ImportCoursePlan>();
  const terms = new Map<string, ImportTermPlan>();
  const conflicts = new Map<
    string,
    { titles: Set<string>; credits: Set<number> }
  >();

  for (const row of rows) {
    studentIds.add(row.studentId);

    const course = courses.get(row.courseCode);

    if (!course) {
      courses.set(row.courseCode, {
        code: row.courseCode,
        title: row.courseTitle,
        credits: row.credits,
      });
    } else if (
      course.title !== row.courseTitle ||
      course.credits !== row.credits
    ) {
      const conflict = conflicts.get(row.courseCode) ?? {
        titles: new Set([course.title]),
        credits: new Set([course.credits]),
      };

      conflict.titles.add(row.courseTitle);
      conflict.credits.add(row.credits);
      conflicts.set(row.courseCode, conflict);
    }

    const termKey = importTermKey(row);

    if (!terms.has(termKey)) {
      terms.set(termKey, {
        academicYear: row.academicYear,
        studyYear: row.studyYear,
        semester: row.semester,
      });
    }
  }

  if (conflicts.size > 0) {
    return {
      ok: false,
      reason: "inconsistent_courses",
      conflicts: [...conflicts.entries()].map(([code, conflict]) => ({
        code,
        titles: [...conflict.titles],
        credits: [...conflict.credits],
      })),
    };
  }

  return {
    ok: true,
    plan: {
      studentIds: [...studentIds],
      courses: [...courses.values()],
      terms: [...terms.values()],
      rows,
    },
  };
}
