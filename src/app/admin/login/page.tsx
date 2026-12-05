import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CredentialLoginForm } from "@/components/auth/credential-login-form";
import { PortalLogo } from "@/components/brand/portal-logo";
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
    <main className="auth-page">
      <section className="auth-panel auth-panel-compact">
        <Link
          href="/"
          className="auth-brand"
          aria-label="Software Engineering Student Portal home"
        >
          <PortalLogo size={56} className="brand-logo" />
        </Link>
        <h1 className="auth-title">Staff sign in</h1>
        <CredentialLoginForm
          endpoint="/api/auth/staff/login"
          identifierName="username"
          identifierLabel="Username"
          identifierAutoComplete="username"
          invalidCredentialsMessage="Invalid username or password."
          redirectTo="/admin/dashboard"
          passwordHint="Staff passwords are case-sensitive."
        />
        <Link className="auth-switch" href="/login">
          Student sign in
        </Link>
      </section>
    </main>
  );
}
