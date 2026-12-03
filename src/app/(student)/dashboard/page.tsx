import type { Metadata } from "next";
import Link from "next/link";

import { requireStudent } from "@/server/dal/auth";

export const metadata: Metadata = {
  title: "Dashboard",
};

export const instant = false;

export default async function DashboardPage() {
  const student = await requireStudent();

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-muted">Student dashboard</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
          Welcome, {student.fullName}
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          Student ID:{" "}
          <span className="font-medium text-foreground">
            {student.studentId}
          </span>
        </p>
      </div>

      {student.mustChangePassword ? (
        <section className="rounded-xl border border-accent/40 bg-amber-50 px-5 py-4">
          <h2 className="text-sm font-semibold text-amber-900">
            Change your temporary password
          </h2>
          <p className="mt-1 text-sm leading-6 text-amber-900/90">
            You are signed in with a temporary password. Set a new one to
            protect your account.
          </p>
          <Link
            href="/settings/password"
            className="mt-3 inline-flex rounded-md bg-navy px-3 py-2 text-sm font-semibold text-white hover:bg-navy-soft"
          >
            Change password
          </Link>
        </section>
      ) : null}

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-navy">Academic results</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
          Your course results, semester GPA, and cumulative GPA will appear
          here once they are published by the registrar. No results are shown
          until an official record is available.
        </p>
        <Link
          href="/results"
          className="mt-4 inline-flex rounded-md border border-navy px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white"
        >
          View results
        </Link>
      </section>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-navy">Account</h2>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Full name
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {student.fullName}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Student ID
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {student.studentId}
            </dd>
          </div>
        </dl>
        <p className="mt-4 border-t border-line pt-4 text-xs leading-5 text-muted">
          You are signed in with a secure server-side session.{" "}
          <Link
            href="/settings/password"
            className="font-semibold text-navy underline underline-offset-2"
          >
            Change password
          </Link>
          . Sign out from the header when you finish, especially on a shared
          computer.
        </p>
      </section>
    </div>
  );
}
