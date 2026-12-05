/**
 * Typed authorization errors for non-page callers (Route Handlers, services).
 *
 * Messages are intentionally generic so they can be returned to clients
 * without leaking whether an account, student, or role exists.
 */

export class UnauthenticatedError extends Error {
  readonly status = 401;

  constructor() {
    super("Authentication required.");
    this.name = "UnauthenticatedError";
  }
}

export class ForbiddenError extends Error {
  readonly status = 403;

  constructor() {
    super("You do not have permission to perform this action.");
    this.name = "ForbiddenError";
  }
}
