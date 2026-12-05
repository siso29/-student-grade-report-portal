"use client";

import { useActionState } from "react";
import Link from "next/link";
import { changePassword, type AuthState } from "@/app/actions/auth";

export default function ChangePasswordPage() {
  const [state, formAction, pending] = useActionState(
    changePassword,
    {} as AuthState
  );

  return (
    <main className="auth-layout">
      <section className="auth-panel">
        <p className="eyebrow">Account security</p>
        <h1>Change password</h1>
        <p className="muted">Choose a password with at least 8 characters.</p>
        <form action={formAction} className="form-stack">
          <label>
            Current password
            <input name="currentPassword" type="password" required />
          </label>
          <label>
            New password
            <input name="newPassword" type="password" minLength={8} required />
          </label>
          <label>
            Confirm new password
            <input name="confirmPassword" type="password" required />
          </label>
          {state.error && <p className="form-error">{state.error}</p>}
          <button className="button button-primary" disabled={pending}>
            {pending ? "Updating..." : "Update password"}
          </button>
          <Link className="text-link" href="/student">
            Back to results
          </Link>
        </form>
      </section>
    </main>
  );
}
