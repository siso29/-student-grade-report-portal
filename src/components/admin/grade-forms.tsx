"use client";

import { useActionState, useEffect, useId } from "react";
import { useRouter } from "next/navigation";

import {
  createGradeAction,
  publishGradeAction,
  unpublishGradeAction,
  updateGradeAction,
  type AdminGradeState,
} from "@/app/actions/admin-grades";
import type { GradeFormOptions } from "@/server/dal/admin-grades";

const initialState: AdminGradeState = {};

function FieldError({ message }: { message?: string }) {
  if (!message) {
    return null;
  }

  return <p className="mt-1.5 text-sm text-danger">{message}</p>;
}

function Alert({ state }: { state: AdminGradeState }) {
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

function GradeFields({
  options,
  initial,
  pending,
  fieldErrors,
  lockRelations = false,
}: {
  options: GradeFormOptions;
  initial?: {
    studentId?: string;
    courseId?: string;
    academicTermId?: string;
    numericGrade?: number;
    letterGrade?: string;
    gradePoint?: number;
  };
  pending: boolean;
  fieldErrors?: Record<string, string>;
  lockRelations?: boolean;
}) {
  const studentId = useId();
  const courseId = useId();
  const termId = useId();
  const numericId = useId();
  const letterId = useId();
  const pointId = useId();

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {lockRelations ? (
        <>
          <input
            type="hidden"
            name="studentId"
            value={initial?.studentId ?? ""}
          />
          <input
            type="hidden"
            name="courseId"
            value={initial?.courseId ?? ""}
          />
          <input
            type="hidden"
            name="academicTermId"
            value={initial?.academicTermId ?? ""}
          />
        </>
      ) : null}
      <div className="sm:col-span-2">
        <label
          htmlFor={studentId}
          className="block text-sm font-medium text-navy"
        >
          Student
        </label>
        <select
          id={studentId}
          name="studentId"
          required
          defaultValue={initial?.studentId ?? ""}
          disabled={pending || lockRelations}
          aria-invalid={Boolean(fieldErrors?.studentId)}
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        >
          <option value="" disabled>
            Select a student
          </option>
          {options.students.map((student) => (
            <option key={student.id} value={student.id}>
              {student.label}
            </option>
          ))}
        </select>
        <FieldError message={fieldErrors?.studentId} />
      </div>

      <div>
        <label htmlFor={courseId} className="block text-sm font-medium text-navy">
          Course
        </label>
        <select
          id={courseId}
          name="courseId"
          required
          defaultValue={initial?.courseId ?? ""}
          disabled={pending || lockRelations}
          aria-invalid={Boolean(fieldErrors?.courseId)}
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        >
          <option value="" disabled>
            Select a course
          </option>
          {options.courses.map((course) => (
            <option key={course.id} value={course.id}>
              {course.label}
            </option>
          ))}
        </select>
        <FieldError message={fieldErrors?.courseId} />
      </div>

      <div>
        <label htmlFor={termId} className="block text-sm font-medium text-navy">
          Academic term
        </label>
        <select
          id={termId}
          name="academicTermId"
          required
          defaultValue={initial?.academicTermId ?? options.selectedTermId ?? ""}
          disabled={pending || lockRelations}
          aria-invalid={Boolean(fieldErrors?.academicTermId)}
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        >
          <option value="" disabled>
            Select an academic term
          </option>
          {options.terms.map((term) => (
            <option key={term.id} value={term.id}>
              {term.label}
            </option>
          ))}
        </select>
        <FieldError message={fieldErrors?.academicTermId} />
      </div>

      <div>
        <label
          htmlFor={numericId}
          className="block text-sm font-medium text-navy"
        >
          Numeric grade
        </label>
        <input
          id={numericId}
          name="numericGrade"
          type="number"
          required
          min={0}
          max={100}
          step="0.01"
          defaultValue={initial?.numericGrade}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors?.numericGrade)}
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        <FieldError message={fieldErrors?.numericGrade} />
      </div>

      <div>
        <label htmlFor={letterId} className="block text-sm font-medium text-navy">
          Letter grade
        </label>
        <input
          id={letterId}
          name="letterGrade"
          type="text"
          required
          maxLength={2}
          placeholder="A+"
          defaultValue={initial?.letterGrade}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors?.letterGrade)}
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm uppercase text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        <FieldError message={fieldErrors?.letterGrade} />
      </div>

      <div>
        <label htmlFor={pointId} className="block text-sm font-medium text-navy">
          Grade point
        </label>
        <input
          id={pointId}
          name="gradePoint"
          type="number"
          required
          min={0}
          max={5}
          step="0.01"
          defaultValue={initial?.gradePoint}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors?.gradePoint)}
          className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground shadow-sm focus:border-navy disabled:cursor-not-allowed disabled:bg-slate-50"
        />
        <FieldError message={fieldErrors?.gradePoint} />
      </div>

      <p className="text-xs leading-5 text-muted sm:col-span-2">
        Enter the official numeric mark, letter grade, and grade point exactly as
        supplied by the registrar. The portal does not calculate or infer them.
        New and corrected grades are saved as drafts.
      </p>
    </div>
  );
}

export function GradeCreateForm({
  options,
  initialStudentId,
  initialCourseId,
}: {
  options: GradeFormOptions;
  initialStudentId?: string;
  initialCourseId?: string;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    createGradeAction,
    initialState
  );

  useEffect(() => {
    if (state.createdId) {
      router.push(`/admin/grades/${state.createdId}`);
    }
  }, [router, state.createdId]);

  return (
    <form action={formAction} className="space-y-4">
      <Alert state={state} />
      <GradeFields
        options={options}
        initial={{
          studentId: initialStudentId,
          courseId: initialCourseId,
        }}
        pending={pending}
        fieldErrors={state.fieldErrors}
      />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save draft grade"}
      </button>
    </form>
  );
}

export function GradeEditForm({
  id,
  options,
  initial,
}: {
  id: string;
  options: GradeFormOptions;
  initial: {
    studentId: string;
    courseId: string;
    academicTermId: string;
    numericGrade: number;
    letterGrade: string;
    gradePoint: number;
  };
}) {
  const [state, formAction, pending] = useActionState(
    updateGradeAction,
    initialState
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <Alert state={state} />
      <GradeFields
        options={options}
        initial={initial}
        pending={pending}
        fieldErrors={state.fieldErrors}
        lockRelations
      />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Saving…" : "Save correction as draft"}
      </button>
    </form>
  );
}

export function GradePublishForm({
  id,
  status,
}: {
  id: string;
  status: "DRAFT" | "PUBLISHED";
}) {
  const [state, formAction, pending] = useActionState(
    status === "PUBLISHED" ? unpublishGradeAction : publishGradeAction,
    initialState
  );

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (
          !window.confirm(
            status === "PUBLISHED"
              ? "Unpublish this grade? The student will no longer see it."
              : "Publish this grade? The student will see it immediately."
          )
        ) {
          event.preventDefault();
        }
      }}
      className="space-y-3"
    >
      <input type="hidden" name="id" value={id} />
      <Alert state={state} />
      <p className="text-sm leading-6 text-muted">
        {status === "PUBLISHED"
          ? "This grade is visible to the student. Unpublishing hides it without deleting the record."
          : "This grade is a draft and hidden from the student. Publish it only after verifying the official values."}
      </p>
      <button
        type="submit"
        disabled={pending}
        className={
          status === "PUBLISHED"
            ? "inline-flex items-center justify-center rounded-lg border border-danger/40 bg-white px-4 py-2.5 text-sm font-semibold text-danger transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
            : "inline-flex items-center justify-center rounded-lg bg-success px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        }
      >
        {pending
          ? "Updating…"
          : status === "PUBLISHED"
            ? "Unpublish grade"
            : "Publish grade"}
      </button>
    </form>
  );
}
