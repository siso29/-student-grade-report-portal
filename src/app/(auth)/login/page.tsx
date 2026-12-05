import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/auth/login-form";
import { getCurrentStudent } from "@/server/dal/auth";

export const metadata: Metadata = {
  title: "Student sign in",
};

export const instant = false;

export default async function LoginPage() {
  const student = await getCurrentStudent();

  if (student) {
    redirect("/dashboard");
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
            <p className="text-xs text-white/70">Student Grade Portal</p>
          </div>
        </div>

        <div className="relative mt-12 max-w-md lg:mt-0">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
            Official academic records
          </p>
          <h1 className="mt-4 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            Your results.
            <br />
            Your future.
          </h1>
          <p className="mt-4 text-sm leading-6 text-white/75">
            Sign in securely to view your course results, semester GPA, and
            academic standing.
          </p>
          <div className="mt-8 h-1 w-16 rounded-full bg-accent" />
        </div>

        <p className="relative mt-10 text-xs text-white/60">
          Authorized access only. Activity may be logged for security.
        </p>
      </section>

      <section className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight text-navy">
            Student sign in
          </h2>
          <p className="mt-1.5 text-sm text-muted">
            Use the student ID and password issued by your university.
          </p>
          <p className="mt-2 text-xs leading-5 text-muted">
            For first sign-in, your temporary password is your student ID. You
            must change it before viewing results.
          </p>

          <div className="mt-6">
            <LoginForm />
          </div>

          <p className="mt-6 border-t border-line pt-4 text-xs leading-5 text-muted">
            Forgot your password? Contact the university registrar or ICT
            office to have it reset.
          </p>

          <p className="mt-2 text-xs leading-5 text-muted">
            University staff?{" "}
            <Link
              href="/admin/login"
              className="font-semibold text-navy underline underline-offset-2"
            >
              Staff sign in
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
