import type { Metadata } from "next";
import Link from "next/link";

import { requireAdmin } from "@/server/dal/auth";
import {
  listStudents,
  type StudentStatusFilter,
} from "@/server/dal/admin-students";

export const metadata: Metadata = {
  title: "Students",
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

function parseStatus(value: string | undefined): StudentStatusFilter {
  return value === "active" || value === "inactive" ? value : "all";
}

function buildQuery(params: {
  q: string;
  status: StudentStatusFilter;
  page?: number;
}): string {
  const search = new URLSearchParams();
  if (params.q) {
    search.set("q", params.q);
  }
  if (params.status !== "all") {
    search.set("status", params.status);
  }
  if (params.page && params.page > 1) {
    search.set("page", String(params.page));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

export default async function AdminStudentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const params = await searchParams;

  const q = (firstValue(params.q) ?? "").trim().slice(0, 100);
  const status = parseStatus(firstValue(params.status));
  const page = parsePage(firstValue(params.page));

  const result = await listStudents({ q, status, page, pageSize: PAGE_SIZE });
  const hasFilters = Boolean(q) || status !== "all";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-muted">Student records</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
            Students
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            {result.total} {result.total === 1 ? "student" : "students"} on
            record. Search by student ID or full name.
          </p>
        </div>
        <Link
          href="/admin/students/new"
          className="inline-flex rounded-md bg-navy px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-soft"
        >
          Register student
        </Link>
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
            placeholder="Student ID or full name"
            className="mt-1 block w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-foreground shadow-sm focus:border-navy"
          />
        </div>
        <div>
          <label
            htmlFor="status"
            className="block text-xs font-medium uppercase tracking-wide text-muted"
          >
            Status
          </label>
          <select
            id="status"
            name="status"
            defaultValue={status}
            className="mt-1 rounded-md border border-line bg-white px-3 py-2 text-sm text-foreground shadow-sm focus:border-navy"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        <button
          type="submit"
          className="rounded-md bg-navy px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-soft"
        >
          Search
        </button>
        {hasFilters ? (
          <Link
            href="/admin/students"
            className="rounded-md border border-line px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-background"
          >
            Clear
          </Link>
        ) : null}
      </form>

      {result.items.length === 0 ? (
        <section className="rounded-xl border border-line bg-surface p-8 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-navy">
            {hasFilters ? "No students match your search" : "No students yet"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
            {hasFilters
              ? "Try a different student ID or name, or clear the filters."
              : "Register the first student account to begin managing academic records."}
          </p>
          {hasFilters ? (
            <Link
              href="/admin/students"
              className="mt-4 inline-flex rounded-md border border-navy px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white"
            >
              Show all students
            </Link>
          ) : (
            <Link
              href="/admin/students/new"
              className="mt-4 inline-flex rounded-md bg-navy px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-soft"
            >
              Register student
            </Link>
          )}
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <caption className="sr-only">
                Students, page {result.page} of {result.pageCount}
              </caption>
              <thead className="bg-background">
                <tr className="text-xs uppercase tracking-wide text-muted">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Student ID
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Full name
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Status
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
                {result.items.map((student) => (
                  <tr key={student.id} className="hover:bg-background/60">
                    <th
                      scope="row"
                      className="whitespace-nowrap px-4 py-3 font-medium text-navy"
                    >
                      {student.studentId}
                    </th>
                    <td className="px-4 py-3 text-foreground">
                      {student.fullName}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          student.isActive
                            ? "rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-success"
                            : "rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-danger"
                        }
                      >
                        {student.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground">
                      {student.gradeCount}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/students/${student.id}`}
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
                  href={`/admin/students${buildQuery({ q, status, page: result.page - 1 })}`}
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
                  href={`/admin/students${buildQuery({ q, status, page: result.page + 1 })}`}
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
