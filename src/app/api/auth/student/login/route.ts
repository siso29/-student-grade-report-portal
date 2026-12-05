import { NextResponse } from "next/server";

import { attemptStudentLogin } from "@/lib/auth/login-attempt";
import { createStudentSession } from "@/lib/auth/session";
import { validateStudentLoginInput } from "@/lib/auth/validation";
import { authenticateStudentCredentials } from "@/server/services/authenticate";
import {
  loginIdentifierLimiter,
  loginIpLimiter,
} from "@/server/security/login-limiters";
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
 * POST /api/auth/student/login
 *
 * Authenticates a student with a student ID and password, then creates a
 * server-side session cookie. All failures are intentionally generic so the
 * endpoint cannot be used to enumerate student IDs.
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

  const validation = validateStudentLoginInput(payload);

  if (!validation.success) {
    return NextResponse.json(
      { error: validation.error, fieldErrors: validation.fieldErrors },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const attempt = await attemptStudentLogin(
      {
        studentId: validation.data.studentId,
        password: validation.data.password,
        ipAddress: requestClientIp(request),
      },
      {
        authenticate: authenticateStudentCredentials,
        identifierLimiter: loginIdentifierLimiter,
        ipLimiter: loginIpLimiter,
      }
    );

    if (attempt.status === "rate_limited") {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(attempt.retryAfterMs / 1000)
      );

      return NextResponse.json(
        {
          error: "Too many login attempts. Please try again later.",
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

    if (attempt.status === "invalid") {
      return errorResponse("Invalid student ID or password.", 401);
    }

    await createStudentSession(attempt.student.id);

    return NextResponse.json(
      {
        ok: true,
        mustChangePassword: attempt.student.mustChangePassword,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error(
      "Student login failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return errorResponse(
      "Unable to sign in right now. Please try again.",
      500
    );
  }
}
