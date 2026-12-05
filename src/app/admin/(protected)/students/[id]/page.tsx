import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  StudentEditForm,
  StudentPasswordResetForm,
  StudentStatusForm,
} from "@/components/admin/student-forms";
import {
  formatGpa,
  formatGradeValue,
  semesterLabel,
} from "@/lib/grades/results";
import { requireAdmin } from "@/server/dal/auth";
import { getStudentAdminDetail } from "@/server/dal/admin-students";

export const metadata: Metadata = {
  title: "Student record",
};

export const instant = false;

export default async function StudentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const student = await getStudentAdminDetail(id);

  if (!student) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/admin/students"
          className="text-sm font-medium text-navy hover:text-navy-soft"
        >
          ← Back to students
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
            {student.fullName}
          </h1>
          <span
            className={
              student.isActive
                ? "rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-success"
                : "rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-danger"
            }
          >
            {student.isActive ? "Active" : "Inactive"}
          </span>
        </div>
        <p className="mt-1.5 text-sm text-muted">
          Student ID{" "}
          <span className="font-medium text-foreground">
            {student.studentId}
          </span>
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link
            href={`/admin/grades/new?student=${student.id}`}
            className="inline-flex rounded-md border border-navy px-3 py-1.5 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white"
          >
            Add grade
          </Link>
          <Link
            href={`/admin/grades?q=${encodeURIComponent(student.studentId)}`}
            className="inline-flex rounded-md border border-line px-3 py-1.5 text-sm font-semibold text-navy transition-colors hover:bg-background"
          >
            Review grades
          </Link>
        </div>
      </div>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-navy">Account details</h2>
        <dl className="mt-4 grid gap-5 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              University
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {student.university
                ? `${student.university.name} (${student.university.code})`
                : "Not assigned"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Campus
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {student.campus
                ? `${student.campus.name} (${student.campus.code})`
                : "Not assigned"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Member since
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {student.createdAt.toLocaleDateString("en-GB", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Grade rows
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {student.gradeCount}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Active sessions
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {student.sessionCount}
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-navy">Edit name</h2>
          <p className="mt-1.5 text-sm leading-6 text-muted">
            Correct the student&apos;s full name as it appears on official
            records. The change is audited.
          </p>
          <div className="mt-4">
            <StudentEditForm id={student.id} initialFullName={student.fullName} />
          </div>
        </section>

        <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-navy">Account status</h2>
          <div className="mt-3">
            <StudentStatusForm id={student.id} isActive={student.isActive} />
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-navy">
          Reset temporary password
        </h2>
        <p className="mt-1.5 text-sm leading-6 text-muted">
          Use this when a student cannot sign in. The student must change the
          temporary password at next sign-in.
        </p>
        <div className="mt-4">
          <StudentPasswordResetForm id={student.id} />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-navy">Academic history</h2>

        {student.results.length === 0 ? (
          <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm text-muted shadow-sm">
            No grades have been recorded for this student yet.
          </p>
        ) : (
          student.results.map((term) => (
            <article
              key={term.id}
              className="rounded-xl border border-line bg-surface p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
                <h3 className="text-base font-semibold text-navy">
                  {term.academicYear} · Year {term.studyYear} ·{" "}
                  {semesterLabel(term.semester)}
                </h3>
                {term.summary ? (
                  <p className="text-sm text-muted">
                    Semester GPA{" "}
                    <span className="font-semibold text-foreground">
                      {formatGpa(term.summary.semesterGpa)}
                    </span>
                    {" · "}Cumulative GPA{" "}
                    <span className="font-semibold text-foreground">
                      {formatGpa(term.summary.cumulativeGpa)}
                    </span>
                  </p>
                ) : (
                  <p className="text-sm text-muted">No official summary</p>
                )}
              </div>

              <div className="mt-3 overflow-x-auto">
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
                      <th
                        scope="col"
                        className="py-2 pr-4 text-right font-medium"
                      >
                        Credits
                      </th>
                      <th
                        scope="col"
                        className="py-2 pr-4 text-right font-medium"
                      >
                        Numeric
                      </th>
                      <th scope="col" className="py-2 pr-4 font-medium">
                        Letter
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Points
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
            </article>
          ))
        )}
      </section>
    </div>
  );
}
