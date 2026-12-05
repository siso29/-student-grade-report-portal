import { NextResponse } from "next/server";

import { parseGradeImportCsv } from "@/lib/import/grades";
import { toImportPreview } from "@/lib/import/preview";
import { assertStaff } from "@/server/dal/auth";
import {
  ForbiddenError,
  UnauthenticatedError,
} from "@/server/dal/errors";
import { applyGradeImport } from "@/server/services/apply-grade-import";
import { importApplyLimiter } from "@/server/security/import-limiters";
import {
  checkSameOrigin,
  requestClientIp,
} from "@/server/security/request-context";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const MAX_IMPORT_BYTES = 512 * 1024;
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;
const MAX_RESPONSE_ISSUES = 50;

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
 * POST /api/admin/import/apply
 *
 * Staff-only application of a grade CSV. The uploaded file is re-validated
 * server-side; the caller cannot submit previously previewed rows directly.
 * A file with any rejected row is refused so imports are all-or-nothing.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const originCheck = checkSameOrigin(request);

  if (!originCheck.ok) {
    return errorResponse("Request rejected.", 403);
  }

  const contentType = request.headers.get("content-type") ?? "";

  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    return errorResponse("Content-Type must be multipart/form-data.", 415);
  }

  const contentLengthHeader = request.headers.get("content-length");

  if (contentLengthHeader !== null) {
    const contentLength = Number(contentLengthHeader);

    if (!Number.isFinite(contentLength) || contentLength < 0) {
      return errorResponse("Invalid request.", 400);
    }

    if (contentLength > MAX_IMPORT_BYTES + MULTIPART_OVERHEAD_BYTES) {
      return errorResponse("Uploaded file is too large.", 413);
    }
  }

  try {
    const staff = await assertStaff();

    let formData: FormData;

    try {
      formData = await request.formData();
    } catch {
      return errorResponse("Invalid upload.", 400);
    }

    const file = formData.get("file");

    if (!(file instanceof File)) {
      return errorResponse("A CSV file is required.", 400);
    }

    if (!file.name.toLowerCase().endsWith(".csv")) {
      return errorResponse("Only .csv files are supported.", 415);
    }

    if (file.name.length > 255) {
      return errorResponse("The file name is too long.", 400);
    }

    if (file.size === 0) {
      return errorResponse("The uploaded file is empty.", 400);
    }

    if (file.size > MAX_IMPORT_BYTES) {
      return errorResponse("Uploaded file is too large.", 413);
    }

    const text = await file.text();
    const parsed = parseGradeImportCsv(text);

    if (!parsed.ok) {
      return NextResponse.json(
        {
          error: "The file could not be read. Fix the header and try again.",
          headerErrors: parsed.headerErrors,
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (parsed.rejected.length > 0) {
      return NextResponse.json(
        {
          error:
            "The file contains rejected rows. Fix them before applying; nothing was imported.",
          preview: toImportPreview(parsed),
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (parsed.accepted.length === 0) {
      return errorResponse("The file has no accepted rows to import.", 400);
    }

    const throttle = importApplyLimiter.check(`staff:${staff.id}`);

    if (!throttle.allowed) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(throttle.retryAfterMs / 1000)
      );

      return NextResponse.json(
        {
          error: "Too many import attempts. Please try again later.",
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

    const result = await applyGradeImport({
      staffId: staff.id,
      source: file.name.slice(0, 200),
      rows: parsed.accepted.map((row) => row.data),
      ipAddress: requestClientIp(request),
    });

    if (result.status === "empty") {
      return errorResponse("The file has no accepted rows to import.", 400);
    }

    if (result.status === "account_unavailable") {
      return errorResponse("Authentication required.", 401);
    }

    if (result.status === "unknown_students") {
      return errorResponse(
        "Some student IDs do not exist or are outside your university. Nothing was imported.",
        400,
        {
          unknownStudentCount: result.studentIds.length,
          unknownStudentIds: result.studentIds.slice(0, MAX_RESPONSE_ISSUES),
        }
      );
    }

    if (result.status === "inconsistent_courses") {
      return errorResponse(
        "Some course codes have different titles or credits in the same file. Nothing was imported.",
        400,
        {
          conflicts: result.conflicts.slice(0, MAX_RESPONSE_ISSUES),
        }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        batchId: result.batchId,
        summary: result.summary,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      return errorResponse("Authentication required.", 401);
    }

    if (error instanceof ForbiddenError) {
      return errorResponse(
        "You do not have permission to perform this action.",
        403
      );
    }

    console.error(
      "Grade import apply failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return errorResponse(
      "Unable to import the file right now. Nothing was imported.",
      500
    );
  }
}
