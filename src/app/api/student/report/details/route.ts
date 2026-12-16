import { connection, NextResponse } from "next/server";

import {
  buildStudentReportDetailsHttpResult,
  PRIVATE_REPORT_HEADERS,
} from "@/lib/pdf/report-http";
import { UnauthenticatedError } from "@/server/dal/errors";
import { getCurrentStudentGradeReportDetails } from "@/server/dal/student-report";

/**
 * GET /api/student/report/details
 *
 * Returns verified structured academic results parsed strictly from the
 * session-authenticated student's own 1-page department PDF report.
 * Query parameters are ignored for identity; no client-supplied student ID is
 * ever trusted.
 */
export async function GET(): Promise<NextResponse> {
  await connection();

  try {
    const outcome = await getCurrentStudentGradeReportDetails();
    const result = buildStudentReportDetailsHttpResult(outcome);

    return NextResponse.json(result.body, {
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
      "Student report details fetch failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return NextResponse.json(
      { error: "Unable to load grade report right now." },
      { status: 500, headers: PRIVATE_REPORT_HEADERS }
    );
  }
}
