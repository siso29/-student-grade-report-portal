import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { validateStudentProfileInput } from "@/lib/profile/validation";
import { assertStudent } from "@/server/dal/auth";
import { UnauthenticatedError } from "@/server/dal/errors";
import {
  checkSameOrigin,
  requestClientIp,
} from "@/server/security/request-context";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const MAX_BODY_BYTES = 4 * 1024;

function errorResponse(
  message: string,
  status: number,
  extra: Record<string, unknown> = {}
): NextResponse {
  return NextResponse.json(
    { error: message, ...extra },
    { status, headers: NO_STORE_HEADERS }
  );
}

/**
 * POST /api/student/profile
 *
 * Updates only permitted profile fields for the signed-in student. The
 * student identity comes exclusively from the server session; the request
 * body cannot select another account or change protected academic fields.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const originCheck = checkSameOrigin(request);

  if (!originCheck.ok) {
    return errorResponse("Request rejected.", 403);
  }

  const contentType = request.headers.get("content-type") ?? "";

  if (!contentType.toLowerCase().includes("application/json")) {
    return errorResponse("Content-Type must be application/json.", 415);
  }

  const contentLengthHeader = request.headers.get("content-length");

  if (contentLengthHeader !== null) {
    const contentLength = Number(contentLengthHeader);

    if (!Number.isFinite(contentLength) || contentLength < 0) {
      return errorResponse("Invalid request.", 400);
    }

    if (contentLength > MAX_BODY_BYTES) {
      return errorResponse("Request body too large.", 413);
    }
  }

  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return errorResponse("Invalid JSON body.", 400);
  }

  const validation = validateStudentProfileInput(payload);

  if (!validation.success) {
    return NextResponse.json(
      { error: validation.error, fieldErrors: validation.fieldErrors },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const student = await assertStudent();

    if (validation.data.fullName === student.fullName) {
      return NextResponse.json(
        { ok: true, fullName: student.fullName },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    await prisma.$transaction([
      prisma.student.update({
        where: { id: student.id },
        data: { fullName: validation.data.fullName },
      }),
      prisma.auditLog.create({
        data: {
          studentId: student.id,
          action: "STUDENT_PROFILE_UPDATED",
          entityType: "Student",
          entityId: student.id,
          ipAddress: requestClientIp(request),
          metadata: {
            field: "fullName",
            previous: student.fullName,
            updated: validation.data.fullName,
          },
        },
      }),
    ]);

    return NextResponse.json(
      { ok: true, fullName: validation.data.fullName },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      return errorResponse("Authentication required.", 401);
    }

    console.error(
      "Student profile update failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return errorResponse(
      "Unable to update your profile right now. Please try again.",
      500
    );
  }
}
