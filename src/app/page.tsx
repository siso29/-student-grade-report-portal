import { redirect } from "next/navigation";

import { getCurrentStudent } from "@/server/dal/auth";

export const instant = false;

export default async function Home() {
  const student = await getCurrentStudent();

  redirect(student ? "/dashboard" : "/login");
}
