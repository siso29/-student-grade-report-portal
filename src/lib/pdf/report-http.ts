import type { ParsedStudentGradeReport } from "@/lib/pdf/grade-report-parser";
import type {
  StudentParsedReportAccessOutcome,
  StudentReportAccessOutcome,
} from "@/lib/pdf/report-access";

export const PRIVATE_REPORT_HEADERS = {
  "Cache-Control": "no-store, private",
  Vary: "Cookie",
} as const;

export type StudentReportHttpResult =
  | {
      readonly kind: "json";
      readonly status: 401 | 403 | 404;
      readonly headers: Readonly<Record<string, string>>;
      readonly body: { readonly error: string };
    }
  | {
      readonly kind: "pdf";
      readonly status: 200;
      readonly headers: Readonly<Record<string, string>>;
      readonly bodyBytes: Uint8Array;
    };

export type StudentReportDetailsHttpResult =
  | {
      readonly status: 401 | 403 | 404 | 422;
      readonly headers: Readonly<Record<string, string>>;
      readonly body: { readonly error: string };
    }
  | {
      readonly status: 200;
      readonly headers: Readonly<Record<string, string>>;
      readonly body: { readonly report: ParsedStudentGradeReport };
    };

/**
 * Maps an authenticated student report outcome and request query string
 * (`?download=1`) into strict private HTTP response headers and payload.
 */
export function buildStudentReportHttpResult(
  requestUrl: string,
  outcome: StudentReportAccessOutcome
): StudentReportHttpResult {
  if (outcome.status === "unauthenticated") {
    return {
      kind: "json",
      status: 401,
      headers: { ...PRIVATE_REPORT_HEADERS },
      body: { error: "Authentication required." },
    };
  }

  if (outcome.status === "password_change_required") {
    return {
      kind: "json",
      status: 403,
      headers: { ...PRIVATE_REPORT_HEADERS },
      body: { error: "Change your temporary password before viewing grades." },
    };
  }

  if (outcome.status === "unavailable") {
    return {
      kind: "json",
      status: 404,
      headers: { ...PRIVATE_REPORT_HEADERS },
      body: { error: "Grades not yet available." },
    };
  }

  const url = new URL(requestUrl);
  const isDownload = url.searchParams.get("download") === "1";
  const disposition = isDownload ? "attachment" : "inline";

  return {
    kind: "pdf",
    status: 200,
    headers: {
      ...PRIVATE_REPORT_HEADERS,
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${outcome.downloadFilename}"`,
      "Content-Length": String(outcome.pdfBytes.byteLength),
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "SAMEORIGIN",
    },
    bodyBytes: outcome.pdfBytes,
  };
}

/**
 * Maps a parsed grade report outcome into a strictly private JSON HTTP response
 * for mobile HTML table rendering.
 */
export function buildStudentReportDetailsHttpResult(
  outcome: StudentParsedReportAccessOutcome
): StudentReportDetailsHttpResult {
  if (outcome.status === "unauthenticated") {
    return {
      status: 401,
      headers: { ...PRIVATE_REPORT_HEADERS },
      body: { error: "Authentication required." },
    };
  }

  if (outcome.status === "password_change_required") {
    return {
      status: 403,
      headers: { ...PRIVATE_REPORT_HEADERS },
      body: { error: "Change your temporary password before viewing grades." },
    };
  }

  if (outcome.status === "unavailable") {
    return {
      status: 404,
      headers: { ...PRIVATE_REPORT_HEADERS },
      body: { error: "Grades not yet available." },
    };
  }

  if (outcome.status === "parse_error") {
    return {
      status: 422,
      headers: { ...PRIVATE_REPORT_HEADERS },
      body: {
        error:
          "Unable to display structured grades right now. Please download the original PDF.",
      },
    };
  }

  return {
    status: 200,
    headers: {
      ...PRIVATE_REPORT_HEADERS,
      "X-Content-Type-Options": "nosniff",
    },
    body: { report: outcome.report },
  };
}
