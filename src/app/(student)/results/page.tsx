import type { Metadata } from "next";
import Link from "next/link";

import { PrintButton } from "@/components/student/print-button";
import { ReportViewer } from "@/components/student/report-viewer";
import {
  formatGpa,
  formatGradeValue,
  semesterLabel,
  type StudentTermResult,
} from "@/lib/grades/results";
import { requireStudentWithChangedPassword } from "@/server/dal/auth";
import {
  getCurrentStudentResults,
  getStudentResultFilterOptions,
} from "@/server/dal/results";
import { getCurrentStudentReportMetadata } from "@/server/dal/student-report";

export const metadata: Metadata = {
  title: "Academic results",
};

export const instant = false;

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-background px-3 py-2.5">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </dt>
      <dd className="mt-0.5 text-lg font-semibold text-navy">{value}</dd>
    </div>
  );
}

function TermCard({ term }: { term: StudentTermResult }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-5 shadow-sm sm:p-6 print:break-inside-avoid print:border print:border-slate-300 print:shadow-none">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
        <h2 className="text-lg font-semibold text-navy">
          {term.academicYear} · Year {term.studyYear}
        </h2>
        <p className="text-sm font-medium text-muted">
          {semesterLabel(term.semester)}
        </p>
      </div>

      {term.summary ? (
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <SummaryStat
            label="Semester GPA"
            value={formatGpa(term.summary.semesterGpa)}
          />
          <SummaryStat
            label="Semester credits"
            value={
              term.summary.semesterTotalCredits === null
                ? "—"
                : String(term.summary.semesterTotalCredits)
            }
          />
          <SummaryStat
            label="Previous GPA"
            value={formatGpa(term.summary.previousGpa)}
          />
          <SummaryStat
            label="Cumulative GPA"
            value={formatGpa(term.summary.cumulativeGpa)}
          />
          <SummaryStat
            label="Cumulative credits"
            value={
              term.summary.cumulativeCredits === null
                ? "—"
                : String(term.summary.cumulativeCredits)
            }
          />
          <SummaryStat
            label="Standing"
            value={term.summary.academicStanding ?? "—"}
          />
        </dl>
      ) : (
        <p className="mt-4 rounded-lg border border-line bg-background px-3 py-2.5 text-sm text-muted">
          The official GPA summary for this term has not been published yet.
        </p>
      )}

      {term.courses.length > 0 ? (
        <div className="mt-5 overflow-x-auto print:overflow-visible">
          <table className="min-w-full text-left text-sm">
            <caption className="sr-only">
              Courses for {term.academicYear}, year {term.studyYear},{" "}
              {semesterLabel(term.semester)}
            </caption>
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                <th scope="col" className="py-2 pr-4 font-medium">
                  Course Code
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Course Title
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">
                  Credit Hours
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">
                  Numeric Grade
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Letter Grade
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Grade Point
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {term.courses.map((course) => (
                <tr key={course.id}>
                  <th
                    scope="row"
                    className="whitespace-nowrap py-2.5 pr-4 font-medium text-navy"
                  >
                    {course.courseCode}
                  </th>
                  <td className="py-2.5 pr-4 text-foreground">
                    {course.courseTitle}
                  </td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-foreground">
                    {course.credits}
                  </td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-foreground">
                    {formatGradeValue(course.numericGrade)}
                  </td>
                  <td className="py-2.5 pr-4 font-medium text-foreground">
                    {course.letterGrade}
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-foreground">
                    {formatGradeValue(course.gradePoint)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-5 text-sm text-muted">
          No course rows have been published for this term.
        </p>
      )}
    </section>
  );
}

function firstValue(
  value: string | string[] | undefined
): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }

  return value;
}

export default async function ResultsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const student = await requireStudentWithChangedPassword();
  const params = await searchParams;

  const requestedYear = firstValue(params.year)?.trim();
  const requestedSemester = firstValue(params.semester)?.trim();
  const [options, reportMeta] = await Promise.all([
    getStudentResultFilterOptions(),
    getCurrentStudentReportMetadata(),
  ]);

  const academicYear =
    requestedYear &&
    requestedYear.length <= 16 &&
    /^\d{4}(?:[/-]\d{2,4})?$/.test(requestedYear)
      ? requestedYear
      : undefined;
  const semester =
    requestedSemester === "I" || requestedSemester === "II"
      ? requestedSemester
      : undefined;

  const yearOptions =
    academicYear && !options.academicYears.includes(academicYear)
      ? [academicYear, ...options.academicYears]
      : options.academicYears;

  const terms = await getCurrentStudentResults({ academicYear, semester });
  const hasFilters = Boolean(academicYear || semester);
  const hasAnyResults = options.academicYears.length > 0;

  return (
    <div className="space-y-6 print:space-y-3">
      <section className="hidden border-b-2 border-navy pb-4 print:block">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-navy">
          Software Engineering Student Portal
        </p>
        <h1 className="mt-1 text-2xl font-bold text-navy">
          Student Grade Report
        </h1>
        <p className="mt-2 text-sm text-foreground">
          {student.fullName} · Student ID {student.studentId}
        </p>
        <p className="mt-1 text-xs text-muted">
          Generated {new Date().toLocaleDateString("en-GB")} · Confidential
          academic record · Not an official transcript
        </p>
      </section>

      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <Link
            href="/dashboard"
            className="text-sm font-medium text-navy hover:text-navy-soft"
          >
            ← Back to dashboard
          </Link>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
            Academic results
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            {student.fullName} · Student ID{" "}
            <span className="font-medium text-foreground">
              {student.studentId}
            </span>
          </p>
        </div>
        <PrintButton />
      </div>

      <ReportViewer
        studentName={student.fullName}
        studentId={student.studentId}
        hasReport={reportMeta.hasReport}
        academicYear={reportMeta.academicYear}
        studyYear={reportMeta.studyYear}
        semester={reportMeta.semester}
      />

      {hasAnyResults ? (
        <form
          method="get"
          className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4 shadow-sm print:hidden"
        >
          <div>
            <label
              htmlFor="year"
              className="block text-xs font-medium uppercase tracking-wide text-muted"
            >
              Academic year
            </label>
            <select
              id="year"
              name="year"
              defaultValue={academicYear ?? ""}
              className="mt-1 rounded-md border border-line bg-white px-3 py-2 text-sm text-foreground"
            >
              <option value="">All academic years</option>
              {yearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="semester"
              className="block text-xs font-medium uppercase tracking-wide text-muted"
            >
              Semester
            </label>
            <select
              id="semester"
              name="semester"
              defaultValue={semester ?? ""}
              className="mt-1 rounded-md border border-line bg-white px-3 py-2 text-sm text-foreground"
            >
              <option value="">All semesters</option>
              {options.semesters.map((value) => (
                <option key={value} value={value}>
                  {semesterLabel(value)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="rounded-md bg-navy px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-soft"
          >
            Apply filters
          </button>
          {hasFilters ? (
            <Link
              href="/results"
              className="rounded-md border border-line px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-background"
            >
              Clear filters
            </Link>
          ) : null}
        </form>
      ) : null}

      {terms.length === 0 ? (
        hasAnyResults ? (
          <section className="rounded-xl border border-line bg-surface p-8 text-center shadow-sm print:border-0 print:shadow-none">
            <h2 className="text-lg font-semibold text-navy">
              No results match the selected filters
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
              Try a different academic year or semester, or clear the filters to
              see every published term.
            </p>
            {hasFilters ? (
              <Link
                href="/results"
                className="mt-4 inline-flex rounded-md border border-navy px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white print:hidden"
              >
                Show all results
              </Link>
            ) : null}
          </section>
        ) : null
      ) : (
        <div className="space-y-5 print:space-y-3">
          {terms.map((term) => (
            <TermCard key={term.id} term={term} />
          ))}
        </div>
      )}

      <p className="text-xs leading-5 text-muted print:mt-4 print:border-t print:border-slate-300 print:pt-2">
        This portal shows results published for your account. It is not an
        official transcript. Keep printed copies confidential.
      </p>
    </div>
  );
}
