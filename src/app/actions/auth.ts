"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { hashPassword, verifyPassword } from "@/lib/auth/crypto";
import {
  createStaffSession,
  createStudentSession,
  getStudentSession,
  revokeStaffSession,
  revokeStudentSession,
} from "@/lib/auth/session";

export type AuthState = { error?: string };

export async function login(
  _previousState: AuthState,
  formData: FormData
): Promise<AuthState> {
  const role = String(formData.get("role") ?? "");
  const password = String(formData.get("password") ?? "");

  if (!password) return { error: "Enter your password." };

  if (role === "student") {
    const studentId = String(formData.get("studentId") ?? "").trim();
    if (!studentId) return { error: "Enter your student ID." };

    const student = await prisma.student.findUnique({
      where: { studentId },
      select: { id: true, passwordHash: true, isActive: true },
    });
    if (
      !student ||
      !student.isActive ||
      !student.passwordHash ||
      !(await verifyPassword(password, student.passwordHash))
    ) {
      return { error: "Invalid student ID or password." };
    }

    await createStudentSession(student.id);
  } else if (role === "staff") {
    const username = String(formData.get("username") ?? "").trim();
    if (!username) return { error: "Enter your username." };

    const staff = await prisma.staffAccount.findUnique({
      where: { username },
      select: { id: true, passwordHash: true, isActive: true },
    });
    if (
      !staff ||
      !staff.isActive ||
      !(await verifyPassword(password, staff.passwordHash))
    ) {
      return { error: "Invalid username or password." };
    }

    await createStaffSession(staff.id);
  } else {
    return { error: "Choose a valid account type." };
  }

  redirect(role === "student" ? "/student" : "/staff");
}

export async function logout(): Promise<void> {
  await revokeStudentSession();
  await revokeStaffSession();
  redirect("/login");
}

export async function logoutStudent(): Promise<void> {
  await revokeStudentSession();
  redirect("/login/student");
}

export async function logoutStaff(): Promise<void> {
  await revokeStaffSession();
  redirect("/login/staff");
}

export async function changePassword(
  _previousState: AuthState,
  formData: FormData
): Promise<AuthState> {
  const session = await getStudentSession();
  if (!session) return { error: "Your session has expired." };

  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (newPassword.length < 8) {
    return { error: "Use at least 8 characters for the new password." };
  }
  if (newPassword !== confirmPassword) {
    return { error: "New passwords do not match." };
  }

  const student = await prisma.student.findUnique({
    where: { id: session.studentId },
    select: { passwordHash: true },
  });
  if (
    !student ||
    !student.passwordHash ||
    !(await verifyPassword(currentPassword, student.passwordHash))
  ) {
    return { error: "The current password is incorrect." };
  }

  await prisma.student.update({
    where: { id: session.studentId },
    data: {
      passwordHash: await hashPassword(newPassword),
      mustChangePassword: false,
    },
  });
  redirect("/student");
}
