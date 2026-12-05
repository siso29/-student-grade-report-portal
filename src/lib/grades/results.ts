/**
 * Framework-free shaping of student result data.
 *
 * The database layer translates Prisma rows into these plain shapes; grouping,
 * ordering, and formatting stay pure so they can be unit tested. Academic
 * values are never computed here — GPAs come only from official term
 * summaries, never from re-deriving grades.
 */

export type SemesterValue = "I" | "II";

export interface TermIdentity {
  readonly id: string;
  readonly academicYear: string;
  readonly studyYear: number;
  readonly semester: SemesterValue;
}

export interface GradeRow {
  readonly id: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly credits: number;
  readonly numericGrade: number;
  readonly letterGrade: string;
  readonly gradePoint: number;
  readonly term: TermIdentity;
}

export interface TermSummaryRow {
  readonly term: TermIdentity;
  readonly previousTotalCredits: number | null;
  readonly previousTotalGradePoints: number | null;
  readonly previousGpa: number | null;
  readonly previousLetterGrade: string | null;
  readonly semesterTotalCredits: number | null;
  readonly semesterTotalGradePoints: number | null;
  readonly semesterGpa: number | null;
  readonly semesterLetterGrade: string | null;
  readonly cumulativeCredits: number | null;
  readonly cumulativeGradePoints: number | null;
  readonly cumulativeGpa: number | null;
  readonly cumulativeLetterGrade: string | null;
  readonly academicStanding: string | null;
}

export interface StudentTermResult extends TermIdentity {
  readonly courses: readonly GradeRow[];
  readonly summary: TermSummaryRow | null;
}

function compareTerms(a: TermIdentity, b: TermIdentity): number {
  const yearOrder = b.academicYear.localeCompare(a.academicYear);

  if (yearOrder !== 0) {
    return yearOrder;
  }

  if (a.studyYear !== b.studyYear) {
    return b.studyYear - a.studyYear;
  }

  return b.semester.localeCompare(a.semester);
}

/**
 * Groups course grades and optional official summaries by academic term,
 * returning terms newest-first and courses alphabetically by code.
 */
export function buildStudentResults(
  grades: readonly GradeRow[],
  summaries: readonly TermSummaryRow[]
): StudentTermResult[] {
  const terms = new Map<
    string,
    { term: TermIdentity; courses: GradeRow[]; summary: TermSummaryRow | null }
  >();

  for (const grade of grades) {
    let entry = terms.get(grade.term.id);

    if (!entry) {
      entry = { term: grade.term, courses: [], summary: null };
      terms.set(grade.term.id, entry);
    }

    entry.courses.push(grade);
  }

  for (const summary of summaries) {
    let entry = terms.get(summary.term.id);

    if (!entry) {
      entry = { term: summary.term, courses: [], summary: null };
      terms.set(summary.term.id, entry);
    }

    entry.summary = summary;
  }

  return [...terms.values()]
    .sort((a, b) => compareTerms(a.term, b.term))
    .map((entry) => ({
      ...entry.term,
      courses: [...entry.courses].sort((a, b) =>
        a.courseCode.localeCompare(b.courseCode)
      ),
      summary: entry.summary,
    }));
}

/** Formats an official GPA value, or an em dash when none is published. */
export function formatGpa(value: number | null): string {
  return value === null ? "—" : value.toFixed(2);
}

/** Formats a grade/credit value to two decimal places. */
export function formatGradeValue(value: number): string {
  return value.toFixed(2);
}

export function semesterLabel(semester: SemesterValue): string {
  return semester === "I" ? "Semester I" : "Semester II";
}
