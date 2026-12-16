import { connection, NextResponse } from "next/server";

import { UnauthenticatedError } from "@/server/dal/errors";
import { readCurrentStudentReportPdf } from "@/server/dal/student-report";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
};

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

    if (outcome.status === "unauthenticated") {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    if (outcome.status === "password_change_required") {
      return NextResponse.json(
        { error: "Change your temporary password before viewing grades." },
        { status: 403, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    if (outcome.status === "unavailable") {
      return NextResponse.json(
        { error: "Grades not yet available." },
        { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const url = new URL(request.url);
    const isDownload = url.searchParams.get("download") === "1";
    const disposition = isDownload ? "attachment" : "inline";

    return new NextResponse(Buffer.from(outcome.pdfBytes), {
      status: 200,
      headers: {
        ...PRIVATE_NO_STORE_HEADERS,
        "Content-Type": "application/pdf",
        "Content-Disposition": `${disposition}; filename="${outcome.downloadFilename}"`,
        "Content-Length": String(outcome.pdfBytes.byteLength),
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "SAMEORIGIN",
      },
    });
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    console.error(
      "Student report fetch failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return NextResponse.json(
      { error: "Unable to load grade report right now." },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}
