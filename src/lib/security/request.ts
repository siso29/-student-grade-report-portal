/**
 * Framework-free HTTP request security helpers.
 *
 * These are used by state-changing Route Handlers (login, logout, admin
 * mutations) to reject cross-site requests and to derive a rate-limit key.
 *
 * Security notes:
 * - `Origin` is required for state-changing requests. Missing/malformed
 *   origins are rejected, not treated as same-origin.
 * - Forwarded headers are only trusted when `trustForwardedHeaders` is true,
 *   which should be enabled only behind a trusted reverse proxy.
 * - Client IPs are only read from `X-Forwarded-For` / `X-Real-IP` when
 *   `trustProxy` is true; otherwise the caller gets a shared "unknown" key.
 */

import { isIP } from "node:net";

export interface HeaderReader {
  get(name: string): string | null;
}

export type SameOriginFailureReason =
  | "missing_origin"
  | "malformed_origin"
  | "missing_host"
  | "malformed_host"
  | "origin_mismatch";

export type SameOriginResult =
  | { readonly ok: true; readonly origin: string }
  | { readonly ok: false; readonly reason: SameOriginFailureReason };

export interface SameOriginOptions {
  /** Trust X-Forwarded-Host / X-Forwarded-Proto. Enable only behind a trusted proxy. */
  readonly trustForwardedHeaders?: boolean;
  /** Protocol assumed when no trusted forwarded proto is present. Defaults to https. */
  readonly fallbackProtocol?: "http" | "https";
}

const HOST_PATTERN = /^[A-Za-z0-9.:\-\[\]]+$/;

function firstHeaderValue(value: string | null): string | null {
  if (!value) {
    return null;
  }

  const first = value.split(",")[0]?.trim();

  return first && first.length > 0 ? first : null;
}

function isValidHost(host: string): boolean {
  return (
    host.length > 0 &&
    host.length <= 255 &&
    HOST_PATTERN.test(host) &&
    !host.includes(" ") &&
    !host.includes("/") &&
    !host.includes("?") &&
    !host.includes("#") &&
    !host.includes("@")
  );
}

/**
 * Verifies that a state-changing request originates from this application's
 * own origin.
 */
export function verifySameOrigin(
  headers: HeaderReader,
  options: SameOriginOptions = {}
): SameOriginResult {
  const rawOrigin = headers.get("origin");

  if (!rawOrigin || rawOrigin.trim().length === 0) {
    return { ok: false, reason: "missing_origin" };
  }

  let originUrl: URL;

  try {
    originUrl = new URL(rawOrigin);
  } catch {
    return { ok: false, reason: "malformed_origin" };
  }

  const hasUnexpectedParts =
    originUrl.username.length > 0 ||
    originUrl.password.length > 0 ||
    originUrl.pathname !== "/" ||
    originUrl.search.length > 0 ||
    originUrl.hash.length > 0;

  if (
    (originUrl.protocol !== "http:" && originUrl.protocol !== "https:") ||
    hasUnexpectedParts
  ) {
    return { ok: false, reason: "malformed_origin" };
  }

  const host = options.trustForwardedHeaders
    ? (firstHeaderValue(headers.get("x-forwarded-host")) ??
      firstHeaderValue(headers.get("host")))
    : firstHeaderValue(headers.get("host"));

  if (!host) {
    return { ok: false, reason: "missing_host" };
  }

  if (!isValidHost(host)) {
    return { ok: false, reason: "malformed_host" };
  }

  const forwardedProtocol = options.trustForwardedHeaders
    ? firstHeaderValue(headers.get("x-forwarded-proto"))
    : null;
  const protocol = forwardedProtocol ?? options.fallbackProtocol ?? "https";

  if (protocol !== "http" && protocol !== "https") {
    return { ok: false, reason: "malformed_host" };
  }

  let expectedUrl: URL;

  try {
    expectedUrl = new URL(`${protocol}://${host}`);
  } catch {
    return { ok: false, reason: "malformed_host" };
  }

  if (
    expectedUrl.host.length === 0 ||
    expectedUrl.username.length > 0 ||
    expectedUrl.password.length > 0
  ) {
    return { ok: false, reason: "malformed_host" };
  }

  if (expectedUrl.origin !== originUrl.origin) {
    return { ok: false, reason: "origin_mismatch" };
  }

  return { ok: true, origin: originUrl.origin };
}

export type ClientIpSource = "forwarded" | "real" | "unknown";

export interface ClientIpResult {
  readonly ip: string;
  readonly source: ClientIpSource;
}

export interface ClientIpOptions {
  /** Trust X-Forwarded-For / X-Real-IP. Enable only behind a trusted proxy. */
  readonly trustProxy?: boolean;
}

/**
 * Returns the best available client IP, or "unknown" when unavailable or when
 * proxy headers are not trusted. The value is suitable for rate-limit keys,
 * not for authorization.
 */
export function getClientIp(
  headers: HeaderReader,
  options: ClientIpOptions = {}
): ClientIpResult {
  if (!options.trustProxy) {
    return { ip: "unknown", source: "unknown" };
  }

  const forwarded = firstHeaderValue(headers.get("x-forwarded-for"));

  if (forwarded && isIP(forwarded) !== 0) {
    return { ip: forwarded, source: "forwarded" };
  }

  const real = firstHeaderValue(headers.get("x-real-ip"));

  if (real && isIP(real) !== 0) {
    return { ip: real, source: "real" };
  }

  return { ip: "unknown", source: "unknown" };
}
