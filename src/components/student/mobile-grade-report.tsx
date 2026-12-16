"use client";

import { useEffect, useState } from "react";

import type {
  ParsedStudentGradeReport,
  ParsedTermSummaryMetricRow,
} from "@/lib/pdf/grade-report-parser";

export interface MobileGradeReportProps {
  readonly initialReport?: ParsedStudentGradeReport | null;
}

type LoadState =
  | { readonly kind: "idle" }
  | { readonly kind: "loading" }
  | { readonly kind: "unavailable" }
  | { readonly kind: "error"; readonly message: string }
  | { readonly kind: "ready"; readonly report: ParsedStudentGradeReport };

function formatMetric(value: number): string {
  return Number.isInteger(value) ? String(value) : String(value);
}

function SummaryRow({
  label,
  row,
}: {
  label: string;
  row: ParsedTermSummaryMetricRow;
}) {
  return (
    <tr>
      <th
        scope="row"
        className="py-2 pr-2 text-left text-xs font-semibold text-navy"
      >
        {label}
      </th>
      <td className="px-1.5 py-2 text-right tabular-nums text-xs text-foreground">
        {formatMetric(row.credit)}
      </td>
      <td className="px-1.5 py-2 text-right tabular-nums text-xs text-foreground">
        {formatMetric(row.gradePoint)}
      </td>
      <td className="px-1.5 py-2 text-right tabular-nums text-xs text-foreground">
        {formatMetric(row.ang)}
      </td>
      <td className="py-2 pl-1.5 text-right text-xs font-semibold text-navy">
        {row.alg}
      </td>
    </tr>
  );
}

function DownloadOriginalPdfButton() {
  return (
    <a
      href="/api/student/report?download=1"
      download
      className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-800"
    >
      Download Original PDF
    </a>
  );
}

export function MobileGradeReport({
  initialReport = null,
}: MobileGradeReportProps) {
  const [state, setState] = useState<LoadState>(() =>
    initialReport ? { kind: "ready", report: initialReport } : { kind: "idle" }
  );

  useEffect(() => {
    if (initialReport) {
      return;
    }

    const mediaQuery = window.matchMedia("(max-width: 767px)");
    let active = true;
    let started = false;

    async function loadMobileReport() {
      if (started || !mediaQuery.matches) {
        return;
      }
      started = true;
      setState({ kind: "loading" });

      try {
        const response = await fetch("/api/student/report/details", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        });

        let payload: { report?: ParsedStudentGradeReport; error?: string } = {};
        try {
          payload = (await response.json()) as {
            report?: ParsedStudentGradeReport;
            error?: string;
          };
        } catch {
          payload = {};
        }

        if (!active) return;

        if (response.status === 404) {
          setState({ kind: "unavailable" });
          return;
        }

        if (!response.ok || !payload.report) {
          setState({
            kind: "error",
            message:
              payload.error ??
              "Unable to display grade table right now. Download the original PDF below.",
          });
          return;
        }

        setState({ kind: "ready", report: payload.report });
      } catch {
        if (!active) return;
        setState({
          kind: "error",
          message:
            "Network error while loading grades. Download the original PDF below.",
        });
      }
    }

    void loadMobileReport();
    mediaQuery.addEventListener("change", loadMobileReport);

    return () => {
      active = false;
      mediaQuery.removeEventListener("change", loadMobileReport);
    };
  }, [initialReport]);

  if (state.kind === "idle" || state.kind === "loading") {
    return (
      <div className="mt-5 space-y-4 md:hidden">
        <div className="rounded-xl border border-line bg-background p-4">
          <p className="text-sm font-medium text-navy">
            Loading your grade report...
          </p>
          <div className="mt-3 space-y-2" aria-hidden="true">
            <div className="h-4 w-3/4 animate-pulse rounded bg-line/60" />
            <div className="h-4 w-full animate-pulse rounded bg-line/60" />
            <div className="h-4 w-5/6 animate-pulse rounded bg-line/60" />
          </div>
        </div>
        <DownloadOriginalPdfButton />
      </div>
    );
  }

  if (state.kind === "unavailable") {
    return (
      <div className="mt-5 rounded-xl border border-dashed border-line bg-background px-5 py-8 text-center md:hidden">
        <h3 className="text-base font-semibold text-navy">
          Grades not yet available.
        </h3>
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="mt-5 space-y-4 md:hidden">
        <div
          role="alert"
          className="rounded-xl border border-line bg-background p-4 text-sm text-navy"
        >
          {state.message}
        </div>
        <DownloadOriginalPdfButton />
      </div>
    );
  }

  const { report } = state;

  return (
    <div className="mt-5 space-y-4 md:hidden">
      <div className="rounded-xl border border-line bg-background p-3.5 text-xs text-foreground">
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
          <div>
            <dt className="font-medium uppercase tracking-wide text-muted">
              Academic Year
            </dt>
            <dd className="mt-0.5 font-semibold text-navy">
              {report.academicYear}
            </dd>
          </div>
          <div>
            <dt className="font-medium uppercase tracking-wide text-muted">
              Study Year &amp; Semester
            </dt>
            <dd className="mt-0.5 font-semibold text-navy">
              Year {report.studyYear} · Sem {report.semester}
            </dd>
          </div>
          {report.major ? (
            <div>
              <dt className="font-medium uppercase tracking-wide text-muted">
                Major
              </dt>
              <dd className="mt-0.5 font-medium text-navy">{report.major}</dd>
            </div>
          ) : null}
          {report.program || report.admissionClassification ? (
            <div>
              <dt className="font-medium uppercase tracking-wide text-muted">
                Program
              </dt>
              <dd className="mt-0.5 font-medium text-navy">
                {[report.admissionClassification, report.program]
                  .filter(Boolean)
                  .join(" · ")}
              </dd>
            </div>
          ) : null}
        </dl>
      </div>

      <div className="w-full overflow-hidden rounded-xl border border-line bg-surface">
        <table className="w-full table-auto border-collapse text-left text-xs">
          <caption className="sr-only">
            Official course grades for {report.studentId}
          </caption>
          <thead>
            <tr className="border-b border-line bg-background/70 text-[11px] uppercase tracking-wide text-muted">
              <th scope="col" className="py-2.5 pl-3 pr-2 font-semibold">
                Course
              </th>
              <th scope="col" className="px-1.5 py-2.5 text-right font-semibold">
                Cr
              </th>
              <th scope="col" className="px-1.5 py-2.5 text-right font-semibold">
                Num
              </th>
              <th scope="col" className="px-1.5 py-2.5 text-center font-semibold">
                Grade
              </th>
              <th scope="col" className="py-2.5 pl-1.5 pr-3 text-right font-semibold">
                GP
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {report.courses.map((course) => (
              <tr key={course.courseCode}>
                <td className="py-2.5 pl-3 pr-2 align-top">
                  <p className="font-medium leading-snug text-navy">
                    {course.courseTitle}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-muted">
                    {course.courseCode}
                  </p>
                </td>
                <td className="px-1.5 py-2.5 text-right align-top tabular-nums text-foreground">
                  {formatMetric(course.credit)}
                </td>
                <td className="px-1.5 py-2.5 text-right align-top tabular-nums text-foreground">
                  {formatMetric(course.numericGrade)}
                </td>
                <td className="px-1.5 py-2.5 text-center align-top font-semibold text-navy">
                  {course.letterGrade}
                </td>
                <td className="py-2.5 pl-1.5 pr-3 text-right align-top tabular-nums font-medium text-navy">
                  {formatMetric(course.gradePoint)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-line bg-background/60 font-semibold text-navy">
              <th scope="row" className="py-2.5 pl-3 pr-2 text-left">
                Total
              </th>
              <td className="px-1.5 py-2.5 text-right tabular-nums">
                {formatMetric(report.total.credit)}
              </td>
              <td className="px-1.5 py-2.5 text-right">—</td>
              <td className="px-1.5 py-2.5 text-center">—</td>
              <td className="py-2.5 pl-1.5 pr-3 text-right tabular-nums">
                {formatMetric(report.total.gradePoint)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="w-full overflow-hidden rounded-xl border border-line bg-surface p-3.5">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
          Official Summary
        </h3>
        <table className="mt-2 w-full table-auto border-collapse text-xs">
          <caption className="sr-only">
            Official academic summary credit, grade point, ANG, and ALG
          </caption>
          <thead>
            <tr className="border-b border-line text-[11px] uppercase tracking-wide text-muted">
              <th scope="col" className="py-1.5 pr-2 text-left font-medium">
                Period
              </th>
              <th scope="col" className="px-1.5 py-1.5 text-right font-medium">
                Credit
              </th>
              <th scope="col" className="px-1.5 py-1.5 text-right font-medium">
                GP
              </th>
              <th scope="col" className="px-1.5 py-1.5 text-right font-medium">
                ANG
              </th>
              <th scope="col" className="py-1.5 pl-1.5 text-right font-medium">
                ALG
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {report.summary.previousTotal ? (
              <SummaryRow
                label="Previous Total"
                row={report.summary.previousTotal}
              />
            ) : null}
            {report.summary.semesterTotal ? (
              <SummaryRow
                label="Semester Total"
                row={report.summary.semesterTotal}
              />
            ) : null}
            {report.summary.cumulative ? (
              <SummaryRow
                label="Cumulative"
                row={report.summary.cumulative}
              />
            ) : null}
          </tbody>
        </table>

        {report.remarks.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
            {report.remarks.map((remark) => (
              <span
                key={remark}
                className="inline-flex rounded-full bg-background px-2.5 py-1 text-xs font-semibold text-navy"
              >
                {remark}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <DownloadOriginalPdfButton />
    </div>
  );
}
