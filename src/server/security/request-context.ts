import "server-only";

import {
  getClientIp,
  verifySameOrigin,
  type SameOriginResult,
} from "@/lib/security/request";

/**
 * Centralizes environment-dependent request interpretation so every auth
 * Route Handler applies the same proxy trust policy.
 *
 * TRUST_PROXY must only be enabled when the app is behind a trusted reverse
 * proxy that overwrites X-Forwarded-* headers.
 */
export function trustProxyHeaders(): boolean {
  return process.env.TRUST_PROXY === "true";
}

export function checkSameOrigin(request: Request): SameOriginResult {
  const url = new URL(request.url);

  return verifySameOrigin(request.headers, {
    trustForwardedHeaders: trustProxyHeaders(),
    fallbackProtocol: url.protocol === "http:" ? "http" : "https",
  });
}

export function requestClientIp(request: Request): string {
  return getClientIp(request.headers, {
    trustProxy: trustProxyHeaders(),
  }).ip;
}
