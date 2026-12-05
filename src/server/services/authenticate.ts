import "server-only";

import {
  authenticateStaff as verifyStaffCredentials,
  authenticateStudent as verifyStudentCredentials,
  type CredentialStore,
  type CredentialVerifier,
  type StaffAuthenticationResult,
  type StudentAuthenticationResult,
} from "@/lib/auth/credential-verification";
import { hashPassword, verifyPassword } from "@/lib/auth/crypto";
import { prisma } from "@/lib/prisma";

/**
 * Lazily computed scrypt hash used only to keep verification timing similar
 * when an account is missing or has no password configured. It is not a
 * credential for any account.
 */
let dummyHashPromise: Promise<string> | null = null;

function getDummyHash(): Promise<string> {
  dummyHashPromise ??= hashPassword(
    "timing-equalization-value-with-no-account"
  );

  return dummyHashPromise;
}

const verifier: CredentialVerifier = {
  verify: verifyPassword,
  getDummyHash,
};

const store: CredentialStore = {
  findStudentByStudentId(studentId) {
    return prisma.student.findUnique({
      where: { studentId },
      select: {
        id: true,
        studentId: true,
        passwordHash: true,
        isActive: true,
        mustChangePassword: true,
      },
    });
  },

  findStaffByUsername(username) {
    return prisma.staffAccount.findUnique({
      where: { username },
      select: {
        id: true,
        username: true,
        passwordHash: true,
        isActive: true,
        role: true,
      },
    });
  },
};

/**
 * Verifies student credentials against the database.
 * Throws on infrastructure failures; the caller must convert those to a
 * generic error response without leaking details.
 */
export function authenticateStudentCredentials(
  studentId: string,
  password: string
): Promise<StudentAuthenticationResult> {
  return verifyStudentCredentials(studentId, password, store, verifier);
}

/**
 * Verifies staff credentials against the database.
 */
export function authenticateStaffCredentials(
  username: string,
  password: string
): Promise<StaffAuthenticationResult> {
  return verifyStaffCredentials(username, password, store, verifier);
}
