import type { Metadata } from "next";
import Link from "next/link";

import { CourseCreateForm } from "@/components/admin/course-forms";
import { requireAdmin } from "@/server/dal/auth";

export const metadata: Metadata = {
  title: "Add course",
};

export const instant = false;

export default async function NewCoursePage() {
  await requireAdmin();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href="/admin/courses"
          className="text-sm font-medium text-navy hover:text-navy-soft"
        >
          ← Back to courses
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
          Add course
        </h1>
        <p className="mt-1.5 text-sm leading-6 text-muted">
          Add a course to the catalogue. Course codes must be unique because
          grade imports match on them.
        </p>
      </div>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <CourseCreateForm />
      </section>
    </div>
  );
}
