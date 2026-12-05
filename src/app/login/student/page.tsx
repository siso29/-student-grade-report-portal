import { redirect } from "next/navigation";
import { getStudentSession } from "@/lib/auth/session";
import { LegacyRoleLoginForm } from "@/components/auth/legacy-role-login-form";

export const instant = false;

export default async function StudentLoginPage() {
  const session = await getStudentSession();
  if (session) redirect("/student");

  return <LegacyRoleLoginForm role="student" />;
}
