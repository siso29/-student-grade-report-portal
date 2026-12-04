import { redirect } from "next/navigation";
import { getStaffSession } from "@/lib/auth/session";

export const instant = false;

export default async function StaffLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await getStaffSession();
  if (!session) redirect("/login/staff");

  return children;
}
