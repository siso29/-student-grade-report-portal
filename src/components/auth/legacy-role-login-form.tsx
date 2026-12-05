"use client";

import { useActionState } from "react";
import { login, type AuthState } from "@/app/actions/auth";

export function LegacyRoleLoginForm({
  role,
}: {
  role: "student" | "staff";
}) {
  const [state, formAction, pending] = useActionState(login, {} as AuthState);

  return (
    <main className="auth-layout">
      <section className="auth-panel">
        <div className="brand-mark">SG</div>
        <p className="eyebrow">Secure account access</p>
        <h1>{role === "staff" ? "Staff sign in" : "Student sign in"}</h1>
        <form action={formAction} className="form-stack">
          <input type="hidden" name="role" value={role} />
          <label>
            {role === "student" ? "Student ID" : "Staff username"}
            <input
              name={role === "student" ? "studentId" : "username"}
              placeholder={
                role === "student" ? "e.g. STU-2026001" : "Staff username"
              }
              required
            />
          </label>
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
