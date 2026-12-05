import Link from "next/link";
import { redirect } from "next/navigation";

import { PortalLogo } from "@/components/brand/portal-logo";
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
      <section className="login-launcher" aria-label="Portal sign in">
        <PortalLogo size={72} className="brand-logo" />
        <h1>
          Software Engineering
          <span>Student Portal</span>
        </h1>
        <div className="landing-actions">
          <Link className="button button-primary" href="/login">
            Student sign in
          </Link>
          <Link className="button button-secondary" href="/admin/login">
            Staff sign in
          </Link>
        </div>
      </section>
    </main>
  );
}
