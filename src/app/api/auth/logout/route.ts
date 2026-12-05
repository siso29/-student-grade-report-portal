import { NextResponse } from "next/server";

import {
  revokeStaffSession,
  revokeStudentSession,
} from "@/lib/auth/session";
import { checkSameOrigin } from "@/server/security/request-context";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

/**
 * POST /api/auth/logout
 *
 * Revokes whichever session cookie is present. Idempotent: logging out without
 * a session still returns 204. Requires a same-origin request.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const originCheck = checkSameOrigin(request);

  if (!originCheck.ok) {
    return NextResponse.json(
      { error: "Request rejected." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  try {
    await revokeStudentSession();
    await revokeStaffSession();

    return new NextResponse(null, {
      status: 204,
      headers: NO_STORE_HEADERS,
    });
  } catch (error) {
    console.error(
      "Logout failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return NextResponse.json(
      { error: "Unable to log out right now. Please try again." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
