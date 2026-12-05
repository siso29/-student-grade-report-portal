import "server-only";

import {
  changeAccountPassword,
  type PasswordChangeOutcome,
  type PasswordChangeStore,
  type PasswordHasher,
} from "@/lib/auth/password-change";
import { hashPassword, verifyPassword } from "@/lib/auth/crypto";
import { prisma } from "@/lib/prisma";

const store: PasswordChangeStore = {
  findStudentById(id) {
    return prisma.student.findUnique({
      where: { id },
      select: {
        id: true,
        passwordHash: true,
        isActive: true,
      },
    });
  },

  async updatePasswordHash(id, passwordHash) {
    await prisma.student.update({
      where: { id },
      data: {
        passwordHash,
        mustChangePassword: false,
      },
    });
  },
};

const hasher: PasswordHasher = {
  hash: hashPassword,
  verify: verifyPassword,
};

/**
 * Changes the password for the session-authenticated student.
 *
 * Returns a typed outcome; infrastructure failures throw and must be mapped to
 * a generic error response by the Route Handler.
 */
export function changeStudentPassword(
  studentId: string,
  currentPassword: string,
  newPassword: string
): Promise<PasswordChangeOutcome> {
  return changeAccountPassword(
    { studentId, currentPassword, newPassword },
    store,
    hasher
  );
}
