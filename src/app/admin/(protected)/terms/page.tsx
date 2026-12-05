import type { Metadata } from "next";
import Link from "next/link";

import { semesterLabel } from "@/lib/grades/results";
import { requireStaff } from "@/server/dal/auth";
import { listTerms } from "@/server/dal/admin-terms";

export const metadata: Metadata = {
  title: "Academic terms",
};

export const instant = false;

export default async function AdminTermsPage() {
  const staff = await requireStaff();
  const terms = await listTerms();
  const isAdmin = staff.role === "ADMIN";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-muted">Academic calendar</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
            Academic terms
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            {terms.length} {terms.length === 1 ? "term" : "terms"} on record.
            Terms group grades and official GPA summaries.
          </p>
        </div>
        {isAdmin ? (
          <Link
            href="/admin/terms/new"
            className="inline-flex rounded-md bg-navy px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-soft"
          >
            Add term
          </Link>
        ) : null}
      </div>

      {terms.length === 0 ? (
        <section className="rounded-xl border border-line bg-surface p-8 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-navy">No terms yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
            Add an academic term before recording or importing grades.
          </p>
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-line bg-surface shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <caption className="sr-only">Academic terms on record</caption>
              <thead className="bg-background">
                <tr className="text-xs uppercase tracking-wide text-muted">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Academic year
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Study year
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Semester
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Grades
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Summaries
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {terms.map((term) => (
                  <tr key={term.id} className="hover:bg-background/60">
                    <th
                      scope="row"
                      className="whitespace-nowrap px-4 py-3 font-medium text-navy"
                    >
                      {term.academicYear}
                    </th>
                    <td className="px-4 py-3 text-foreground">
                      Year {term.studyYear}
                    </td>
                    <td className="px-4 py-3 text-foreground">
                      {semesterLabel(term.semester)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground">
                      {term.gradeCount}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground">
                      {term.summaryCount}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/terms/${term.id}`}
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
        </section>
      )}
    </div>
  );
}
