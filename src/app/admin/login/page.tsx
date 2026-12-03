import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CredentialLoginForm } from "@/components/auth/credential-login-form";
import { getCurrentStaff } from "@/server/dal/auth";

export const metadata: Metadata = {
  title: "Staff sign in",
};

export const instant = false;

export default async function StaffLoginPage() {
  const staff = await getCurrentStaff();

  if (staff) {
    redirect("/admin/dashboard");
  }

  return (
    <main className="flex min-h-screen flex-col lg:grid lg:grid-cols-[1.05fr_1fr]">
      <section className="relative flex flex-col justify-between overflow-hidden bg-navy px-6 py-10 text-white sm:px-10 lg:px-14 lg:py-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full border border-white/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-16 h-80 w-80 rounded-full border border-white/10"
        />

        <div className="relative flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-white/10 text-sm font-bold ring-1 ring-white/20">
            DDU
          </div>
          <div>
            <p className="text-sm font-semibold leading-tight">
              Dire Dawa University
            </p>
            <p className="text-xs text-white/70">Staff Portal</p>
          </div>
        </div>

        <div className="relative mt-12 max-w-md lg:mt-0">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Authorized staff access
          </p>
          <h1 className="mt-4 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            Manage results.
            <br />
            Protect records.
          </h1>
          <p className="mt-4 text-sm leading-6 text-white/75">
            Sign in to review student records, import grades, and maintain
            official academic data.
          </p>
          <div className="mt-8 h-1 w-16 rounded-full bg-accent" />
        </div>

        <p className="relative mt-10 text-xs text-white/60">
          Staff activity is logged for security and audit purposes.
        </p>
      </section>

      <section className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight text-navy">
            Staff sign in
          </h2>
          <p className="mt-1.5 text-sm text-muted">
            Use the staff account issued by the university ICT office.
          </p>

          <div className="mt-6">
            <CredentialLoginForm
              endpoint="/api/auth/staff/login"
              identifierName="username"
              identifierLabel="Username"
              identifierAutoComplete="username"
              invalidCredentialsMessage="Invalid username or password."
              redirectTo="/admin/dashboard"
              passwordHint="Staff passwords are case-sensitive."
            />
          </div>

          <p className="mt-6 border-t border-line pt-4 text-xs leading-5 text-muted">
            Need staff access or a password reset? Contact the university ICT
            office.
          </p>
        </div>
      </section>
    </main>
  );
}
