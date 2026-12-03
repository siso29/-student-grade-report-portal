import "server-only";

import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import {
  generateSessionToken,
  hashSessionToken,
} from "@/lib/auth/crypto";

const STUDENT_COOKIE = "student_session";
const STAFF_COOKIE = "staff_session";

const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7;

function getExpirationDate(): Date {
  return new Date(
    Date.now() + SESSION_DURATION_SECONDS * 1000
  );
}

async function setSessionCookie(
  name: string,
  token: string,
  expiresAt: Date
): Promise<void> {
  const cookieStore = await cookies();

  cookieStore.set(name, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function createStudentSession(
  studentId: string
): Promise<void> {
  await revokeStaffSession();

  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = getExpirationDate();

  await prisma.studentSession.create({
    data: {
      tokenHash,
      studentId,
      expiresAt,
    },
  });

  try {
    await setSessionCookie(STUDENT_COOKIE, token, expiresAt);
  } catch (error) {
    await prisma.studentSession.deleteMany({
      where: { tokenHash },
    });

    throw error;
  }
}

export async function createStaffSession(
  staffAccountId: string
): Promise<void> {
  await revokeStudentSession();

  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = getExpirationDate();

  await prisma.staffSession.create({
    data: {
      tokenHash,
      staffAccountId,
      expiresAt,
    },
  });

  try {
    await setSessionCookie(STAFF_COOKIE, token, expiresAt);
  } catch (error) {
    await prisma.staffSession.deleteMany({
      where: { tokenHash },
    });

    throw error;
  }
}

export async function getStudentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(STUDENT_COOKIE)?.value;

  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return null;
  }

  const session = await prisma.studentSession.findUnique({
    where: {
      tokenHash: hashSessionToken(token),
    },
    select: {
      id: true,
      studentId: true,
      expiresAt: true,
      student: {
        select: {
          id: true,
          studentId: true,
          fullName: true,
          mustChangePassword: true,
          isActive: true,
        },
      },
    },
  });

  if (
    !session ||
    session.expiresAt <= new Date() ||
    !session.student.isActive
  ) {
    if (session) {
      await prisma.studentSession.deleteMany({
        where: { id: session.id },
      });
    }

    return null;
  }

  return session;
}

export async function getStaffSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(STAFF_COOKIE)?.value;

  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return null;
  }

  const session = await prisma.staffSession.findUnique({
    where: {
      tokenHash: hashSessionToken(token),
    },
    select: {
      id: true,
      staffAccountId: true,
      expiresAt: true,
      staffAccount: {
        select: {
          id: true,
          username: true,
          role: true,
          isActive: true,
        },
      },
    },
  });

  if (
    !session ||
    session.expiresAt <= new Date() ||
    !session.staffAccount.isActive
  ) {
    if (session) {
      await prisma.staffSession.deleteMany({
        where: { id: session.id },
      });
    }

    return null;
  }

  return session;
}

export async function revokeStudentSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(STUDENT_COOKIE)?.value;

  if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
    await prisma.studentSession.deleteMany({
      where: {
        tokenHash: hashSessionToken(token),
      },
    });
  }

  cookieStore.delete(STUDENT_COOKIE);
}

/**
 * Revokes every student session for an account (e.g. after a password change)
 * and clears the current browser cookie. The caller should create a fresh
 * session afterwards if the user should stay signed in.
 */
export async function revokeAllStudentSessions(
  studentId: string
): Promise<void> {
  const cookieStore = await cookies();

  await prisma.studentSession.deleteMany({
    where: { studentId },
  });

  cookieStore.delete(STUDENT_COOKIE);
}

export async function revokeStaffSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(STAFF_COOKIE)?.value;

  if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
    await prisma.staffSession.deleteMany({
      where: {
        tokenHash: hashSessionToken(token),
      },
    });
  }

  cookieStore.delete(STAFF_COOKIE);
}
