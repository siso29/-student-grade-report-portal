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

/**
 * Applying a file is intentionally stricter than previewing it. Each call can
 * create courses and write thousands of grade rows, so failures are bounded
 * per staff account.
 */
export const IMPORT_APPLY_POLICY = {
  limit: 10,
  windowMs: 10 * 60 * 1000,
};

export const importApplyLimiter = createRateLimiter(IMPORT_APPLY_POLICY);
