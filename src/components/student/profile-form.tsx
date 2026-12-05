"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";

interface ProfileApiResponse {
  ok?: boolean;
  fullName?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
}

export function ProfileForm({ initialFullName }: { initialFullName: string }) {
  const router = useRouter();
  const nameId = useId();
  const errorId = useId();
  const hintId = useId();

  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) {
      return;
    }

    const form = event.currentTarget;
    const fullName = String(new FormData(form).get("fullName") ?? "").trim();

    setError(null);
    setFieldError(null);
    setSuccess(false);

    if (fullName.length < 2) {
      setFieldError("Full name is required.");
      return;
    }

    setPending(true);

    try {
      const response = await fetch("/api/student/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName }),
        credentials: "same-origin",
      });

      let body: ProfileApiResponse = {};

      try {
        body = (await response.json()) as ProfileApiResponse;
      } catch {
        body = {};
      }

      if (response.ok && body.ok) {
        setSuccess(true);
        router.refresh();
        return;
      }

      if (response.status === 401) {
        setError("Your session has expired. Please sign in again.");
        return;
      }

      setFieldError(body.fieldErrors?.fullName ?? null);
      setError(body.error ?? "Unable to update your profile. Please try again.");
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {success ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-lg border border-success/30 bg-green-50 px-3 py-2.5 text-sm text-success"
        >
          Your profile has been updated.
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
          htmlFor={nameId}
          className="block text-sm font-medium text-navy"
        >
          Full name
        </label>
        <input
          id={nameId}
          name="fullName"
          type="text"
          defaultValue={initialFullName}
          autoComplete="name"
          required
          minLength={2}
          maxLength={120}
          disabled={pending}
          aria-invalid={Boolean(fieldError)}
          aria-describedby={fieldError ? errorId : hintId}
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        {fieldError ? (
          <p id={errorId} className="mt-1.5 text-sm text-danger">
            {fieldError}
          </p>
        ) : (
          <p id={hintId} className="mt-1.5 text-xs text-muted">
            Use the name as it appears on your university records. Student ID,
            grades, and account status cannot be changed here.
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}
