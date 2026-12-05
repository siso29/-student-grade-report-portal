/**
 * Framework-free password change logic.
 *
 * The authenticated student identity always comes from the server session; the
 * caller passes the internal student id, never a browser-supplied identifier.
 * Dependencies are injected so the decision logic can be unit tested without a
 * database or real password hashing.
 */

export interface PasswordChangeStudentRecord {
  readonly id: string;
  readonly passwordHash: string | null;
  readonly isActive: boolean;
}

export interface PasswordChangeStore {
  findStudentById(id: string): Promise<PasswordChangeStudentRecord | null>;
  /** Persists the new hash and clears the must-change-password flag. */
  updatePasswordHash(id: string, passwordHash: string): Promise<void>;
}

export interface PasswordHasher {
  verify(password: string, storedHash: string): Promise<boolean>;
  hash(password: string): Promise<string>;
}

export interface PasswordChangeInput {
  readonly studentId: string;
  readonly currentPassword: string;
  readonly newPassword: string;
}

export type PasswordChangeOutcome =
  | { readonly status: "changed" }
  | { readonly status: "invalid_current_password" }
  | { readonly status: "account_unavailable" };

/**
 * Verifies the current password and replaces it with a freshly hashed one.
 *
 * The caller must still validate password strength and confirmation before
 * calling this function.
 */
export async function changeAccountPassword(
  input: PasswordChangeInput,
  store: PasswordChangeStore,
  hasher: PasswordHasher
): Promise<PasswordChangeOutcome> {
  const student = await store.findStudentById(input.studentId);

  if (!student || !student.isActive || !student.passwordHash) {
    return { status: "account_unavailable" };
  }

  const currentMatches = await hasher.verify(
    input.currentPassword,
    student.passwordHash
  );

  if (!currentMatches) {
    return { status: "invalid_current_password" };
  }

  const newHash = await hasher.hash(input.newPassword);
  await store.updatePasswordHash(student.id, newHash);

  return { status: "changed" };
}
