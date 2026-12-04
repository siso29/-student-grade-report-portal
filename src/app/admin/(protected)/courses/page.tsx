import type { Metadata } from "next";
import Link from "next/link";

import { requireStaff } from "@/server/dal/auth";
import { listCourses } from "@/server/dal/admin-courses";

export const metadata: Metadata = {
  title: "Courses",
};

export const instant = false;

const PAGE_SIZE = 20;

function firstValue(
  value: string | string[] | undefined
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parsePage(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.trunc(parsed) : 1;
}

function buildQuery(params: { q: string; page?: number }): string {
  const search = new URLSearchParams();
  if (params.q) {
    search.set("q", params.q);
  }
  if (params.page && params.page > 1) {
    search.set("page", String(params.page));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

export default async function AdminCoursesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff();
  const params = await searchParams;

  const q = (firstValue(params.q) ?? "").trim().slice(0, 100);
  const page = parsePage(firstValue(params.page));

  const result = await listCourses({ q, page, pageSize: PAGE_SIZE });
  const isAdmin = staff.role === "ADMIN";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-muted">Course catalogue</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
            Courses
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            {result.total} {result.total === 1 ? "course" : "courses"} in the
            catalogue.
          </p>
        </div>
        {isAdmin ? (
          <Link
            href="/admin/courses/new"
            className="inline-flex rounded-md bg-navy px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-soft"
          >
            Add course
          </Link>
        ) : null}
      </div>

      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4 shadow-sm"
      >
        <div className="min-w-56 flex-1">
          <label
            htmlFor="q"
            className="block text-xs font-medium uppercase tracking-wide text-muted"
          >
            Search
          </label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={q}
            maxLength={100}
            placeholder="Course code or title"
            className="mt-1 block w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-foreground shadow-sm focus:border-navy"
          />
        </div>
        <button
          type="submit"
          className="rounded-md bg-navy px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-soft"
        >
          Search
        </button>
        {q ? (
          <Link
            href="/admin/courses"
            className="rounded-md border border-line px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-background"
          >
            Clear
          </Link>
        ) : null}
      </form>

      {result.items.length === 0 ? (
        <section className="rounded-xl border border-line bg-surface p-8 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-navy">
            {q ? "No courses match your search" : "No courses yet"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
            {q
              ? "Try a different course code or title."
              : "Add the first course to the catalogue before importing grades."}
          </p>
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <caption className="sr-only">
                Courses, page {result.page} of {result.pageCount}
              </caption>
              <thead className="bg-background">
                <tr className="text-xs uppercase tracking-wide text-muted">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Code
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Title
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Credits
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Grades
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {result.items.map((course) => (
                  <tr key={course.id} className="hover:bg-background/60">
                    <th
                      scope="row"
                      className="whitespace-nowrap px-4 py-3 font-medium text-navy"
                    >
                      {course.code}
                    </th>
                    <td className="px-4 py-3 text-foreground">
                      {course.title}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground">
                      {course.credits}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground">
                      {course.gradeCount}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/courses/${course.id}`}
                        className="text-sm font-semibold text-navy underline underline-offset-2 hover:text-navy-soft"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm">
            <p className="text-muted">
              Page {result.page} of {result.pageCount}
            </p>
            <div className="flex gap-2">
              {result.page > 1 ? (
                <Link
                  href={`/admin/courses${buildQuery({ q, page: result.page - 1 })}`}
                  className="rounded-md border border-line px-3 py-1.5 font-semibold text-navy transition-colors hover:bg-background"
                >
                  Previous
                </Link>
              ) : (
                <span className="rounded-md border border-line px-3 py-1.5 font-semibold text-muted opacity-60">
                  Previous
                </span>
              )}
              {result.page < result.pageCount ? (
                <Link
                  href={`/admin/courses${buildQuery({ q, page: result.page + 1 })}`}
                  className="rounded-md border border-line px-3 py-1.5 font-semibold text-navy transition-colors hover:bg-background"
                >
                  Next
                </Link>
              ) : (
                <span className="rounded-md border border-line px-3 py-1.5 font-semibold text-muted opacity-60">
                  Next
                </span>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
