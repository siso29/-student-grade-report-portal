import type { Metadata } from "next";
import Link from "next/link";

import {
  formatGpa,
  formatGradeValue,
  semesterLabel,
  type StudentTermResult,
} from "@/lib/grades/results";
import { requireStudent } from "@/server/dal/auth";
import { getCurrentStudentResults } from "@/server/dal/results";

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
    <section className="rounded-xl border border-line bg-surface p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
        <h2 className="text-lg font-semibold text-navy">
          {term.academicYear} · Year {term.studyYear}
        </h2>
        <p className="text-sm font-medium text-muted">
          {semesterLabel(term.semester)}
        </p>
      </div>

      {term.summary ? (
        <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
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
            label="Cumulative GPA"
            value={formatGpa(term.summary.cumulativeGpa)}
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
        <div className="mt-5 overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <caption className="sr-only">
              Courses for {term.academicYear}, year {term.studyYear},{" "}
              {semesterLabel(term.semester)}
            </caption>
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                <th scope="col" className="py-2 pr-4 font-medium">
                  Code
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Course
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">
                  Credits
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">
                  Grade
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Letter
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Grade points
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

export default async function ResultsPage() {
  const student = await requireStudent();
  const terms = await getCurrentStudentResults();

  return (
    <div className="space-y-6">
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

      {terms.length === 0 ? (
        <section className="rounded-xl border border-line bg-surface p-8 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-navy">
            No published results yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
            Your course results and GPA will appear here once they are published
            by the registrar. Contact the registrar or your department if you
            believe this is an error.
          </p>
        </section>
      ) : (
        <div className="space-y-5">
          {terms.map((term) => (
            <TermCard key={term.id} term={term} />
          ))}
        </div>
      )}

      <p className="text-xs leading-5 text-muted">
        This portal shows results published by Dire Dawa University for your
        account. It is not an official transcript. For official records,
        request a transcript from the registrar.
      </p>
    </div>
  );
}
