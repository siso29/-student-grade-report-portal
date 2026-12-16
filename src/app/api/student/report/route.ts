import { connection, NextResponse } from "next/server";

import {
  buildStudentReportHttpResult,
  PRIVATE_REPORT_HEADERS,
} from "@/lib/pdf/report-http";
import { UnauthenticatedError } from "@/server/dal/errors";
import { readCurrentStudentReportPdf } from "@/server/dal/student-report";

/**
 * GET /api/student/report
 *
 * Serves only the session-authenticated student's own extracted 1-page PDF.
 * Any student ID supplied in query params or headers is ignored; identity is
 * derived strictly from the server-side StudentSession cookie.
 */
export async function GET(request: Request): Promise<NextResponse> {
  await connection();

  try {
    const outcome = await readCurrentStudentReportPdf();
    const result = buildStudentReportHttpResult(request.url, outcome);

    if (result.kind === "json") {
      return NextResponse.json(result.body, {
        status: result.status,
        headers: result.headers,
      });
    }

    return new NextResponse(Buffer.from(result.bodyBytes), {
      status: result.status,
      headers: result.headers,
    });
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401, headers: PRIVATE_REPORT_HEADERS }
      );
    }

    console.error(
      "Student report fetch failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return NextResponse.json(
      { error: "Unable to load grade report right now." },
      { status: 500, headers: PRIVATE_REPORT_HEADERS }
    );
  }
}
