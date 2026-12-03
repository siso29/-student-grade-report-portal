import { NextResponse } from "next/server";

import { parseGradeImportCsv } from "@/lib/import/grades";
import { toImportPreview } from "@/lib/import/preview";
import { assertStaff } from "@/server/dal/auth";
import {
  ForbiddenError,
  UnauthenticatedError,
} from "@/server/dal/errors";
import { importPreviewLimiter } from "@/server/security/import-limiters";
import { checkSameOrigin } from "@/server/security/request-context";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const MAX_IMPORT_BYTES = 512 * 1024;
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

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
 * POST /api/admin/import/preview
 *
 * Staff-only validation of an uploaded grade CSV. The file is parsed and
 * validated in memory; **nothing is written to the database**. The response
 * contains counts plus capped accepted/rejected previews.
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
    const throttle = importPreviewLimiter.check(`staff:${staff.id}`);

    if (!throttle.allowed) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(throttle.retryAfterMs / 1000)
      );

      return NextResponse.json(
        {
          error: "Too many import previews. Please try again later.",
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

    if (file.size === 0) {
      return errorResponse("The uploaded file is empty.", 400);
    }

    if (file.size > MAX_IMPORT_BYTES) {
      return errorResponse("Uploaded file is too large.", 413);
    }

    const text = await file.text();
    const result = parseGradeImportCsv(text);

    return NextResponse.json(
      {
        ...toImportPreview(result),
        fileName: file.name,
        byteSize: file.size,
      },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    if (error instanceof UnauthenticatedError) {
      return errorResponse("Authentication required.", 401);
    }

    if (error instanceof ForbiddenError) {
      return errorResponse("You do not have permission to perform this action.", 403);
    }

    console.error(
      "Import preview failed:",
      error instanceof Error ? error.message : "unknown error"
    );

    return errorResponse(
      "Unable to validate the file right now. Please try again.",
      500
    );
  }
}
