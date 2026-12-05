import "server-only";

import { prisma } from "@/lib/prisma";
import {
  buildStudentResults,
  type GradeRow,
  type StudentTermResult,
  type TermSummaryRow,
} from "@/lib/grades/results";
import { assertStudent } from "@/server/dal/auth";

type DecimalLike = { toNumber(): number };

function toNumber(value: DecimalLike): number {
  return value.toNumber();
}

function toNullableNumber(value: DecimalLike | null): number | null {
  return value === null ? null : value.toNumber();
}

export interface StudentResultFilters {
  readonly academicYear?: string;
  readonly semester?: "I" | "II";
}

/**
 * Loads published results for the signed-in student.
 *
 * The student id is resolved from the server session via assertStudent(); there
 * is deliberately no student-id parameter, so a browser can never request
 * another student's grades. Optional filters only narrow the authenticated
 * student's own rows.
 */
export async function getCurrentStudentResults(
  filters: StudentResultFilters = {}
): Promise<StudentTermResult[]> {
  const student = await assertStudent();

  const termFilter = {
    ...(filters.academicYear ? { academicYear: filters.academicYear } : {}),
    ...(filters.semester ? { semester: filters.semester } : {}),
  };

  const [grades, summaries] = await Promise.all([
    prisma.grade.findMany({
      where: {
        studentId: student.id,
        status: "PUBLISHED",
        ...(Object.keys(termFilter).length > 0
          ? { academicTerm: termFilter }
          : {}),
      },
      select: {
        id: true,
        numericGrade: true,
        letterGrade: true,
        gradePoint: true,
        course: {
          select: {
            code: true,
            title: true,
            credits: true,
          },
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
    }),
    prisma.studentTermSummary.findMany({
      where: {
        studentId: student.id,
        ...(Object.keys(termFilter).length > 0
          ? { academicTerm: termFilter }
          : {}),
      },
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
    }),
  ]);

  const gradeRows: GradeRow[] = grades.map((grade) => ({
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

  const summaryRows: TermSummaryRow[] = summaries.map((summary) => ({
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

  return buildStudentResults(gradeRows, summaryRows);
}

export interface StudentResultFilterOptions {
  readonly academicYears: readonly string[];
  readonly semesters: readonly ("I" | "II")[];
}

/**
 * Returns the academic years and semesters that actually contain data for the
 * signed-in student, so filter controls never offer empty or invented terms.
 */
export async function getStudentResultFilterOptions(): Promise<StudentResultFilterOptions> {
  const student = await assertStudent();

  const terms = await prisma.academicTerm.findMany({
    where: {
      OR: [
        { grades: { some: { studentId: student.id, status: "PUBLISHED" } } },
        { termSummaries: { some: { studentId: student.id } } },
      ],
    },
    select: {
      academicYear: true,
      semester: true,
    },
  });

  const academicYears = [...new Set(terms.map((term) => term.academicYear))].sort(
    (a, b) => b.localeCompare(a)
  );
  const semesters = [...new Set(terms.map((term) => term.semester))].sort(
    (a, b) => a.localeCompare(b)
  ) as ("I" | "II")[];

  return { academicYears, semesters };
}
