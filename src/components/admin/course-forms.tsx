"use client";

import { useActionState, useEffect, useId } from "react";
import { useRouter } from "next/navigation";

import {
  createCourseAction,
  updateCourseAction,
  type AdminCourseState,
} from "@/app/actions/admin-courses";

const initialState: AdminCourseState = {};

function FieldError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }

  return <p className="mt-1.5 text-sm text-danger">{message}</p>;
}

function Alert({ state }: { state: AdminCourseState }) {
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

function CourseFields({
  initial,
  pending,
  fieldErrors,
}: {
  initial?: { code: string; title: string; credits: number };
  pending: boolean;
  fieldErrors?: Record<string, string>;
}) {
  const codeId = useId();
  const titleId = useId();
  const creditsId = useId();

  return (
    <>
      <div>
        <label htmlFor={codeId} className="block text-sm font-medium text-navy">
          Course code
        </label>
        <input
          id={codeId}
          name="code"
          type="text"
          required
          minLength={2}
          maxLength={20}
          spellCheck={false}
          autoComplete="off"
          defaultValue={initial?.code}
          placeholder="e.g. SOEng3122"
          disabled={pending}
          aria-invalid={Boolean(fieldErrors?.code)}
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm uppercase text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        <FieldError message={fieldErrors?.code} />
      </div>

      <div>
        <label htmlFor={titleId} className="block text-sm font-medium text-navy">
          Course title
        </label>
        <input
          id={titleId}
          name="title"
          type="text"
          required
          maxLength={160}
          defaultValue={initial?.title}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors?.title)}
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        <FieldError message={fieldErrors?.title} />
      </div>

      <div>
        <label
          htmlFor={creditsId}
          className="block text-sm font-medium text-navy"
        >
          Credit hours
        </label>
        <input
          id={creditsId}
          name="credits"
          type="number"
          required
          min={1}
          max={12}
          step={1}
          defaultValue={initial?.credits ?? 3}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors?.credits)}
          className="mt-1.5 block w-32 rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        <FieldError message={fieldErrors?.credits} />
      </div>
    </>
  );
}

export function CourseCreateForm() {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    createCourseAction,
    initialState
  );

  useEffect(() => {
    if (state.createdId) {
      router.push(`/admin/courses/${state.createdId}`);
    }
  }, [router, state.createdId]);

  return (
    <form action={formAction} className="space-y-4">
      <Alert state={state} />
      <CourseFields pending={pending} fieldErrors={state.fieldErrors} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Adding…" : "Add course"}
      </button>
    </form>
  );
}

export function CourseEditForm({
  id,
  initial,
}: {
  id: string;
  initial: { code: string; title: string; credits: number };
}) {
  const [state, formAction, pending] = useActionState(
    updateCourseAction,
    initialState
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <Alert state={state} />
      <CourseFields
        initial={initial}
        pending={pending}
        fieldErrors={state.fieldErrors}
      />
      <p className="text-xs leading-5 text-muted">
        Changing the course code affects how future imports match this course.
        Existing grade records keep their link to this course.
      </p>
      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save course"}
      </button>
    </form>
  );
}
