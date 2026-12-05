import type { Metadata } from "next";
import Link from "next/link";

import { GradeCreateForm } from "@/components/admin/grade-forms";
import { requireStaff } from "@/server/dal/auth";
import { getGradeFormOptions } from "@/server/dal/admin-grades";

export const metadata: Metadata = {
  title: "Add grade",
};

export const instant = false;

function firstValue(
  value: string | string[] | undefined
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function NewGradePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaff();
  const params = await searchParams;
  const options = await getGradeFormOptions();

  const initialStudentId = firstValue(params.student);
  const initialCourseId = firstValue(params.course);
  const missingPrerequisites =
    options.students.length === 0 ||
    options.courses.length === 0 ||
    options.terms.length === 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          href="/admin/grades"
          className="text-sm font-medium text-navy hover:text-navy-soft"
        >
          ← Back to grades
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
          Add grade
        </h1>
        <p className="mt-1.5 text-sm leading-6 text-muted">
          Record an official grade. It is saved as a draft and stays hidden from
          the student until an administrator publishes it.
        </p>
      </div>

      {missingPrerequisites ? (
        <section className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm text-foreground">
          <h2 className="font-semibold text-navy">Set up the basics first</h2>
          <p className="mt-1 leading-6">
            You need at least one active student, one course, and one academic
            term before entering grades.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Link
              href="/admin/students"
              className="rounded-md border border-navy px-3 py-1.5 font-semibold text-navy hover:bg-navy hover:text-white"
            >
              Students
            </Link>
            <Link
              href="/admin/courses"
              className="rounded-md border border-navy px-3 py-1.5 font-semibold text-navy hover:bg-navy hover:text-white"
            >
              Courses
            </Link>
            <Link
              href="/admin/terms"
              className="rounded-md border border-navy px-3 py-1.5 font-semibold text-navy hover:bg-navy hover:text-white"
            >
              Terms
            </Link>
          </div>
        </section>
      ) : (
        <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
          <GradeCreateForm
            options={options}
            initialStudentId={
              options.students.some((student) => student.id === initialStudentId)
                ? initialStudentId
                : undefined
            }
            initialCourseId={
              options.courses.some((course) => course.id === initialCourseId)
                ? initialCourseId
                : undefined
            }
          />
        </section>
      )}
    </div>
  );
}
