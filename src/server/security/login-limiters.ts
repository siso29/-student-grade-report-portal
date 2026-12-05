import "server-only";

import { createRateLimiter } from "@/lib/security/rate-limit";

/**
 * Login throttling policies.
 *
 * Identifier buckets are per student ID / staff username; the IP bucket is a
 * broader defense-in-depth limit. Both are process-local; production guidance
 * for a shared store is documented in docs/SECURITY.md during deployment prep.
 */
export const LOGIN_IDENTIFIER_POLICY = {
  limit: 5,
  windowMs: 15 * 60 * 1000,
};

export const LOGIN_IP_POLICY = {
  limit: 20,
  windowMs: 15 * 60 * 1000,
};

export const loginIdentifierLimiter = createRateLimiter(
  LOGIN_IDENTIFIER_POLICY
);

export const loginIpLimiter = createRateLimiter(LOGIN_IP_POLICY);

/**
 * Password change throttling. A valid session is required, so the bucket is
 * keyed per student to slow brute-forcing the current password with a stolen
 * session. The bucket resets on a successful change.
 */
export const PASSWORD_CHANGE_POLICY = {
  limit: 5,
  windowMs: 15 * 60 * 1000,
};

export const passwordChangeLimiter = createRateLimiter(
  PASSWORD_CHANGE_POLICY
);
