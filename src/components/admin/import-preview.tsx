"use client";

import { useId, useState } from "react";

import type { ImportPreviewPayload } from "@/lib/import/preview";

interface PreviewResponse extends ImportPreviewPayload {
  fileName?: string;
  byteSize?: number;
  error?: string;
  retryAfterSeconds?: number;
}

interface ApplySummary {
  totalRows: number;
  students: number;
  courses: number;
  terms: number;
  gradesUpserted: number;
}

interface ApplyResponse {
  ok?: boolean;
  batchId?: string;
  summary?: ApplySummary;
  error?: string;
  retryAfterSeconds?: number;
  unknownStudentCount?: number;
  unknownStudentIds?: string[];
  conflicts?: Array<{
    code: string;
    titles: string[];
    credits: number[];
  }>;
  headerErrors?: string[];
}

const EMPTY_PREVIEW: PreviewResponse = {
  ok: false,
  headerErrors: [],
  totalDataRows: 0,
  acceptedCount: 0,
  rejectedCount: 0,
  acceptedStudentCount: 0,
  acceptedCourseCount: 0,
  acceptedTermCount: 0,
  accepted: [],
  rejected: [],
  acceptedTruncated: false,
  rejectedTruncated: false,
};

function formatWait(seconds: number): string {
  if (seconds < 60) {
    return `${seconds} second${seconds === 1 ? "" : "s"}`;
  }

  const minutes = Math.ceil(seconds / 60);

  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  return `${(bytes / 1024).toFixed(1)} KB`;
}

function StatCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "neutral" | "success" | "danger";
}) {
  const toneClass =
    tone === "success"
      ? "text-success"
      : tone === "danger"
        ? "text-danger"
        : "text-navy";

  return (
    <div className="rounded-lg border border-line bg-background px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </p>
      <p className={`mt-0.5 text-2xl font-semibold tabular-nums ${toneClass}`}>
        {value}
      </p>
    </div>
  );
}

export function ImportPreview() {
  const fileId = useId();
  const hintId = useId();

  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PreviewResponse | null>(null);
  const [formKey, setFormKey] = useState(0);

  const [confirming, setConfirming] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [applyDetails, setApplyDetails] = useState<string[]>([]);
  const [applied, setApplied] = useState<{
    batchId: string;
    summary: ApplySummary;
  } | null>(null);

  const busy = pending || applying;

  function clearApplyState() {
    setConfirming(false);
    setApplying(false);
    setApplyError(null);
    setApplyDetails([]);
    setApplied(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (busy) {
      return;
    }

    if (!file) {
      setError("Choose a CSV file first.");
      return;
    }

    setError(null);
    setResult(null);
    clearApplyState();
    setPending(true);

    try {
      const body = new FormData();
      body.append("file", file);

      const response = await fetch("/api/admin/import/preview", {
        method: "POST",
        body,
        credentials: "same-origin",
      });

      let data: PreviewResponse;

      try {
        data = (await response.json()) as PreviewResponse;
      } catch {
        data = { ...EMPTY_PREVIEW };
      }

      if (!response.ok) {
        if (response.status === 429) {
          const seconds = data.retryAfterSeconds ?? 300;
          setError(
            `Too many previews. Please try again in ${formatWait(seconds)}.`
          );
        } else if (response.status === 401) {
          setError("Your session has expired. Please sign in again.");
        } else {
          setError(
            data.error ?? "Unable to validate the file. Please try again."
          );
        }

        return;
      }

      setResult(data);
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  async function handleApply() {
    if (!file || applying || !result) {
      return;
    }

    setApplyError(null);
    setApplyDetails([]);
    setApplying(true);

    try {
      const body = new FormData();
      body.append("file", file);

      const response = await fetch("/api/admin/import/apply", {
        method: "POST",
        body,
        credentials: "same-origin",
      });

      let data: ApplyResponse;

      try {
        data = (await response.json()) as ApplyResponse;
      } catch {
        data = {};
      }

      if (!response.ok) {
        if (response.status === 429) {
          const seconds = data.retryAfterSeconds ?? 600;
          setApplyError(
            `Too many import attempts. Please try again in ${formatWait(seconds)}.`
          );
        } else if (response.status === 401) {
          setApplyError("Your session has expired. Please sign in again.");
          setConfirming(false);
        } else {
          setApplyError(
            data.error ??
              "Unable to import the file. Nothing was imported. Please try again."
          );
        }

        const details: string[] = [];

        if (data.unknownStudentIds && data.unknownStudentIds.length > 0) {
          const remaining =
            (data.unknownStudentCount ?? data.unknownStudentIds.length) -
            data.unknownStudentIds.length;
          details.push(
            `Unknown or unavailable student IDs: ${data.unknownStudentIds.join(", ")}${
              remaining > 0 ? ` and ${remaining} more` : ""
            }`
          );
        }

        if (data.conflicts && data.conflicts.length > 0) {
          for (const conflict of data.conflicts) {
            details.push(
              `Course ${conflict.code} appears with titles ${conflict.titles
                .map((title) => `"${title}"`)
                .join(", ")} and credits ${conflict.credits.join(", ")}.`
            );
          }
        }

        if (data.headerErrors && data.headerErrors.length > 0) {
          details.push(...data.headerErrors);
        }

        setApplyDetails(details);
        setConfirming(false);
        return;
      }

      if (!data.summary || !data.batchId) {
        setApplyError(
          "The import finished but no summary was returned. Check the admin dashboard before retrying."
        );
        setConfirming(false);
        return;
      }

      setApplied({ batchId: data.batchId, summary: data.summary });
      setConfirming(false);
    } catch {
      setApplyError(
        "Network error. Nothing was confirmed as imported; check the admin dashboard before retrying."
      );
      setConfirming(false);
    } finally {
      setApplying(false);
    }
  }

  function resetForm() {
    setFile(null);
    setError(null);
    setResult(null);
    setFormKey((value) => value + 1);
    clearApplyState();
  }

  const canApply =
    result !== null &&
    result.ok &&
    result.rejectedCount === 0 &&
    result.acceptedCount > 0;

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-line bg-surface p-5 shadow-sm sm:p-6">
        <form key={formKey} onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor={fileId}
              className="block text-sm font-medium text-navy"
            >
              Grade CSV file
            </label>
            <input
              id={fileId}
              name="file"
              type="file"
              accept=".csv,text/csv"
              disabled={busy}
              aria-describedby={hintId}
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setError(null);
                setResult(null);
                clearApplyState();
              }}
              className="mt-1.5 block w-full cursor-pointer rounded-lg border border-line bg-white px-3 py-2.5 text-sm text-foreground file:mr-3 file:rounded-md file:border-0 file:bg-navy file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-60"
            />
            <p id={hintId} className="mt-1.5 text-xs leading-5 text-muted">
              CSV up to 512 KB. Required columns: studentId, courseCode,
              courseTitle, credits, academicYear, studyYear, semester,
              numericGrade, letterGrade, gradePoint.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-navy-soft disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending ? "Validating…" : "Validate file"}
            </button>
            <p className="text-xs text-muted">
              Validation is read-only. Grades are saved as drafts only after you
              confirm the import, and remain hidden from students until
              published.
            </p>
          </div>
        </form>
      </section>

      {error ? (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger"
        >
          {error}
        </div>
      ) : null}

      {applied ? (
        <section
          role="status"
          aria-live="polite"
          className="space-y-4 rounded-xl border border-success/30 bg-green-50 p-5 sm:p-6"
        >
          <div>
            <h2 className="text-lg font-semibold text-success">
              Import complete
            </h2>
            <p className="mt-1 text-sm leading-6 text-foreground">
              Grades were saved as drafts in a single transaction. Students
              were matched to existing records; no student accounts were
              created. Publish the drafts from grade management when they are
              verified.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <StatCard
              label="Rows"
              value={applied.summary.gradesUpserted}
              tone="success"
            />
            <StatCard
              label="Students"
              value={applied.summary.students}
              tone="neutral"
            />
            <StatCard
              label="Courses"
              value={applied.summary.courses}
              tone="neutral"
            />
            <StatCard
              label="Terms"
              value={applied.summary.terms}
              tone="neutral"
            />
          </div>

          <p className="text-xs text-muted">
            Import batch: <span className="font-mono">{applied.batchId}</span>
          </p>
        </section>
      ) : null}

      {result ? (
        <section
          className="space-y-5 rounded-xl border border-line bg-surface p-5 shadow-sm sm:p-6"
          aria-live="polite"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
            <h2 className="text-lg font-semibold text-navy">
              Validation result
            </h2>
            {result.fileName ? (
              <p className="text-xs text-muted">
                {result.fileName}
                {typeof result.byteSize === "number"
                  ? ` · ${formatBytes(result.byteSize)}`
                  : ""}
              </p>
            ) : null}
          </div>

          {!result.ok ? (
            <div className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger">
              <p className="font-semibold">
                The file could not be read. Fix these problems and upload again:
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {result.headerErrors.map((headerError) => (
                  <li key={headerError}>{headerError}</li>
                ))}
              </ul>
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <StatCard
                  label="Data rows"
                  value={result.totalDataRows}
                  tone="neutral"
                />
                <StatCard
                  label="Accepted"
                  value={result.acceptedCount}
                  tone="success"
                />
                <StatCard
                  label="Rejected"
                  value={result.rejectedCount}
                  tone="danger"
                />
              </div>

              <p className="text-xs leading-5 text-muted">
                {result.acceptedCount + result.rejectedCount} rows were checked.
                Nothing has been written to the database.
              </p>

              {result.accepted.length > 0 ? (
                <div>
                  <h3 className="text-sm font-semibold text-navy">
                    Accepted rows{" "}
                    {result.acceptedTruncated ? "(first 100 shown)" : ""}
                  </h3>
                  <div className="mt-2 overflow-x-auto">
                    <table className="min-w-full text-left text-sm">
                      <caption className="sr-only">
                        Accepted import rows
                      </caption>
                      <thead>
                        <tr className="border-b border-line text-xs uppercase tracking-wide text-muted">
                          <th scope="col" className="py-2 pr-4 font-medium">
                            Row
                          </th>
                          <th scope="col" className="py-2 pr-4 font-medium">
                            Student
                          </th>
                          <th scope="col" className="py-2 pr-4 font-medium">
                            Course
                          </th>
                          <th scope="col" className="py-2 pr-4 font-medium">
                            Term
                          </th>
                          <th scope="col" className="py-2 pr-4 text-right font-medium">
                            Grade
                          </th>
                          <th scope="col" className="py-2 text-right font-medium">
                            Points
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {result.accepted.map((row) => (
                          <tr key={`accepted-${row.rowNumber}`}>
                            <td className="py-2 pr-4 tabular-nums text-muted">
                              {row.rowNumber}
                            </td>
                            <td className="whitespace-nowrap py-2 pr-4 font-medium text-foreground">
                              {row.data.studentId}
                            </td>
                            <td className="py-2 pr-4 text-foreground">
                              <span className="font-medium text-navy">
                                {row.data.courseCode}
                              </span>{" "}
                              {row.data.courseTitle}
                            </td>
                            <td className="whitespace-nowrap py-2 pr-4 text-foreground">
                              {row.data.academicYear} · Year {row.data.studyYear}{" "}
                              · {row.data.semester}
                            </td>
                            <td className="py-2 pr-4 text-right tabular-nums text-foreground">
                              {row.data.numericGrade.toFixed(2)}{" "}
                              {row.data.letterGrade}
                            </td>
                            <td className="py-2 text-right tabular-nums text-foreground">
                              {row.data.gradePoint.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              {result.rejected.length > 0 ? (
                <div>
                  <h3 className="text-sm font-semibold text-navy">
                    Rejected rows{" "}
                    {result.rejectedTruncated ? "(first 100 shown)" : ""}
                  </h3>
                  <div className="mt-2 space-y-2">
                    {result.rejected.map((row) => (
                      <div
                        key={`rejected-${row.rowNumber}`}
                        className="rounded-lg border border-danger/20 bg-red-50/60 px-4 py-3 text-sm"
                      >
                        <p className="font-medium text-foreground">
                          Row {row.rowNumber}
                          {row.data.studentId
                            ? ` · ${row.data.studentId}`
                            : ""}
                          {row.data.courseCode
                            ? ` · ${row.data.courseCode}`
                            : ""}
                        </p>
                        <ul className="mt-1 list-disc space-y-1 pl-5 text-danger">
                          {row.issues.map((issue, index) => (
                            <li key={`${row.rowNumber}-${issue.field ?? "row"}-${index}`}>
                              {issue.message}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {!applied && result.rejectedCount > 0 ? (
                <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-foreground">
                  Fix every rejected row and validate the file again. Imports
                  are all-or-nothing, so nothing can be applied while any row is
                  rejected.
                </p>
              ) : null}

              {!applied && canApply ? (
                <div className="space-y-4 border-t border-line pt-4">
                  {applyError ? (
                    <div
                      role="alert"
                      aria-live="polite"
                      className="rounded-lg border border-danger/30 bg-red-50 px-4 py-3 text-sm text-danger"
                    >
                      <p className="font-semibold">{applyError}</p>
                      {applyDetails.length > 0 ? (
                        <ul className="mt-2 list-disc space-y-1 pl-5">
                          {applyDetails.map((detail) => (
                            <li key={detail}>{detail}</li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  ) : null}

                  {confirming ? (
                    <div className="space-y-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-4">
                      <div>
                        <h3 className="text-sm font-semibold text-navy">
                          Confirm import
                        </h3>
                        <p className="mt-1 text-sm leading-6 text-foreground">
                          This writes draft grades to the database and records
                          an audit entry. Students will not see them until they
                          are published. Review the totals before continuing.
                        </p>
                      </div>

                      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                        <div>
                          <dt className="text-xs uppercase tracking-wide text-muted">
                            Rows
                          </dt>
                          <dd className="font-semibold tabular-nums text-navy">
                            {result.acceptedCount}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs uppercase tracking-wide text-muted">
                            Students
                          </dt>
                          <dd className="font-semibold tabular-nums text-navy">
                            {result.acceptedStudentCount}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs uppercase tracking-wide text-muted">
                            Courses
                          </dt>
                          <dd className="font-semibold tabular-nums text-navy">
                            {result.acceptedCourseCount}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs uppercase tracking-wide text-muted">
                            Terms
                          </dt>
                          <dd className="font-semibold tabular-nums text-navy">
                            {result.acceptedTermCount}
                          </dd>
                        </div>
                      </dl>

                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={handleApply}
                          disabled={applying}
                          className="inline-flex items-center justify-center rounded-lg bg-success px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {applying
                            ? "Importing…"
                            : `Apply import (${result.acceptedCount} rows)`}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirming(false);
                            setApplyError(null);
                            setApplyDetails([]);
                          }}
                          disabled={applying}
                          className="rounded-md border border-line px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-background disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setApplyError(null);
                          setApplyDetails([]);
                          setConfirming(true);
                        }}
                        className="rounded-md border border-navy px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white"
                      >
                        Apply import
                      </button>
                      <p className="text-xs text-muted">
                        Next step asks for confirmation. Nothing has been saved
                        yet.
                      </p>
                    </div>
                  )}
                </div>
              ) : null}
            </>
          )}

          <div className="border-t border-line pt-4">
            <button
              type="button"
              onClick={resetForm}
              disabled={applying}
              className="rounded-md border border-navy px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              Validate another file
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
