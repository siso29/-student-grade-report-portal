import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { NextConfig } from "next";
import type * as ReportHttpModule from "../../src/lib/pdf/report-http";
import type * as ReportViewerModule from "../../src/components/student/report-viewer";

const require = createRequire(import.meta.url);

const { buildStudentReportHttpResult } = require(
  "../../src/lib/pdf/report-http.ts"
) as typeof ReportHttpModule;

const { ReportViewer } = require(
  "../../src/components/student/report-viewer.tsx"
) as typeof ReportViewerModule;

test("buildStudentReportHttpResult returns private inline PDF headers by default", () => {
  const samplePdf = Uint8Array.from(Buffer.from("%PDF-1.4\n%student-report\n"));

  const result = buildStudentReportHttpResult(
    "https://portal.example/api/student/report",
    {
      status: "available",
      pdfBytes: samplePdf,
      downloadFilename: "RMD15001-grade-report-2025-2026.pdf",
      metadata: {
        hasReport: true,
        academicYear: "2025/2026",
        studyYear: 3,
        semester: null,
      },
    }
  );

  assert.equal(result.kind, "pdf");
  if (result.kind === "pdf") {
    assert.equal(result.status, 200);
    assert.equal(result.headers["Content-Type"], "application/pdf");
    assert.equal(
      result.headers["Content-Disposition"],
      'inline; filename="RMD15001-grade-report-2025-2026.pdf"'
    );
    assert.equal(result.headers["Content-Length"], String(samplePdf.byteLength));
    assert.equal(result.headers["Cache-Control"], "no-store, private");
    assert.equal(result.headers.Vary, "Cookie");
    assert.equal(result.headers["X-Content-Type-Options"], "nosniff");
    assert.equal(result.headers["X-Frame-Options"], "SAMEORIGIN");
    assert.deepEqual(result.bodyBytes, samplePdf);
  }
});

test("buildStudentReportHttpResult switches to attachment on ?download=1 and ignores studentId query tampering", () => {
  const samplePdf = Uint8Array.from(Buffer.from("%PDF-1.4\n%rmd15001\n"));

  const result = buildStudentReportHttpResult(
    "https://portal.example/api/student/report?studentId=RMD15002&download=1",
    {
      status: "available",
      pdfBytes: samplePdf,
      downloadFilename: "RMD15001-grade-report-2025-2026.pdf",
      metadata: {
        hasReport: true,
        academicYear: "2025/2026",
        studyYear: 3,
        semester: null,
      },
    }
  );

  assert.equal(result.kind, "pdf");
  if (result.kind === "pdf") {
    assert.equal(result.status, 200);
    assert.equal(
      result.headers["Content-Disposition"],
      'attachment; filename="RMD15001-grade-report-2025-2026.pdf"'
    );
    assert.equal(result.headers["Cache-Control"], "no-store, private");
  }
});

test("buildStudentReportHttpResult enforces 401, 403, and 404 with no-store private headers", () => {
  const unauth = buildStudentReportHttpResult(
    "https://portal.example/api/student/report",
    { status: "unauthenticated" }
  );
  assert.equal(unauth.kind, "json");
  assert.equal(unauth.status, 401);
  assert.equal(unauth.headers["Cache-Control"], "no-store, private");

  const pwChange = buildStudentReportHttpResult(
    "https://portal.example/api/student/report",
    { status: "password_change_required" }
  );
  assert.equal(pwChange.kind, "json");
  assert.equal(pwChange.status, 403);
  assert.equal(pwChange.headers["Cache-Control"], "no-store, private");

  const missing = buildStudentReportHttpResult(
    "https://portal.example/api/student/report",
    {
      status: "unavailable",
      metadata: {
        hasReport: false,
        academicYear: "2025/2026",
        studyYear: 3,
        semester: null,
      },
    }
  );
  assert.equal(missing.kind, "json");
  assert.equal(missing.status, 404);
  if (missing.kind === "json") {
    assert.equal(missing.body.error, "Grades not yet available.");
  }
  assert.equal(missing.headers["Cache-Control"], "no-store, private");
});

test("ReportViewer renders mobile grade fallback, authenticated Open/Download links, and preserves desktop iframe preview", () => {
  const html = renderToStaticMarkup(
    React.createElement(ReportViewer, {
      studentName: "TEST STUDENT",
      studentId: "RMD15001",
      hasReport: true,
      academicYear: "2025/2026",
      studyYear: 3,
      semester: null,
    })
  );

  // Mobile fallback and hidden-on-mobile desktop iframe
  assert.match(html, /md:hidden/);
  assert.match(html, /Download Original PDF/);
  assert.match(html, /hidden[^"]*md:block/);
  assert.match(html, /<iframe[^>]+src="\/api\/student\/report#view=FitH"/);
  assert.match(html, />Print<\/button>/);

  // Authenticated same-origin Open and Download controls, no external storage URLs
  assert.match(html, /href="\/api\/student\/report"/);
  assert.match(html, /href="\/api\/student\/report\?download=1"/);
  assert.ok(!html.includes("supabase"));
  assert.ok(!html.includes("r2.cloudflarestorage"));

  const missingHtml = renderToStaticMarkup(
    React.createElement(ReportViewer, {
      studentName: "ISAK SHEREFEDIN MOHAMMED",
      studentId: "RMD15003",
      hasReport: false,
      academicYear: null,
      studyYear: null,
      semester: null,
    })
  );

  assert.match(missingHtml, /Grades not yet available\./);
  assert.ok(!missingHtml.includes("<iframe"));
  assert.ok(!missingHtml.includes("/api/student/report"));
});

test("next.config.ts allows same-origin PDF viewer plugin only on /api/student/report", async () => {
  const nextConfigModule = require("../../next.config.ts") as {
    default: NextConfig;
  };
  const headerRules = await nextConfigModule.default.headers?.();
  assert.ok(Array.isArray(headerRules));

  const globalRule = headerRules.find((r) => r.source === "/:path*");
  const reportRule = headerRules.find((r) => r.source === "/api/student/report");
  assert.ok(globalRule);
  assert.ok(reportRule);

  const globalCsp = globalRule.headers.find(
    (h) => h.key === "Content-Security-Policy"
  )?.value;
  const reportCsp = reportRule.headers.find(
    (h) => h.key === "Content-Security-Policy"
  )?.value;

  assert.ok(globalCsp?.includes("object-src 'none'"));
  assert.ok(globalCsp?.includes("frame-ancestors 'none'"));
  assert.ok(reportCsp?.includes("object-src 'self'"));
  assert.ok(reportCsp?.includes("frame-ancestors 'self'"));
});
