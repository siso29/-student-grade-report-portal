import { redirect } from "next/navigation";
import { getStudentSession } from "@/lib/auth/session";

export const instant = false;

export default async function StudentLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await getStudentSession();
  if (!session) redirect("/login/student");

  return children;
}
