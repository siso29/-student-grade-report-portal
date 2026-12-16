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
          <h1>{staff.username}</h1>
          <p className="dashboard-subtitle">{ROLE_LABELS[staff.role]}</p>
        </div>
      </section>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        <section className="dashboard-card rounded-2xl border border-line bg-surface p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-navy">Grade import</h2>
          <p className="mt-2 text-sm text-muted">
            Import draft grades from CSV.
          </p>
          <Link
            href="/admin/import"
            className="mt-4 inline-flex rounded-md border border-navy px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white"
          >
            Open import
          </Link>
        </section>

        <section className="dashboard-card rounded-2xl border border-line bg-surface p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-navy">Grades</h2>
          <p className="mt-2 text-sm text-muted">
            Review drafts and publish grades.
          </p>
          <Link
            href="/admin/grades"
            className="mt-4 inline-flex rounded-md border border-navy px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white"
          >
            Manage grades
          </Link>
        </section>

        <section className="dashboard-card rounded-2xl border border-line bg-surface p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-navy">Courses</h2>
          <p className="mt-2 text-sm text-muted">
            Course codes and credit hours.
          </p>
          <Link
            href="/admin/courses"
            className="mt-4 inline-flex rounded-md border border-navy px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white"
          >
            View courses
          </Link>
        </section>

        <section className="dashboard-card rounded-2xl border border-line bg-surface p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-navy">Students</h2>
          {staff.role === "ADMIN" ? (
            <>
              <p className="mt-2 text-sm text-muted">
                Student roster and access.
              </p>
              <Link
                href="/admin/students"
                className="mt-4 inline-flex rounded-md border border-navy px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white"
              >
                Manage students
              </Link>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted">Administrator only.</p>
          )}
        </section>
      </div>
    </div>
  );
}
