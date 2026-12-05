import type { ReactNode } from "react";
import Link from "next/link";

import { LogoutButton } from "@/components/auth/logout-button";
import { requireStudent } from "@/server/dal/auth";

export const instant = false;

export default async function StudentLayout({
  children,
}: {
  children: ReactNode;
}) {
  const student = await requireStudent();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-navy text-white print:hidden">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-lg bg-white/10 text-xs font-bold ring-1 ring-white/20">
              DDU
            </div>
            <div>
              <p className="text-sm font-semibold leading-tight">
                Student Grade Portal
              </p>
              <p className="text-xs text-white/70">Dire Dawa University</p>
            </div>
          </div>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-1 text-sm sm:flex"
          >
            <Link
              href="/dashboard"
              className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              Dashboard
            </Link>
            <Link
              href="/results"
              className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              Results
            </Link>
            <Link
              href="/profile"
              className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              Profile
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium leading-tight">
                {student.fullName}
              </p>
              <p className="text-xs text-white/70">{student.studentId}</p>
            </div>
            <LogoutButton />
          </div>
        </div>

        <nav
          aria-label="Primary mobile"
          className="flex items-center gap-1 border-t border-white/10 px-4 py-2 text-sm sm:hidden"
        >
          <Link
            href="/dashboard"
            className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            Dashboard
          </Link>
          <Link
            href="/results"
            className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            Results
          </Link>
          <Link
            href="/profile"
            className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            Profile
          </Link>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {children}
      </main>

      <footer className="border-t border-line bg-surface print:hidden">
        <div className="mx-auto w-full max-w-6xl px-4 py-4 text-xs text-muted sm:px-6">
          Dire Dawa University · Student Grade Portal
        </div>
      </footer>
    </div>
  );
}
