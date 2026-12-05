import "server-only";

import { prisma } from "@/lib/prisma";
import { assertStudent } from "@/server/dal/auth";

export interface StudentProfile {
  readonly id: string;
  readonly studentId: string;
  readonly fullName: string;
  readonly isActive: boolean;
  readonly createdAt: Date;
}

/**
 * Loads the signed-in student's profile. The student id is taken from the
 * session only; no browser-supplied identifier is accepted.
 */
export async function getCurrentStudentProfile(): Promise<StudentProfile> {
  const student = await assertStudent();

  const profile = await prisma.student.findUniqueOrThrow({
    where: { id: student.id },
    select: {
      id: true,
      studentId: true,
      fullName: true,
      isActive: true,
      createdAt: true,
    },
  });

  return profile;
}
