"use client";

import { Suspense, useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { login, type AuthState } from "@/app/actions/auth";

export function LoginForm({ fixedRole }: { fixedRole?: "student" | "staff" }) {
  const searchParams = useSearchParams();
  const initialRole =
    fixedRole ??
    (searchParams.get("role") === "staff" ? "staff" : "student");
  const [state, formAction, pending] = useActionState(
    login,
    {} as AuthState
  );

  return (
    <main className="auth-layout">
      <section className="auth-panel">
        <div className="brand-mark">SG</div>
        <p className="eyebrow">Secure account access</p>
        <h1>{fixedRole === "staff" ? "Staff sign in" : fixedRole === "student" ? "Student sign in" : "Sign in"}</h1>
        <form action={formAction} className="form-stack">
          {fixedRole ? (
            <input type="hidden" name="role" value={fixedRole} />
          ) : (
            <fieldset className="role-switch">
              <legend>Account type</legend>
              {(["student", "staff"] as const).map((role) => (
                <label key={role}>
                  <input
                    type="radio"
                    name="role"
                    value={role}
                    defaultChecked={initialRole === role}
                  />
                  {role === "student" ? "Student" : "Staff"}
                </label>
              ))}
            </fieldset>
          )}
          {initialRole === "student" ? (
            <label>
              Student ID
              <input name="studentId" placeholder="e.g. STU-2026001" />
            </label>
          ) : (
            <label>
              Staff username
              <input name="username" placeholder="Staff username" />
            </label>
          )}
          <label>
            Password
            <input name="password" type="password" required />
          </label>
          {state.error && <p className="form-error">{state.error}</p>}
          <button className="button button-primary" disabled={pending}>
            {pending ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="auth-layout"><section className="auth-panel">Loading...</section></main>}>
      <LoginForm />
    </Suspense>
  );
}
