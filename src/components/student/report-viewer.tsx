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
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <div>
          <h2 className="text-xl font-semibold text-navy">{studentName}</h2>
          <p className="mt-1 text-sm text-muted">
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
              className="hidden min-h-10 items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 md:inline-flex"
            >
              Print
            </button>
            <a
              href="/api/student/report"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-blue-600 bg-white px-4 py-2 text-sm font-semibold text-blue-700 shadow-sm transition-colors hover:bg-blue-50"
            >
              Open PDF
            </a>
            <a
              href="/api/student/report?download=1"
              download
              className="inline-flex min-h-10 items-center justify-center rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-800"
            >
              Download PDF
            </a>
          </div>
        ) : null}
      </div>

      {hasReport ? (
        <>
          <div className="mt-5 rounded-xl border border-line bg-background p-5 text-center md:hidden">
            <h3 className="text-base font-semibold text-navy">
              Mobile PDF preview
            </h3>
            <p className="mt-1.5 text-sm leading-6 text-muted">
              Phone browsers often cannot display PDF files inside this page.
              Open your report directly or download a copy to view on your
              device.
            </p>
            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <a
                href="/api/student/report"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700"
              >
                Open PDF
              </a>
              <a
                href="/api/student/report?download=1"
                download
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-800"
              >
                Download PDF
              </a>
            </div>
          </div>

          <div className="mt-5 hidden overflow-hidden rounded-xl border border-line bg-background md:block">
            <iframe
              ref={iframeRef}
              src="/api/student/report#view=FitH"
              title={`Grade report for ${studentName} (${studentId})`}
              className="h-[74vh] min-h-[520px] w-full bg-white"
            />
          </div>
        </>
      ) : (
        <div className="mt-5 rounded-xl border border-dashed border-line bg-background px-6 py-10 text-center">
          <h3 className="text-base font-semibold text-navy">
            Grades not yet available.
          </h3>
        </div>
      )}
    </section>
  );
}
