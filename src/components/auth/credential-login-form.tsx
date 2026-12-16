"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";

interface LoginApiResponse {
  ok?: boolean;
  error?: string;
  mustChangePassword?: boolean;
  fieldErrors?: Record<string, string>;
  retryAfterSeconds?: number;
}

export interface CredentialLoginFormProps {
  /** Same-origin API endpoint that accepts { [identifierName], password }. */
  readonly endpoint: string;
  /** Payload field name for the identifier (e.g. studentId, username). */
  readonly identifierName: string;
  readonly identifierLabel: string;
  readonly identifierPlaceholder?: string;
  readonly identifierAutoComplete?: string;
  /** Shown for a generic 401 so the message cannot reveal account state. */
  readonly invalidCredentialsMessage: string;
  /** Where to navigate after a successful sign-in. */
  readonly redirectTo: string;
  readonly passwordHint?: string;
  readonly passwordLabel?: string;
  readonly submitLabel?: string;
}

function formatWait(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} second${seconds === 1 ? "" : "s"}`;
  }

  const minutes = Math.ceil(seconds / 60);

  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

export function CredentialLoginForm({
  endpoint,
  identifierName,
  identifierLabel,
  identifierPlaceholder,
  identifierAutoComplete = "username",
  invalidCredentialsMessage,
  redirectTo,
  passwordHint,
  passwordLabel = "Password",
  submitLabel = "Sign in",
}: CredentialLoginFormProps) {
  const router = useRouter();
  const identifierId = useId();
  const passwordId = useId();
  const identifierErrorId = useId();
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
    const identifier = String(form.get(identifierName) ?? "");
    const password = String(form.get("password") ?? "");

    const clientErrors: Record<string, string> = {};

    if (!identifier.trim()) {
      clientErrors[identifierName] = `${identifierLabel} is required.`;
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
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [identifierName]: identifier, password }),
        credentials: "same-origin",
      });

      let data: LoginApiResponse = {};

      try {
        data = (await response.json()) as LoginApiResponse;
      } catch {
        data = {};
      }

      if (response.ok && data.ok) {
        router.replace(
          data.mustChangePassword ? "/settings/password" : redirectTo
        );
        router.refresh();
        return;
      }

      setFieldErrors(data.fieldErrors ?? {});

      if (response.status === 429) {
        const seconds = data.retryAfterSeconds ?? 900;
        setError(`Too many attempts. Please try again in ${formatWait(seconds)}.`);
      } else if (response.status === 401) {
        setError(invalidCredentialsMessage);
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
          htmlFor={identifierId}
          className="block text-sm font-medium text-navy"
        >
          {identifierLabel}
        </label>
        <input
          id={identifierId}
          name={identifierName}
          type="text"
          autoComplete={identifierAutoComplete}
          spellCheck={false}
          required
          disabled={pending}
          aria-invalid={Boolean(fieldErrors[identifierName])}
          aria-describedby={
            fieldErrors[identifierName] ? identifierErrorId : undefined
          }
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm placeholder:text-muted/70 focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
          placeholder={identifierPlaceholder}
        />
        {fieldErrors[identifierName] ? (
          <p id={identifierErrorId} className="mt-1.5 text-sm text-danger">
            {fieldErrors[identifierName]}
          </p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor={passwordId}
          className="block text-sm font-medium text-navy"
        >
          {passwordLabel}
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
              fieldErrors.password
                ? passwordErrorId
                : passwordHint
                  ? passwordHintId
                  : undefined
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
        ) : passwordHint ? (
          <p id={passwordHintId} className="mt-1.5 text-xs text-muted">
            {passwordHint}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Signing in…" : submitLabel}
      </button>
    </form>
  );
}
