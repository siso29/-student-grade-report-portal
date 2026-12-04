import "server-only";

import {
  importTermKey,
  planGradeImport,
  type CourseConflict,
} from "@/lib/import/apply";
import type { ImportRowData } from "@/lib/import/grades";
import { prisma } from "@/lib/prisma";

export interface ApplyGradeImportInput {
  /** Internal staff id from the server session. */
  readonly staffId: string;
  /** Original CSV filename, used for the import batch record. */
  readonly source: string;
  readonly rows: readonly ImportRowData[];
  readonly ipAddress: string;
}

export interface GradeImportSummary {
  readonly totalRows: number;
  readonly students: number;
  readonly courses: number;
  readonly terms: number;
  readonly gradesUpserted: number;
}

export type ApplyGradeImportResult =
  | {
      readonly status: "applied";
      readonly batchId: string;
      readonly summary: GradeImportSummary;
    }
  | { readonly status: "empty" }
  | {
      readonly status: "inconsistent_courses";
      readonly conflicts: readonly CourseConflict[];
    }
  | {
      readonly status: "unknown_students";
      readonly studentIds: readonly string[];
    }
  | { readonly status: "account_unavailable" };

function requireId(
  map: Map<string, { id: string }>,
  key: string,
  label: string
): string {
  const value = map.get(key)?.id;

  if (!value) {
    throw new Error(`Resolved ${label} is missing for "${key}".`);
  }

  return value;
}

/**
 * Applies validated grade rows in a single transaction.
 *
 * - Students must already exist and be active; they are never created here.
 * - If the staff account has a university, students must belong to it.
 * - Courses and academic terms are created only when absent; existing course
 *   titles/credits are left untouched.
 * - Grades are upserted as drafts, so re-running the same file is idempotent,
 *   updates corrected marks, and never publishes anything automatically.
 * - An ImportBatch and AuditLog entry are written with the same transaction.
 */
export async function applyGradeImport(
  input: ApplyGradeImportInput
): Promise<ApplyGradeImportResult> {
  const planned = planGradeImport(input.rows);

  if (!planned.ok) {
    if (planned.reason === "empty") {
      return { status: "empty" };
    }

    return {
      status: "inconsistent_courses",
      conflicts: planned.conflicts,
    };
  }

  const { plan } = planned;

  return prisma.$transaction(
    async (tx) => {
      const staff = await tx.staffAccount.findUnique({
        where: { id: input.staffId },
        select: {
          id: true,
          universityId: true,
          isActive: true,
        },
      });

      if (!staff || !staff.isActive) {
        return { status: "account_unavailable" } as const;
      }

      const students = await tx.student.findMany({
        where: {
          studentId: { in: [...plan.studentIds] },
          isActive: true,
          ...(staff.universityId
            ? { universityId: staff.universityId }
            : {}),
        },
        select: {
          id: true,
          studentId: true,
        },
      });

      const studentIds = new Set(students.map((student) => student.studentId));
      const unknownStudentIds = plan.studentIds.filter(
        (studentId) => !studentIds.has(studentId)
      );

      if (unknownStudentIds.length > 0) {
        return {
          status: "unknown_students",
          studentIds: unknownStudentIds,
        } as const;
      }

      await tx.course.createMany({
        data: plan.courses.map((course) => ({
          code: course.code,
          title: course.title,
          credits: course.credits,
        })),
        skipDuplicates: true,
      });

      const storedCourses = await tx.course.findMany({
        where: { code: { in: plan.courses.map((course) => course.code) } },
        select: { id: true, code: true },
      });

      const courseById = new Map(
        storedCourses.map((course) => [course.code, { id: course.id }])
      );

      await tx.academicTerm.createMany({
        data: plan.terms.map((term) => ({
          academicYear: term.academicYear,
          studyYear: term.studyYear,
          semester: term.semester,
        })),
        skipDuplicates: true,
      });

      const years = [...new Set(plan.terms.map((term) => term.academicYear))];
      const storedTerms = await tx.academicTerm.findMany({
        where: { academicYear: { in: years } },
        select: {
          id: true,
          academicYear: true,
          studyYear: true,
          semester: true,
        },
      });

      const wantedTermKeys = new Set(plan.terms.map((term) => importTermKey(term)));
      const termById = new Map(
        storedTerms
          .filter((term) => wantedTermKeys.has(importTermKey(term)))
          .map((term) => [importTermKey(term), { id: term.id }])
      );

      const studentById = new Map(
        students.map((student) => [student.studentId, { id: student.id }])
      );

      let gradesUpserted = 0;

      for (const row of plan.rows) {
        const studentId = requireId(studentById, row.studentId, "student");
        const courseId = requireId(courseById, row.courseCode, "course");
        const academicTermId = requireId(termById, importTermKey(row), "term");

        await tx.grade.upsert({
          where: {
            studentId_courseId_academicTermId: {
              studentId,
              courseId,
              academicTermId,
            },
          },
          update: {
            numericGrade: row.numericGrade,
            letterGrade: row.letterGrade,
            gradePoint: row.gradePoint,
            status: "DRAFT",
          },
          create: {
            studentId,
            courseId,
            academicTermId,
            numericGrade: row.numericGrade,
            letterGrade: row.letterGrade,
            gradePoint: row.gradePoint,
            status: "DRAFT",
          },
        });

        gradesUpserted += 1;
      }

      const batch = await tx.importBatch.create({
        data: {
          universityId: staff.universityId,
          staffAccountId: staff.id,
          source: input.source,
          status: "COMPLETED",
          totalRecords: plan.rows.length,
          validRecords: plan.rows.length,
          invalidRecords: 0,
        },
      });

      const summary: GradeImportSummary = {
        totalRows: plan.rows.length,
        students: plan.studentIds.length,
        courses: plan.courses.length,
        terms: plan.terms.length,
        gradesUpserted,
      };

      await tx.auditLog.create({
        data: {
          staffAccountId: staff.id,
          action: "GRADE_IMPORT_APPLIED",
          entityType: "ImportBatch",
          entityId: batch.id,
          ipAddress: input.ipAddress,
          metadata: {
            source: input.source,
            ...summary,
          },
        },
      });

      return {
        status: "applied",
        batchId: batch.id,
        summary,
      } as const;
    },
    { timeout: 60_000, maxWait: 10_000 }
  );
}
