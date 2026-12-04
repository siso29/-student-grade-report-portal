import { Suspense } from "react";
import { LoginForm } from "@/app/login/page";

export default function StudentLoginPage() {
  return (
    <Suspense fallback={<main className="auth-layout"><section className="auth-panel">Loading...</section></main>}>
      <LoginForm fixedRole="student" />
    </Suspense>
  );
}
