import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { TermEditForm } from "@/components/admin/term-forms";
import { semesterLabel } from "@/lib/grades/results";
import { requireStaff } from "@/server/dal/auth";
import { getTermDetail } from "@/server/dal/admin-terms";

export const metadata: Metadata = {
  title: "Academic term",
};

export const instant = false;

export default async function TermDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const staff = await requireStaff();
  const { id } = await params;
  const term = await getTermDetail(id);

  if (!term) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          href="/admin/terms"
          className="text-sm font-medium text-navy hover:text-navy-soft"
        >
          ← Back to terms
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
          {term.academicYear} · Year {term.studyYear}
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          {semesterLabel(term.semester)}
        </p>
      </div>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <dl className="grid gap-5 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Grade records
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {term.gradeCount}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Official summaries
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {term.summaryCount}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Created
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {term.createdAt.toLocaleDateString("en-GB", {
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
          <h2 className="text-lg font-semibold text-navy">Edit term</h2>
          <p className="mt-1.5 text-sm leading-6 text-muted">
            Correct the academic year, study year, or semester. Every change is
            audited.
          </p>
          <div className="mt-4">
            <TermEditForm
              id={term.id}
              initial={{
                academicYear: term.academicYear,
                studyYear: term.studyYear,
                semester: term.semester,
              }}
            />
          </div>
        </section>
      ) : (
        <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm text-muted shadow-sm">
          Only administrators can edit academic terms.
        </p>
      )}
    </div>
  );
}
