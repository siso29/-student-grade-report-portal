import type { Metadata } from "next";
import Link from "next/link";

import { StudentCreateForm } from "@/components/admin/student-forms";
import { requireAdmin } from "@/server/dal/auth";

export const metadata: Metadata = {
  title: "Register student",
};

export const instant = false;

export default async function NewStudentPage() {
  await requireAdmin();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href="/admin/students"
          className="text-sm font-medium text-navy hover:text-navy-soft"
        >
          ← Back to students
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
          Register student
        </h1>
        <p className="mt-1.5 text-sm leading-6 text-muted">
          Create a student account with a temporary password. The student must
          change it at first sign-in. Every registration is audited.
        </p>
      </div>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <StudentCreateForm />
      </section>

      <p className="text-xs leading-5 text-muted">
        Do not share temporary passwords in bulk messages. Give each student
        their password through a secure channel and ask them to change it
        immediately.
      </p>
    </div>
  );
}
