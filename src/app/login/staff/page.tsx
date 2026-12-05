import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/auth/session";
import { LegacyRoleLoginForm } from "@/components/auth/legacy-role-login-form";

export const instant = false;

export default async function StaffLoginPage() {
  const session = await getStaffSession();
  if (session) redirect("/staff");

  return <LegacyRoleLoginForm role="staff" />;
}
