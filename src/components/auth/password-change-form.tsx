"use client";

import { useId, useState } from "react";
import Link from "next/link";

interface PasswordApiResponse {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  retryAfterSeconds?: number;
}

function formatWait(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} second${seconds === 1 ? "" : "s"}`;
  }

  const minutes = Math.ceil(seconds / 60);

  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

function validate(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!currentPassword) {
    errors.currentPassword = "Current password is required.";
  }

  if (!newPassword) {
    errors.newPassword = "New password is required.";
  } else if (newPassword.length < 8) {
    errors.newPassword = "New password must be at least 8 characters.";
  } else if (!/[a-z]/.test(newPassword) || !/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
    errors.newPassword =
      "New password must include uppercase, lowercase, and numeric characters.";
  } else if (currentPassword && newPassword === currentPassword) {
    errors.newPassword =
      "New password must be different from the current password.";
  }

  if (!confirmPassword) {
    errors.confirmPassword = "Password confirmation is required.";
  } else if (confirmPassword !== newPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }

  return errors;
}

export function PasswordChangeForm() {
  const currentId = useId();
  const newId = useId();
  const confirmId = useId();
  const currentErrorId = useId();
  const newErrorId = useId();
  const confirmErrorId = useId();
  const hintId = useId();

  const [showPasswords, setShowPasswords] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) {
      return;
    }

    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = String(data.get("currentPassword") ?? "");
    const newPassword = String(data.get("newPassword") ?? "");
    const confirmPassword = String(data.get("confirmPassword") ?? "");

    const clientErrors = validate(
      currentPassword,
      newPassword,
      confirmPassword
    );

    setError(null);
    setSuccess(false);
    setFieldErrors(clientErrors);

    if (Object.keys(clientErrors).length > 0) {
      return;
    }

    setPending(true);

    try {
      const response = await fetch("/api/auth/student/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
        credentials: "same-origin",
      });

      let body: PasswordApiResponse = {};

      try {
        body = (await response.json()) as PasswordApiResponse;
      } catch {
        body = {};
      }

      if (response.ok && body.ok) {
        setFieldErrors({});
        setSuccess(true);
        form.reset();
        return;
      }

      setFieldErrors(body.fieldErrors ?? {});

      if (response.status === 429) {
        const seconds = body.retryAfterSeconds ?? 900;
        setError(
          `Too many attempts. Please try again in ${formatWait(seconds)}.`
        );
      } else if (response.status === 401) {
        setError("Your session has expired. Please sign in again.");
      } else {
        setError(
          body.error ?? "Unable to change your password. Please try again."
        );
      }
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  const inputType = showPasswords ? "text" : "password";

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {success ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-lg border border-success/30 bg-green-50 px-3 py-2.5 text-sm text-success"
        >
          Your password has been changed. You are still signed in on this
          device.{" "}
          <Link
            href="/dashboard"
            className="font-semibold underline underline-offset-2"
          >
            Back to dashboard
          </Link>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-lg border border-danger/30 bg-red-50 px-3 py-2.5 text-sm text-danger"
        >
          {error}
        </div>
      ) : null}

      <div>
        <label
          htmlFor={currentId}
          className="block text-sm font-medium text-navy"
        >
          Current password
        </label>
        <input
          id={currentId}
          name="currentPassword"
          type={inputType}
          autoComplete="current-password"
          required
          disabled={pending}
          aria-invalid={Boolean(fieldErrors.currentPassword)}
          aria-describedby={
            fieldErrors.currentPassword ? currentErrorId : undefined
          }
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        {fieldErrors.currentPassword ? (
          <p id={currentErrorId} className="mt-1.5 text-sm text-danger">
            {fieldErrors.currentPassword}
          </p>
        ) : null}
      </div>

      <div>
        <label htmlFor={newId} className="block text-sm font-medium text-navy">
          New password
        </label>
        <input
          id={newId}
          name="newPassword"
          type={inputType}
          autoComplete="new-password"
          required
          disabled={pending}
          aria-invalid={Boolean(fieldErrors.newPassword)}
          aria-describedby={fieldErrors.newPassword ? newErrorId : hintId}
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        {fieldErrors.newPassword ? (
          <p id={newErrorId} className="mt-1.5 text-sm text-danger">
            {fieldErrors.newPassword}
          </p>
        ) : (
          <p id={hintId} className="mt-1.5 text-xs text-muted">
            At least 8 characters with uppercase, lowercase, and a number.
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor={confirmId}
          className="block text-sm font-medium text-navy"
        >
          Confirm new password
        </label>
        <input
          id={confirmId}
          name="confirmPassword"
          type={inputType}
          autoComplete="new-password"
          required
          disabled={pending}
          aria-invalid={Boolean(fieldErrors.confirmPassword)}
          aria-describedby={
            fieldErrors.confirmPassword ? confirmErrorId : undefined
          }
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        {fieldErrors.confirmPassword ? (
          <p id={confirmErrorId} className="mt-1.5 text-sm text-danger">
            {fieldErrors.confirmPassword}
          </p>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setShowPasswords((value) => !value)}
          aria-pressed={showPasswords}
          className="text-xs font-semibold text-navy hover:text-navy-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
        >
          {showPasswords ? "Hide passwords" : "Show passwords"}
        </button>

        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center justify-center rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Saving…" : "Change password"}
        </button>
      </div>
    </form>
  );
}
