/**
 * Framework-free credential verification decisions.
 *
 * The store and password verifier are injected so this module can be unit
 * tested without a database, Prisma, Next.js, or real credentials.
 *
 * Security notes:
 * - A password verification always runs, even when the account is missing,
 *   inactive, or has no configured password. Callers should supply a dummy
 *   hash for those cases so response timing does not reveal account state.
 * - Every failure collapses to { status: "invalid" } so the UI/API cannot be
 *   used to enumerate valid student IDs or usernames.
 */

export interface StudentCredentialRecord {
  readonly id: string;
  readonly studentId: string;
  readonly passwordHash: string | null;
  readonly isActive: boolean;
  readonly mustChangePassword: boolean;
}

export interface StaffCredentialRecord {
  readonly id: string;
  readonly username: string;
  readonly passwordHash: string;
  readonly isActive: boolean;
  readonly role: string;
}

export interface CredentialStore {
  findStudentByStudentId(studentId: string): Promise<StudentCredentialRecord | null>;
  findStaffByUsername(username: string): Promise<StaffCredentialRecord | null>;
}

export interface CredentialVerifier {
  verify(password: string, storedHash: string): Promise<boolean>;
  getDummyHash(): Promise<string>;
}

export interface AuthenticatedStudent {
  readonly status: "authenticated";
  readonly kind: "student";
  readonly id: string;
  readonly studentId: string;
  readonly mustChangePassword: boolean;
}

export interface AuthenticatedStaff {
  readonly status: "authenticated";
  readonly kind: "staff";
  readonly id: string;
  readonly username: string;
  readonly role: string;
}

export interface CredentialFailure {
  readonly status: "invalid";
}

export type StudentAuthenticationResult =
  | AuthenticatedStudent
  | CredentialFailure;

export type StaffAuthenticationResult = AuthenticatedStaff | CredentialFailure;

const INVALID: CredentialFailure = { status: "invalid" };

async function passwordMatches(
  password: string,
  record: { passwordHash: string | null } | null,
  verifier: CredentialVerifier
): Promise<boolean> {
  const hash =
    record?.passwordHash ?? (await verifier.getDummyHash());

  return verifier.verify(password, hash);
}

/**
 * Authenticates a student by the identifier already validated by the caller.
 * The identifier is never taken from an untrusted source for authorization —
 * it is only used for this lookup.
 */
export async function authenticateStudent(
  studentId: string,
  password: string,
  store: CredentialStore,
  verifier: CredentialVerifier
): Promise<StudentAuthenticationResult> {
  const student = await store.findStudentByStudentId(studentId);
  const matches = await passwordMatches(password, student, verifier);

  if (
    !student ||
    !student.passwordHash ||
    !student.isActive ||
    !matches
  ) {
    return INVALID;
  }

  return {
    status: "authenticated",
    kind: "student",
    id: student.id,
    studentId: student.studentId,
    mustChangePassword: student.mustChangePassword,
  };
}

/**
 * Authenticates a staff member by username. Staff hashes are required by the
 * schema, but a missing account still performs a dummy verification.
 */
export async function authenticateStaff(
  username: string,
  password: string,
  store: CredentialStore,
  verifier: CredentialVerifier
): Promise<StaffAuthenticationResult> {
  const staff = await store.findStaffByUsername(username);
  const matches = await passwordMatches(password, staff, verifier);

  if (!staff || !staff.isActive || !matches) {
    return INVALID;
  }

  return {
    status: "authenticated",
    kind: "staff",
    id: staff.id,
    username: staff.username,
    role: staff.role,
  };
}
