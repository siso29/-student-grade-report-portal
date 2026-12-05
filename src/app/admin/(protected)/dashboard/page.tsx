import type { Metadata } from "next";
import Link from "next/link";

import { requireStaff } from "@/server/dal/auth";

export const metadata: Metadata = {
  title: "Staff dashboard",
};

export const instant = false;

const ROLE_LABELS = {
  ADMIN: "Administrator",
  STAFF: "Staff",
} as const;

export default async function AdminDashboardPage() {
  const staff = await requireStaff();

  return (
    <div className="space-y-6">
      <section className="dashboard-welcome admin-dashboard-welcome">
        <div>
          <p className="dashboard-eyebrow">Staff workspace</p>
          <h1>
            Welcome, {staff.username}
          </h1>
          <p className="dashboard-subtitle">
            Manage course results and student records.
          </p>
        </div>
        <span className="dashboard-role">{ROLE_LABELS[staff.role]}</span>
      </section>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        <section className="dashboard-card rounded-2xl border border-line bg-surface p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-navy">Grade import</h2>
            <span className="rounded-full bg-background px-2.5 py-1 text-xs font-medium text-muted">
              Import
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-muted">
            Validate a CSV of course grades, review the summary, then confirm
            the import. Imported grades are saved as drafts until published.
          </p>
          <Link
            href="/admin/import"
            className="mt-4 inline-flex rounded-md border border-navy px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white"
          >
            Open grade import
          </Link>
        </section>

        <section className="dashboard-card rounded-2xl border border-line bg-surface p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-navy">Grades</h2>
            <span className="rounded-full bg-background px-2.5 py-1 text-xs font-medium text-muted">
              Review
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-muted">
            Enter grades manually, review drafts, and publish verified results.
            Students only see published grades.
          </p>
          <Link
            href="/admin/grades"
            className="mt-4 inline-flex rounded-md border border-navy px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white"
          >
            Manage grades
          </Link>
        </section>

        <section className="dashboard-card rounded-2xl border border-line bg-surface p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-navy">Course catalogue</h2>
            <span className="rounded-full bg-background px-2.5 py-1 text-xs font-medium text-muted">
              {staff.role === "ADMIN" ? "Manage" : "View"}
            </span>
          </div>
          <p className="mt-2 text-sm leading-6 text-muted">
            Browse course codes, titles, and credit hours. Administrators can
            add courses and correct catalogue details.
          </p>
          <Link
            href="/admin/courses"
            className="mt-4 inline-flex rounded-md border border-navy px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white"
          >
            View courses
          </Link>
        </section>

        <section className="dashboard-card rounded-2xl border border-line bg-surface p-6 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-navy">Student records</h2>
            <span className="rounded-full bg-background px-2.5 py-1 text-xs font-medium text-muted">
              {staff.role === "ADMIN" ? "Manage" : "Admin only"}
            </span>
          </div>
          {staff.role === "ADMIN" ? (
            <>
              <p className="mt-2 text-sm leading-6 text-muted">
                Register students, search records, correct names, activate or
                deactivate accounts, and reset temporary passwords. Every
                change is audited.
              </p>
              <Link
                href="/admin/students"
                className="mt-4 inline-flex rounded-md border border-navy px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white"
              >
                Manage students
              </Link>
            </>
          ) : (
            <p className="mt-2 text-sm leading-6 text-muted">
              Student record management is restricted to administrators. Ask an
              administrator if a student record needs to be corrected.
            </p>
          )}
        </section>
      </div>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-navy">Account</h2>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Username
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {staff.username}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Role
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {ROLE_LABELS[staff.role]}
            </dd>
          </div>
        </dl>
        <p className="mt-4 border-t border-line pt-4 text-xs leading-5 text-muted">
          Staff actions are audited. Sign out from the header when you finish,
          especially on a shared computer.
        </p>
      </section>
    </div>
  );
}
