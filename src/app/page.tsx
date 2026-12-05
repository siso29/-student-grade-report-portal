import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentStaff, getCurrentStudent } from "@/server/dal/auth";

export const instant = false;

export default async function Home() {
  const [student, staff] = await Promise.all([
    getCurrentStudent(),
    getCurrentStaff(),
  ]);

  if (student) redirect("/dashboard");
  if (staff) redirect("/admin/dashboard");

  return (
    <main className="landing">
      <div className="landing-card">
        <div className="brand-mark">DDU</div>
        <p className="eyebrow">Academic services</p>
        <h1>Student Grade Report Portal</h1>
        <p className="landing-copy">
          View academic results securely or manage student records from one
          portal.
        </p>
        <div className="landing-actions">
          <Link className="button button-primary" href="/login">
            Student sign in
          </Link>
          <Link className="button button-secondary" href="/admin/login">
            Staff sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
