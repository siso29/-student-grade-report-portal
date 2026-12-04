import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CourseEditForm } from "@/components/admin/course-forms";
import { requireStaff } from "@/server/dal/auth";
import { getCourseDetail } from "@/server/dal/admin-courses";

export const metadata: Metadata = {
  title: "Course record",
};

export const instant = false;

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const staff = await requireStaff();
  const { id } = await params;
  const course = await getCourseDetail(id);

  if (!course) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          href="/admin/courses"
          className="text-sm font-medium text-navy hover:text-navy-soft"
        >
          ← Back to courses
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
          {course.code}
        </h1>
        <p className="mt-1.5 text-sm text-muted">{course.title}</p>
      </div>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <dl className="grid gap-5 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Credit hours
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {course.credits}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Grade records
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {course.gradeCount}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Last updated
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {course.updatedAt.toLocaleDateString("en-GB", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </dd>
          </div>
        </dl>
      </section>

      {staff.role === "ADMIN" ? (
        <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-navy">Edit course</h2>
          <p className="mt-1.5 text-sm leading-6 text-muted">
            Correct the course title or credit hours. Every change is audited.
          </p>
          <div className="mt-4">
            <CourseEditForm
              id={course.id}
              initial={{
                code: course.code,
                title: course.title,
                credits: course.credits,
              }}
            />
          </div>
        </section>
      ) : (
        <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm text-muted shadow-sm">
          Only administrators can edit the course catalogue.
        </p>
      )}
    </div>
  );
}
