import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type * as RequestSecurityModule from "../../src/lib/security/request";

const require = createRequire(import.meta.url);
const { getClientIp, verifySameOrigin } = require(
  "../../src/lib/security/request.ts"
) as typeof RequestSecurityModule;

function headers(values: Record<string, string>): Headers {
  return new Headers(values);
}

test("accepts a matching origin and host", () => {
  const result = verifySameOrigin(
    headers({
      origin: "https://portal.ddu.edu.et",
      host: "portal.ddu.edu.et",
    })
  );

  assert.deepEqual(result, {
    ok: true,
    origin: "https://portal.ddu.edu.et",
  });
});

test("rejects missing, malformed, and non-http origins", () => {
  assert.deepEqual(verifySameOrigin(headers({ host: "example.com" })), {
    ok: false,
    reason: "missing_origin",
  });

  assert.deepEqual(
    verifySameOrigin(
      headers({ origin: "not a url", host: "example.com" })
    ),
    { ok: false, reason: "malformed_origin" }
  );

  assert.deepEqual(
    verifySameOrigin(
      headers({ origin: "https://example.com/path", host: "example.com" })
    ),
    { ok: false, reason: "malformed_origin" }
  );

  assert.deepEqual(
    verifySameOrigin(
      headers({
        origin: "https://user:pass@example.com",
        host: "example.com",
      })
    ),
    { ok: false, reason: "malformed_origin" }
  );

  assert.deepEqual(
    verifySameOrigin(
      headers({ origin: "javascript:alert(1)", host: "example.com" })
    ),
    { ok: false, reason: "malformed_origin" }
  );
});

test("rejects missing and malformed hosts", () => {
  assert.deepEqual(
    verifySameOrigin(headers({ origin: "https://example.com" })),
    { ok: false, reason: "missing_host" }
  );

  assert.deepEqual(
    verifySameOrigin(
      headers({ origin: "https://example.com", host: "bad host" })
    ),
    { ok: false, reason: "malformed_host" }
  );

  assert.deepEqual(
    verifySameOrigin(
      headers({ origin: "https://example.com", host: "example.com/path" })
    ),
    { ok: false, reason: "malformed_host" }
  );
});

test("rejects host, port, and protocol mismatches", () => {
  assert.deepEqual(
    verifySameOrigin(
      headers({ origin: "https://evil.example", host: "portal.example" })
    ),
    { ok: false, reason: "origin_mismatch" }
  );

  assert.deepEqual(
    verifySameOrigin(
      headers({ origin: "https://example.com:8443", host: "example.com" })
    ),
    { ok: false, reason: "origin_mismatch" }
  );

  assert.deepEqual(
    verifySameOrigin(
      headers({ origin: "http://example.com", host: "example.com" })
    ),
    { ok: false, reason: "origin_mismatch" }
  );
});

test("normalizes default ports and host casing", () => {
  assert.deepEqual(
    verifySameOrigin(
      headers({
        origin: "https://Example.COM:443",
        host: "example.com",
      })
    ),
    { ok: true, origin: "https://example.com" }
  );
});

test("honours the configured fallback protocol for local HTTP", () => {
  const result = verifySameOrigin(
    headers({
      origin: "http://localhost:3000",
      host: "localhost:3000",
    }),
    { fallbackProtocol: "http" }
  );

  assert.deepEqual(result, {
    ok: true,
    origin: "http://localhost:3000",
  });
});

test("ignores forwarded headers unless explicitly trusted", () => {
  const input = headers({
    origin: "https://portal.example.edu",
    host: "internal:3000",
    "x-forwarded-host": "portal.example.edu",
    "x-forwarded-proto": "https",
  });

  assert.deepEqual(verifySameOrigin(input), {
    ok: false,
    reason: "origin_mismatch",
  });

  assert.deepEqual(
    verifySameOrigin(input, { trustForwardedHeaders: true }),
    { ok: true, origin: "https://portal.example.edu" }
  );
});

test("uses the first forwarded host and protocol value", () => {
  const result = verifySameOrigin(
    headers({
      origin: "https://portal.example.edu",
      host: "internal:3000",
      "x-forwarded-host": "portal.example.edu, proxy.internal",
      "x-forwarded-proto": "https, http",
    }),
    { trustForwardedHeaders: true }
  );

  assert.deepEqual(result, {
    ok: true,
    origin: "https://portal.example.edu",
  });
});

test("client IP is unknown when proxy headers are not trusted", () => {
  assert.deepEqual(
    getClientIp(
      headers({ "x-forwarded-for": "203.0.113.5", "x-real-ip": "198.51.100.7" })
    ),
    { ip: "unknown", source: "unknown" }
  );
});

test("client IP prefers the first forwarded address", () => {
  assert.deepEqual(
    getClientIp(
      headers({ "x-forwarded-for": " 203.0.113.5 , 10.0.0.1" }),
      { trustProxy: true }
    ),
    { ip: "203.0.113.5", source: "forwarded" }
  );
});

test("client IP accepts IPv6 forwarded addresses", () => {
  assert.deepEqual(
    getClientIp(headers({ "x-forwarded-for": "2001:db8::1" }), {
      trustProxy: true,
    }),
    { ip: "2001:db8::1", source: "forwarded" }
  );
});

test("client IP falls back to X-Real-IP when forwarded data is invalid", () => {
  assert.deepEqual(
    getClientIp(
      headers({
        "x-forwarded-for": "unknown",
        "x-real-ip": "198.51.100.7",
      }),
      { trustProxy: true }
    ),
    { ip: "198.51.100.7", source: "real" }
  );
});

test("client IP uses X-Real-IP when forwarded data is absent", () => {
  assert.deepEqual(
    getClientIp(headers({ "x-real-ip": "198.51.100.7" }), {
      trustProxy: true,
    }),
    { ip: "198.51.100.7", source: "real" }
  );
});

test("client IP is unknown when the trusted headers are invalid", () => {
  assert.deepEqual(
    getClientIp(
      headers({ "x-forwarded-for": "not-an-ip", "x-real-ip": "also-bad" }),
      { trustProxy: true }
    ),
    { ip: "unknown", source: "unknown" }
  );
});
