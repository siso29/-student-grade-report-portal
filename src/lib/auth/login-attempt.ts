/**
 * Framework-free login orchestration.
 *
 * Combines credential verification with per-identifier and per-IP throttling.
 * Both buckets are always consulted before authentication so one vector cannot
 * be bypassed by exhausting the other. The identifier bucket resets on success;
 * the IP bucket does not.
 *
 * The Server Action wiring (reading headers, creating the session) stays thin
 * and imports this module with real limiters.
 */

import type {
  AuthenticatedStaff,
  AuthenticatedStudent,
  StaffAuthenticationResult,
  StudentAuthenticationResult,
} from "@/lib/auth/credential-verification";

export interface RateLimitDecisionLike {
  readonly allowed: boolean;
  readonly retryAfterMs: number;
}

export interface RateLimiterLike {
  check(key: string): RateLimitDecisionLike;
  reset(key: string): void;
}

export interface LoginAttemptDependencies {
  readonly identifierLimiter: RateLimiterLike;
  readonly ipLimiter: RateLimiterLike;
}

export interface StudentLoginAttemptDependencies
  extends LoginAttemptDependencies {
  authenticate(
    studentId: string,
    password: string
  ): Promise<StudentAuthenticationResult>;
}

export interface StaffLoginAttemptDependencies extends LoginAttemptDependencies {
  authenticate(
    username: string,
    password: string
  ): Promise<StaffAuthenticationResult>;
}

export interface StudentLoginInput {
  readonly studentId: string;
  readonly password: string;
  readonly ipAddress: string;
}

export interface StaffLoginInput {
  readonly username: string;
  readonly password: string;
  readonly ipAddress: string;
}

export type StudentLoginAttemptResult =
  | { readonly status: "success"; readonly student: AuthenticatedStudent }
  | { readonly status: "invalid" }
  | { readonly status: "rate_limited"; readonly retryAfterMs: number };

export type StaffLoginAttemptResult =
  | { readonly status: "success"; readonly staff: AuthenticatedStaff }
  | { readonly status: "invalid" }
  | { readonly status: "rate_limited"; readonly retryAfterMs: number };

type ThrottleOutcome =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly retryAfterMs: number };

function ipKey(ipAddress: string): string {
  const normalized = ipAddress.trim().toLowerCase();

  return `ip:${normalized.length > 0 ? normalized : "unknown"}`;
}

function evaluateThrottle(
  identifierKey: string,
  ipAddress: string,
  dependencies: LoginAttemptDependencies
): ThrottleOutcome {
  const identifier = dependencies.identifierLimiter.check(identifierKey);
  const ip = dependencies.ipLimiter.check(ipKey(ipAddress));

  if (identifier.allowed && ip.allowed) {
    return { allowed: true };
  }

  const retryAfterMs = Math.max(
    identifier.allowed ? 0 : identifier.retryAfterMs,
    ip.allowed ? 0 : ip.retryAfterMs
  );

  return { allowed: false, retryAfterMs: Math.max(1, retryAfterMs) };
}

export async function attemptStudentLogin(
  input: StudentLoginInput,
  dependencies: StudentLoginAttemptDependencies
): Promise<StudentLoginAttemptResult> {
  const identifierKey = `student:${input.studentId}`;
  const throttle = evaluateThrottle(
    identifierKey,
    input.ipAddress,
    dependencies
  );

  if (!throttle.allowed) {
    return { status: "rate_limited", retryAfterMs: throttle.retryAfterMs };
  }

  const authentication = await dependencies.authenticate(
    input.studentId,
    input.password
  );

  if (authentication.status !== "authenticated") {
    return { status: "invalid" };
  }

  dependencies.identifierLimiter.reset(identifierKey);

  return { status: "success", student: authentication };
}

export async function attemptStaffLogin(
  input: StaffLoginInput,
  dependencies: StaffLoginAttemptDependencies
): Promise<StaffLoginAttemptResult> {
  const identifierKey = `staff:${input.username}`;
  const throttle = evaluateThrottle(
    identifierKey,
    input.ipAddress,
    dependencies
  );

  if (!throttle.allowed) {
    return { status: "rate_limited", retryAfterMs: throttle.retryAfterMs };
  }

  const authentication = await dependencies.authenticate(
    input.username,
    input.password
  );

  if (authentication.status !== "authenticated") {
    return { status: "invalid" };
  }

  dependencies.identifierLimiter.reset(identifierKey);

  return { status: "success", staff: authentication };
}
