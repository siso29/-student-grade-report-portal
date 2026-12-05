import { NextResponse } from "next/server";

import { validateChangePasswordInput } from "@/lib/auth/validation";
import {
  createStudentSession,
  revokeAllStudentSessions,
} from "@/lib/auth/session";
import { assertStudent } from "@/server/dal/auth";
import { UnauthenticatedError } from "@/server/dal/errors";
import { changeStudentPassword } from "@/server/services/change-password";
import { passwordChangeLimiter } from "@/server/security/login-limiters";
import { checkSameOrigin } from "@/server/security/request-context";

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
 * POST /api/auth/student/password
 *
 * Changes the signed-in student's password. The student identity comes only
 * from the server session. Requires the current password, applies same-origin
 * and body-size protections, throttles repeated attempts, and revokes every
 * existing session before issuing a fresh one.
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

  const validation = validateChangePasswordInput(payload);

  if (!validation.success) {
    return NextResponse.json(
      { error: validation.error, fieldErrors: validation.fieldErrors },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const student = await assertStudent();
    const limiterKey = `student:${student.id}`;
    const throttle = passwordChangeLimiter.check(limiterKey);

    if (!throttle.allowed) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(throttle.retryAfterMs / 1000)
      );

      return NextResponse.json(
        {
          error: "Too many password change attempts. Please try again later.",
          retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            ...NO_STORE_HEADERS,
            "Retry-After": String(retryAfterSeconds),
          },
        }
      );
    }

    const outcome = await changeStudentPassword(
      student.id,
      validation.data.currentPassword,
      validation.data.newPassword
    );

    if (outcome.status === "invalid_current_password") {
      return NextResponse.json(
        {
          error: "Current password is incorrect.",
          fieldErrors: {
            currentPassword: "Current password is incorrect.",
          },
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (outcome.status === "account_unavailable") {
      return errorResponse("Authentication required.", 401);
    }

    passwordChangeLimiter.reset(limiterKey);

    // Session rotation: invalidate every other session, then issue a fresh
    // cookie so this browser stays signed in.
    await revokeAllStudentSessions(student.id);
    await createStudentSession(student.id);

    return NextResponse.json(
      { ok: true },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      return errorResponse("Authentication required.", 401);
    }

    console.error(
      "Student password change failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return errorResponse(
      "Unable to change password right now. Please try again.",
      500
    );
  }
}
