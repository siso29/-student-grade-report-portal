"use client";

import { CredentialLoginForm } from "./credential-login-form";

/**
 * Student sign-in form. Kept as a thin wrapper so existing pages and styles do
 * not change while the shared credential form serves staff too.
 */
export function LoginForm() {
  return (
    <CredentialLoginForm
      endpoint="/api/auth/student/login"
      identifierName="studentId"
      identifierLabel="Student ID"
      identifierPlaceholder="e.g. RMD15003"
      identifierAutoComplete="username"
      invalidCredentialsMessage="Invalid student ID or password."
      redirectTo="/dashboard"
      passwordHint="Passwords are case-sensitive."
    />
  );
}
