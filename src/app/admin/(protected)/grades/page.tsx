import type { Metadata } from "next";
import Link from "next/link";

import { requireStaff } from "@/server/dal/auth";
import {
  getGradeCounts,
  listGrades,
  type GradeStatusFilter,
} from "@/server/dal/admin-grades";
import { listTerms } from "@/server/dal/admin-terms";

export const metadata: Metadata = {
  title: "Grades",
};

export const instant = false;

const PAGE_SIZE = 25;

function firstValue(
  value: string | string[] | undefined
): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parsePage(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.trunc(parsed) : 1;
}

function parseStatus(value: string | undefined): GradeStatusFilter {
  return value === "draft" || value === "published" ? value : "all";
}

function buildQuery(params: {
  q: string;
  term: string;
  status: GradeStatusFilter;
  page?: number;
}): string {
  const search = new URLSearchParams();
  if (params.q) {
    search.set("q", params.q);
  }
  if (params.term) {
    search.set("term", params.term);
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

export default async function AdminGradesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaff();
  const params = await searchParams;

  const q = (firstValue(params.q) ?? "").trim().slice(0, 100);
  const status = parseStatus(firstValue(params.status));
  const requestedTerm = firstValue(params.term) ?? "";
  const page = parsePage(firstValue(params.page));

  const [terms, counts] = await Promise.all([listTerms(), getGradeCounts()]);
  const term = terms.some((item) => item.id === requestedTerm)
    ? requestedTerm
    : "";

  const result = await listGrades({
    q,
    status,
    termId: term || undefined,
    page,
    pageSize: PAGE_SIZE,
  });
  const hasFilters = Boolean(q) || status !== "all" || Boolean(term);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-muted">Academic records</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
            Grades
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            {counts.total} grade {counts.total === 1 ? "record" : "records"} ·{" "}
            {counts.drafts} draft · {counts.published} published
          </p>
        </div>
        <Link
          href="/admin/grades/new"
          className="inline-flex rounded-md bg-navy px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-soft"
        >
          Add grade
        </Link>
      </div>

      {counts.drafts > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm">
          <p className="text-foreground">
            <span className="font-semibold">{counts.drafts}</span> draft{" "}
            {counts.drafts === 1 ? "grade is" : "grades are"} hidden from
            students until published.
          </p>
          <Link
            href="/admin/grades?status=draft"
            className="font-semibold text-navy underline underline-offset-2"
          >
            Review drafts
          </Link>
        </div>
      ) : null}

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
            placeholder="Student ID, name, course code, or title"
            className="mt-1 block w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-foreground shadow-sm focus:border-navy"
          />
        </div>
        <div>
          <label
            htmlFor="term"
            className="block text-xs font-medium uppercase tracking-wide text-muted"
          >
            Term
          </label>
          <select
            id="term"
            name="term"
            defaultValue={term}
            className="mt-1 max-w-64 rounded-md border border-line bg-white px-3 py-2 text-sm text-foreground shadow-sm focus:border-navy"
          >
            <option value="">All terms</option>
            {terms.map((item) => (
              <option key={item.id} value={item.id}>
                {item.academicYear} · Year {item.studyYear} · Semester{" "}
                {item.semester}
              </option>
            ))}
          </select>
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
            <option value="draft">Drafts</option>
            <option value="published">Published</option>
          </select>
        </div>
        <button
          type="submit"
          className="rounded-md bg-navy px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-soft"
        >
          Filter
        </button>
        {hasFilters ? (
          <Link
            href="/admin/grades"
            className="rounded-md border border-line px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-background"
          >
            Clear
          </Link>
        ) : null}
      </form>

      {result.items.length === 0 ? (
        <section className="rounded-xl border border-line bg-surface p-8 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-navy">
            {hasFilters ? "No grades match your filters" : "No grades yet"}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
            {hasFilters
              ? "Try a different search, term, or status."
              : "Add a grade manually or import a validated CSV file."}
          </p>
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <caption className="sr-only">
                Grades, page {result.page} of {result.pageCount}
              </caption>
              <thead className="bg-background">
                <tr className="text-xs uppercase tracking-wide text-muted">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Student
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Course
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Term
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Grade
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Points
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {result.items.map((grade) => (
                  <tr key={grade.id} className="hover:bg-background/60">
                    <th scope="row" className="px-4 py-3 font-medium text-navy">
                      <span className="block whitespace-nowrap">
                        {grade.studentId}
                      </span>
                      <span className="block text-xs font-normal text-muted">
                        {grade.studentName}
                      </span>
                    </th>
                    <td className="px-4 py-3 text-foreground">
                      <span className="block font-medium text-navy">
                        {grade.courseCode}
                      </span>
                      <span className="block text-xs text-muted">
                        {grade.courseTitle}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-foreground">
                      {grade.academicYear} · Y{grade.studyYear} ·{" "}
                      {grade.semester}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-foreground">
                      {grade.numericGrade.toFixed(2)}{" "}
                      <span className="font-semibold">
                        {grade.letterGrade}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground">
                      {grade.gradePoint.toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          grade.status === "PUBLISHED"
                            ? "rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-success"
                            : "rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900"
                        }
                      >
                        {grade.status === "PUBLISHED" ? "Published" : "Draft"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/grades/${grade.id}`}
                        className="text-sm font-semibold text-navy underline underline-offset-2 hover:text-navy-soft"
                      >
                        Review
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
                  href={`/admin/grades${buildQuery({ q, term, status, page: result.page - 1 })}`}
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
                  href={`/admin/grades${buildQuery({ q, term, status, page: result.page + 1 })}`}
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
