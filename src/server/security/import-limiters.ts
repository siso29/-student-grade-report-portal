import "server-only";

import { createRateLimiter } from "@/lib/security/rate-limit";

/**
 * Import preview throttling. Staff must already be authenticated, so this
 * bounds resource use per staff account rather than serving as an auth check.
 */
export const IMPORT_PREVIEW_POLICY = {
  limit: 20,
  windowMs: 5 * 60 * 1000,
};

export const importPreviewLimiter = createRateLimiter(IMPORT_PREVIEW_POLICY);
