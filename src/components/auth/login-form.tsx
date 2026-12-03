"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";

interface LoginApiResponse {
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

export function LoginForm() {
  const router = useRouter();
  const studentIdId = useId();
  const passwordId = useId();
  const studentIdErrorId = useId();
  const passwordErrorId = useId();
  const passwordHintId = useId();

  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending) {
      return;
    }

    const form = new FormData(event.currentTarget);
    const studentId = String(form.get("studentId") ?? "");
    const password = String(form.get("password") ?? "");

    const clientErrors: Record<string, string> = {};

    if (!studentId.trim()) {
      clientErrors.studentId = "Student ID is required.";
    }

    if (!password) {
      clientErrors.password = "Password is required.";
    }

    setError(null);
    setFieldErrors(clientErrors);

    if (Object.keys(clientErrors).length > 0) {
      return;
    }

    setPending(true);

    try {
      const response = await fetch("/api/auth/student/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, password }),
        credentials: "same-origin",
      });

      let data: LoginApiResponse = {};

      try {
        data = (await response.json()) as LoginApiResponse;
      } catch {
        data = {};
      }

      if (response.ok && data.ok) {
        router.replace("/dashboard");
        router.refresh();
        return;
      }

      setFieldErrors(data.fieldErrors ?? {});

      if (response.status === 429) {
        const seconds = data.retryAfterSeconds ?? 900;
        setError(`Too many attempts. Please try again in ${formatWait(seconds)}.`);
      } else if (response.status === 401) {
        setError("Invalid student ID or password.");
      } else {
        setError(
          data.error ?? "Unable to sign in right now. Please try again."
        );
      }
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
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
          htmlFor={studentIdId}
          className="block text-sm font-medium text-navy"
        >
          Student ID
        </label>
        <input
          id={studentIdId}
          name="studentId"
          type="text"
          autoComplete="username"
          spellCheck={false}
          required
          disabled={pending}
          aria-invalid={Boolean(fieldErrors.studentId)}
          aria-describedby={
            fieldErrors.studentId ? studentIdErrorId : undefined
          }
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm placeholder:text-muted/70 focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
          placeholder="e.g. RMD15003"
        />
        {fieldErrors.studentId ? (
          <p id={studentIdErrorId} className="mt-1.5 text-sm text-danger">
            {fieldErrors.studentId}
          </p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor={passwordId}
          className="block text-sm font-medium text-navy"
        >
          Password
        </label>
        <div className="relative mt-1.5">
          <input
            id={passwordId}
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            disabled={pending}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={
              fieldErrors.password ? passwordErrorId : passwordHintId
            }
            className="block w-full rounded-lg border border-line bg-white px-3 py-2.5 pr-16 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            aria-pressed={showPassword}
            aria-controls={passwordId}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-xs font-semibold text-navy hover:text-navy-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
        {fieldErrors.password ? (
          <p id={passwordErrorId} className="mt-1.5 text-sm text-danger">
            {fieldErrors.password}
          </p>
        ) : (
          <p id={passwordHintId} className="mt-1.5 text-xs text-muted">
            Passwords are case-sensitive.
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex w-full items-center justify-center rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
