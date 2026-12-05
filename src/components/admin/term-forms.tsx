"use client";

import { useActionState, useEffect, useId } from "react";
import { useRouter } from "next/navigation";

import {
  createTermAction,
  updateTermAction,
  type AdminTermState,
} from "@/app/actions/admin-terms";

const initialState: AdminTermState = {};

function FieldError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }

  return <p className="mt-1.5 text-sm text-danger">{message}</p>;
}

function Alert({ state }: { state: AdminTermState }) {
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

function TermFields({
  initial,
  pending,
  fieldErrors,
}: {
  initial?: {
    academicYear: string;
    studyYear: number;
    semester: "I" | "II";
  };
  pending: boolean;
  fieldErrors?: Record<string, string>;
}) {
  const yearId = useId();
  const studyYearId = useId();
  const semesterId = useId();

  return (
    <>
      <div>
        <label
          htmlFor={yearId}
          className="block text-sm font-medium text-navy"
        >
          Academic year
        </label>
        <input
          id={yearId}
          name="academicYear"
          type="text"
          required
          inputMode="numeric"
          placeholder="2025/2026"
          pattern="\d{4}/\d{4}"
          defaultValue={initial?.academicYear}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors?.academicYear)}
          className="mt-1.5 block w-48 rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        <p className="mt-1.5 text-xs text-muted">
          Use consecutive years, for example 2025/2026.
        </p>
        <FieldError message={fieldErrors?.academicYear} />
      </div>

      <div>
        <label
          htmlFor={studyYearId}
          className="block text-sm font-medium text-navy"
        >
          Study year
        </label>
        <input
          id={studyYearId}
          name="studyYear"
          type="number"
          required
          min={1}
          max={7}
          step={1}
          defaultValue={initial?.studyYear ?? 1}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors?.studyYear)}
          className="mt-1.5 block w-32 rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        <FieldError message={fieldErrors?.studyYear} />
      </div>

      <div>
        <label
          htmlFor={semesterId}
          className="block text-sm font-medium text-navy"
        >
          Semester
        </label>
        <select
          id={semesterId}
          name="semester"
          defaultValue={initial?.semester ?? "I"}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors?.semester)}
          className="mt-1.5 block w-40 rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        >
          <option value="I">Semester I</option>
          <option value="II">Semester II</option>
        </select>
        <FieldError message={fieldErrors?.semester} />
      </div>
    </>
  );
}

export function TermCreateForm() {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    createTermAction,
    initialState
  );

  useEffect(() => {
    if (state.createdId) {
      router.push(`/admin/terms/${state.createdId}`);
    }
  }, [router, state.createdId]);

  return (
    <form action={formAction} className="space-y-4">
      <Alert state={state} />
      <TermFields pending={pending} fieldErrors={state.fieldErrors} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Adding…" : "Add term"}
      </button>
    </form>
  );
}

export function TermEditForm({
  id,
  initial,
}: {
  id: string;
  initial: {
    academicYear: string;
    studyYear: number;
    semester: "I" | "II";
  };
}) {
  const [state, formAction, pending] = useActionState(
    updateTermAction,
    initialState
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <Alert state={state} />
      <TermFields
        initial={initial}
        pending={pending}
        fieldErrors={state.fieldErrors}
      />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save term"}
      </button>
    </form>
  );
}
