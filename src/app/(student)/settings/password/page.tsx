import type { Metadata } from "next";
import Link from "next/link";

import { PasswordChangeForm } from "@/components/auth/password-change-form";
import { requireStudent } from "@/server/dal/auth";

export const metadata: Metadata = {
  title: "Change password",
};

export const instant = false;

export default async function ChangePasswordPage() {
  const student = await requireStudent();

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <Link
          href="/dashboard"
          className="text-sm font-medium text-navy hover:text-navy-soft"
        >
          ← Back to dashboard
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
          Change password
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          Signed in as{" "}
          <span className="font-medium text-foreground">
            {student.studentId}
          </span>
          . Choose a strong password you do not use elsewhere.
        </p>
      </div>

      {student.mustChangePassword ? (
        <div className="rounded-lg border border-accent/40 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          You are signed in with a temporary password. Please change it now to
          secure your account.
        </div>
      ) : null}

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <PasswordChangeForm />
      </section>

      <p className="text-xs leading-5 text-muted">
        Changing your password signs out your other devices. If you suspect
        someone else knows your password, change it immediately and contact
        your portal administrator.
      </p>
    </div>
  );
}
