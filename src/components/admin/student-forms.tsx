"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";

import {
  createStudentAction,
  resetStudentPasswordAction,
  setStudentActiveAction,
  updateStudentAction,
  type AdminStudentState,
} from "@/app/actions/admin-students";

const initialState: AdminStudentState = {};

function FieldError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }

  return <p className="mt-1.5 text-sm text-danger">{message}</p>;
}

function Alert({ state }: { state: AdminStudentState }) {
  if (state.error) {
    return (
      <div
        role="alert"
        aria-live="polite"
        className="rounded-lg border border-danger/30 bg-red-50 px-3 py-2.5 text-sm text-danger"
      >
        {state.error}
      </div>
    );
  }

  if (state.success) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="rounded-lg border border-success/30 bg-green-50 px-3 py-2.5 text-sm text-success"
      >
        {state.success}
      </div>
    );
  }

  return null;
}

export function StudentCreateForm() {
  const router = useRouter();
  const studentIdId = useId();
  const nameId = useId();
  const passwordId = useId();
  const [state, formAction, pending] = useActionState(
    createStudentAction,
    initialState
  );
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (state.createdId) {
      router.push(`/admin/students/${state.createdId}`);
    }
  }, [router, state.createdId]);

  return (
    <form action={formAction} className="space-y-4">
      <Alert state={state} />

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
          required
          maxLength={64}
          spellCheck={false}
          autoComplete="off"
          placeholder="e.g. RMD15003"
          disabled={pending}
          aria-invalid={Boolean(state.fieldErrors?.studentId)}
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        <FieldError message={state.fieldErrors?.studentId} />
      </div>

      <div>
        <label htmlFor={nameId} className="block text-sm font-medium text-navy">
          Full name
        </label>
        <input
          id={nameId}
          name="fullName"
          type="text"
          required
          minLength={2}
          maxLength={120}
          autoComplete="name"
          disabled={pending}
          aria-invalid={Boolean(state.fieldErrors?.fullName)}
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        <FieldError message={state.fieldErrors?.fullName} />
      </div>

      <div>
        <label
          htmlFor={passwordId}
          className="block text-sm font-medium text-navy"
        >
          Temporary password
        </label>
        <div className="relative mt-1.5">
          <input
            id={passwordId}
            name="initialPassword"
            type={showPassword ? "text" : "password"}
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            disabled={pending}
            aria-invalid={Boolean(state.fieldErrors?.initialPassword)}
            className="block w-full rounded-lg border border-line bg-white px-3 py-2.5 pr-16 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-0 flex items-center px-3 text-xs font-semibold text-navy hover:text-navy-soft"
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
        <p className="mt-1.5 text-xs text-muted">
          At least 8 characters with uppercase, lowercase, and a number. The
          student must change it at first sign-in.
        </p>
        <FieldError message={state.fieldErrors?.initialPassword} />
      </div>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Registering…" : "Register student"}
      </button>
    </form>
  );
}

export function StudentEditForm({
  id,
  initialFullName,
}: {
  id: string;
  initialFullName: string;
}) {
  const nameId = useId();
  const [state, formAction, pending] = useActionState(
    updateStudentAction,
    initialState
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <Alert state={state} />

      <div>
        <label htmlFor={nameId} className="block text-sm font-medium text-navy">
          Full name
        </label>
        <input
          id={nameId}
          name="fullName"
          type="text"
          defaultValue={initialFullName}
          required
          minLength={2}
          maxLength={120}
          autoComplete="name"
          disabled={pending}
          aria-invalid={Boolean(state.fieldErrors?.fullName)}
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        <p className="mt-1.5 text-xs text-muted">
          Student ID and academic records are protected and cannot be edited
          here.
        </p>
        <FieldError message={state.fieldErrors?.fullName} />
      </div>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save name"}
      </button>
    </form>
  );
}

export function StudentStatusForm({
  id,
  isActive,
}: {
  id: string;
  isActive: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    setStudentActiveAction,
    initialState
  );

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (
          !window.confirm(
            isActive
              ? "Deactivate this student? All of their sessions will be revoked."
              : "Activate this student account?"
          )
        ) {
          event.preventDefault();
        }
      }}
      className="space-y-3"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!isActive)} />
      <Alert state={state} />
      <p className="text-sm leading-6 text-muted">
        {isActive
          ? "The account is active and can sign in. Deactivating it immediately revokes every student session."
          : "The account is inactive and cannot sign in. Activating it restores access."}
      </p>
      <button
        type="submit"
        disabled={pending}
        className={
          isActive
            ? "inline-flex items-center justify-center rounded-lg border border-danger/40 bg-white px-4 py-2.5 text-sm font-semibold text-danger transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
            : "inline-flex items-center justify-center rounded-lg bg-success px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        }
      >
        {pending
          ? "Updating…"
          : isActive
            ? "Deactivate account"
            : "Activate account"}
      </button>
    </form>
  );
}

export function StudentPasswordResetForm({ id }: { id: string }) {
  const newPasswordId = useId();
  const confirmPasswordId = useId();
  const [state, formAction, pending] = useActionState(
    resetStudentPasswordAction,
    initialState
  );
  const [showPasswords, setShowPasswords] = useState(false);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <Alert state={state} />

      <div>
        <label
          htmlFor={newPasswordId}
          className="block text-sm font-medium text-navy"
        >
          Temporary password
        </label>
        <input
          id={newPasswordId}
          name="newPassword"
          type={showPasswords ? "text" : "password"}
          required
          minLength={8}
          maxLength={128}
          autoComplete="new-password"
          disabled={pending}
          aria-invalid={Boolean(state.fieldErrors?.newPassword)}
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        <FieldError message={state.fieldErrors?.newPassword} />
      </div>

      <div>
        <label
          htmlFor={confirmPasswordId}
          className="block text-sm font-medium text-navy"
        >
          Confirm temporary password
        </label>
        <input
          id={confirmPasswordId}
          name="confirmPassword"
          type={showPasswords ? "text" : "password"}
          required
          minLength={8}
          maxLength={128}
          autoComplete="new-password"
          disabled={pending}
          aria-invalid={Boolean(state.fieldErrors?.confirmPassword)}
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        <FieldError message={state.fieldErrors?.confirmPassword} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setShowPasswords((value) => !value)}
          aria-pressed={showPasswords}
          className="text-xs font-semibold text-navy hover:text-navy-soft"
        >
          {showPasswords ? "Hide passwords" : "Show passwords"}
        </button>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center justify-center rounded-lg border border-navy px-4 py-2.5 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Resetting…" : "Set temporary password"}
        </button>
      </div>

      <p className="text-xs leading-5 text-muted">
        Setting a temporary password revokes every existing student session and
        forces a password change at next sign-in. Share the temporary password
        through a secure channel.
      </p>
    </form>
  );
}
