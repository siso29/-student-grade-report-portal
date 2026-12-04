import Link from "next/link";
import { redirect } from "next/navigation";
import { getStaffSession, getStudentSession } from "@/lib/auth/session";

export const instant = false;

export default async function Home() {
  const [studentSession, staffSession] = await Promise.all([
    getStudentSession(),
    getStaffSession(),
  ]);

  if (studentSession) redirect("/student");
  if (staffSession) redirect("/staff");

  return (
    <main className="landing">
      <div className="landing-card">
        <div className="brand-mark">SG</div>
        <p className="eyebrow">Academic services</p>
        <h1>Student Grade Report Portal</h1>
        <p className="landing-copy">
          View academic results securely or manage student grades from one
          portal.
        </p>
        <div className="landing-actions">
          <Link className="button button-primary" href="/login/student">
            Student sign in
          </Link>
          <Link className="button button-secondary" href="/login/staff">
            Staff sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
