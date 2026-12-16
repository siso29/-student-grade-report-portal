"use client";

import { useRef } from "react";

export interface ReportViewerProps {
  readonly studentName: string;
  readonly studentId: string;
  readonly hasReport: boolean;
  readonly academicYear: string | null;
  readonly studyYear: number | null;
  readonly semester: "I" | "II" | null;
}

function formatTermLabel(
  academicYear: string | null,
  studyYear: number | null,
  semester: "I" | "II" | null
): string | null {
  const parts: string[] = [];
  if (academicYear) {
    parts.push(`Academic Year ${academicYear}`);
  }
  if (studyYear !== null) {
    parts.push(`Year ${studyYear}`);
  }
  if (semester) {
    parts.push(`Semester ${semester}`);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function ReportViewer({
  studentName,
  studentId,
  hasReport,
  academicYear,
  studyYear,
  semester,
}: ReportViewerProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const termLabel = formatTermLabel(academicYear, studyYear, semester);

  function handlePrint() {
    const frameWindow = iframeRef.current?.contentWindow;
    if (frameWindow) {
      try {
        frameWindow.focus();
        frameWindow.print();
        return;
      } catch {
        // Fall back to printing the outer view if the browser blocks iframe printing.
      }
    }
    window.print();
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
            Personal Grade Report
          </p>
          <h2 className="mt-1 text-xl font-semibold text-navy">
            {studentName}
          </h2>
          <p className="mt-1 text-sm text-muted">
            Student ID:{" "}
            <span className="font-mono font-medium text-foreground">
              {studentId}
            </span>
            {termLabel ? (
              <>
                {" "}
                · <span className="text-foreground">{termLabel}</span>
              </>
            ) : null}
          </p>
        </div>

        {hasReport ? (
          <div className="flex flex-wrap items-center gap-2.5 print:hidden">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-navy bg-white px-4 py-2 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white"
            >
              Print
            </button>
            <a
              href="/api/student/report?download=1"
              className="inline-flex min-h-10 items-center justify-center rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-navy shadow-sm transition-colors hover:bg-amber-400"
            >
              Download PDF
            </a>
          </div>
        ) : null}
      </div>

      {hasReport ? (
        <div className="mt-5 space-y-3">
          <div className="overflow-hidden rounded-xl border border-line bg-background">
            <iframe
              ref={iframeRef}
              src="/api/student/report#view=FitH"
              title={`Grade report for ${studentName} (${studentId})`}
              className="h-[72vh] min-h-[520px] w-full bg-white"
            />
          </div>
          <p className="text-xs text-muted print:hidden">
            If the inline preview does not display in your browser, use{" "}
            <a
              href="/api/student/report"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-navy underline underline-offset-2"
            >
              Open PDF in new tab
            </a>{" "}
            or Download PDF above.
          </p>
        </div>
      ) : (
        <div className="mt-5 rounded-xl border border-dashed border-line bg-background px-6 py-10 text-center">
          <h3 className="text-base font-semibold text-navy">
            Grades not yet available.
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
            Your department-submitted grade report has not been matched to your
            account yet. Check back later or contact your class representative
            if you believe this is an error.
          </p>
        </div>
      )}
    </section>
  );
}
