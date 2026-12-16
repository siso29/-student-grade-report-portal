import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { LoginForm } from "@/components/auth/login-form";
import { PortalLogo } from "@/components/brand/portal-logo";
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
    <main className="auth-page">
      <section className="auth-panel auth-panel-compact">
        <Link
          href="/"
          className="auth-brand"
          aria-label="Software Engineering Student Portal home"
        >
          <PortalLogo size={56} className="brand-logo" />
        </Link>
        <h1 className="auth-title">Student sign in</h1>
        <LoginForm />
        <p className="auth-note">
          Sign in with your Student ID and private temporary PIN. You will be
          asked to set a personal password on your first sign-in.
        </p>
        <Link className="auth-switch" href="/admin/login">
          Staff sign in
        </Link>
      </section>
    </main>
  );
}
