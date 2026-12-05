import type { Metadata } from "next";
import Link from "next/link";

import {
  formatGpa,
  formatGradeValue,
  semesterLabel,
} from "@/lib/grades/results";
import { requireStudentWithChangedPassword } from "@/server/dal/auth";
import { getCurrentStudentResults } from "@/server/dal/results";

export const metadata: Metadata = {
  title: "Dashboard",
};

export const instant = false;

function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface p-5 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-navy">
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export default async function DashboardPage() {
  const student = await requireStudentWithChangedPassword();
  const terms = await getCurrentStudentResults();

  const latestTerm = terms[0] ?? null;
  const latestSummary = latestTerm?.summary ?? null;
  const recentCourses = latestTerm?.courses.slice(0, 6) ?? [];
  const creditsOnRecord =
    latestSummary?.cumulativeCredits ??
    terms.reduce(
      (total, term) =>
        total +
        term.courses.reduce((sum, course) => sum + course.credits, 0),
      0
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-muted">Student dashboard</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
            Welcome, {student.fullName}
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            Student ID:{" "}
            <span className="font-medium text-foreground">
              {student.studentId}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/results"
            className="inline-flex rounded-md border border-navy px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white"
          >
            Full results
          </Link>
          <Link
            href="/profile"
            className="inline-flex rounded-md border border-line px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-background"
          >
            Profile
          </Link>
          <Link
            href="/settings/password"
            className="inline-flex rounded-md border border-line px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-background"
          >
            Account settings
          </Link>
        </div>
      </div>

      {student.mustChangePassword ? (
        <section className="rounded-xl border border-accent/40 bg-amber-50 px-5 py-4">
          <h2 className="text-sm font-semibold text-amber-900">
            Change your temporary password
          </h2>
          <p className="mt-1 text-sm leading-6 text-amber-900/90">
            You are signed in with a temporary password. Set a new one to
            protect your account.
          </p>
          <Link
            href="/settings/password"
            className="mt-3 inline-flex rounded-md bg-navy px-3 py-2 text-sm font-semibold text-white hover:bg-navy-soft"
          >
            Change password
          </Link>
        </section>
      ) : null}

      {latestTerm ? (
        <section className="rounded-xl border border-line bg-surface p-5 shadow-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-muted">
                Current academic term
              </p>
              <h2 className="mt-1 text-lg font-semibold text-navy">
                {latestTerm.academicYear} · Year {latestTerm.studyYear} ·{" "}
                {semesterLabel(latestTerm.semester)}
              </h2>
            </div>
            {latestSummary?.academicStanding ? (
              <span className="rounded-full bg-background px-3 py-1 text-xs font-semibold text-navy">
                {latestSummary.academicStanding}
              </span>
            ) : null}
          </div>
        </section>
      ) : (
        <section className="rounded-xl border border-line bg-surface p-8 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-navy">
            No published results yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
            Your course results and GPA will appear here once the registrar
            publishes them. Contact the registrar or your department if you
            believe this is an error.
          </p>
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Semester GPA"
          value={formatGpa(latestSummary?.semesterGpa ?? null)}
          hint={
            latestSummary?.semesterLetterGrade
              ? `Letter ${latestSummary.semesterLetterGrade}`
              : "Official value not published"
          }
        />
        <StatCard
          label="Cumulative GPA"
          value={formatGpa(latestSummary?.cumulativeGpa ?? null)}
          hint={
            latestSummary?.cumulativeLetterGrade
              ? `Letter ${latestSummary.cumulativeLetterGrade}`
              : "Official value not published"
          }
        />
        <StatCard
          label="Semester credits"
          value={
            latestSummary?.semesterTotalCredits === null ||
            latestSummary?.semesterTotalCredits === undefined
              ? "—"
              : String(latestSummary.semesterTotalCredits)
          }
          hint="From the official term summary"
        />
        <StatCard
          label="Credits on record"
          value={String(creditsOnRecord)}
          hint="Completed credits recorded for your account"
        />
      </section>

      <section className="rounded-xl border border-line bg-surface p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted">
              Recent course results
            </p>
            <h2 className="mt-1 text-lg font-semibold text-navy">
              {latestTerm
                ? `${latestTerm.academicYear} · Year ${latestTerm.studyYear} · ${semesterLabel(latestTerm.semester)}`
                : "Latest published term"}
            </h2>
          </div>
          <Link
            href="/results"
            className="text-sm font-semibold text-navy underline underline-offset-2"
          >
            View all results
          </Link>
        </div>

        {recentCourses.length === 0 ? (
          <p className="mt-4 rounded-lg border border-line bg-background px-3 py-2.5 text-sm text-muted">
            No course rows have been published for this term.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <caption className="sr-only">
                Recent course results for the latest published term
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
                  <th scope="col" className="py-2 text-right font-medium">
                    Points
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {recentCourses.map((course) => (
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
                      {formatGradeValue(course.numericGrade)}{" "}
                      <span className="font-semibold">{course.letterGrade}</span>
                    </td>
                    <td className="py-2.5 text-right tabular-nums text-foreground">
                      {formatGradeValue(course.gradePoint)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-line bg-surface p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-navy">
          Academic performance summary
        </h2>
        {latestSummary ? (
          <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
            <div className="rounded-lg border border-line bg-background px-3 py-2.5">
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">
                Previous cumulative GPA
              </dt>
              <dd className="mt-0.5 text-lg font-semibold text-navy">
                {formatGpa(latestSummary.previousGpa)}
              </dd>
            </div>
            <div className="rounded-lg border border-line bg-background px-3 py-2.5">
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">
                Semester grade points
              </dt>
              <dd className="mt-0.5 text-lg font-semibold text-navy">
                {latestSummary.semesterTotalGradePoints === null
                  ? "—"
                  : latestSummary.semesterTotalGradePoints.toFixed(2)}
              </dd>
            </div>
            <div className="rounded-lg border border-line bg-background px-3 py-2.5">
              <dt className="text-xs font-medium uppercase tracking-wide text-muted">
                Cumulative grade points
              </dt>
              <dd className="mt-0.5 text-lg font-semibold text-navy">
                {latestSummary.cumulativeGradePoints === null
                  ? "—"
                  : latestSummary.cumulativeGradePoints.toFixed(2)}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="mt-3 text-sm leading-6 text-muted">
            An official GPA summary has not been published for your account yet.
            Course rows may still appear above while the summary is pending.
          </p>
        )}
      </section>

      <section className="rounded-xl border border-line bg-surface p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-navy">Account</h2>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Full name
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {student.fullName}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Student ID
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {student.studentId}
            </dd>
          </div>
        </dl>
        <p className="mt-4 border-t border-line pt-4 text-xs leading-5 text-muted">
          You are signed in with a secure server-side session.{" "}
          <Link
            href="/settings/password"
            className="font-semibold text-navy underline underline-offset-2"
          >
            Change password
          </Link>
          . Sign out from the header when you finish, especially on a shared
          computer.
        </p>
      </section>
    </div>
  );
}
