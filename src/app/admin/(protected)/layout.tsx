import type { ReactNode } from "react";
import Link from "next/link";

import { LogoutButton } from "@/components/auth/logout-button";
import { PortalLogo } from "@/components/brand/portal-logo";
import { requireStaff } from "@/server/dal/auth";

export const instant = false;

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const staff = await requireStaff();
  const roleLabel = staff.role === "ADMIN" ? "Administrator" : "Staff";

  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-navy text-white shadow-lg shadow-slate-950/10">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <PortalLogo size={40} className="brand-logo" />
            <div>
              <p className="text-sm font-semibold leading-tight">
                Software Engineering
              </p>
              <p className="text-xs text-white/70">Grade Management</p>
            </div>
          </div>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-1 text-sm sm:flex"
          >
            <Link
              href="/admin/dashboard"
              className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              Dashboard
            </Link>
            <Link
              href="/admin/import"
              className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              Import
            </Link>
            <Link
              href="/admin/courses"
              className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              Courses
            </Link>
            <Link
              href="/admin/terms"
              className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              Terms
            </Link>
            <Link
              href="/admin/grades"
              className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              Grades
            </Link>
            {staff.role === "ADMIN" ? (
              <Link
                href="/admin/students"
                className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
              >
                Students
              </Link>
            ) : null}
          </nav>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium leading-tight">
                {staff.username}
              </p>
              <p className="text-xs text-white/70">{roleLabel}</p>
            </div>
            <LogoutButton redirectTo="/admin/login" />
          </div>
        </div>

        <nav
          aria-label="Primary mobile"
          className="flex items-center gap-1 border-t border-white/10 px-4 py-2 text-sm sm:hidden"
        >
          <Link
            href="/admin/dashboard"
            className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            Dashboard
          </Link>
          <Link
            href="/admin/import"
            className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            Import
          </Link>
          <Link
            href="/admin/courses"
            className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            Courses
          </Link>
          <Link
            href="/admin/terms"
            className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            Terms
          </Link>
          <Link
            href="/admin/grades"
            className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            Grades
          </Link>
          {staff.role === "ADMIN" ? (
            <Link
              href="/admin/students"
              className="rounded-md px-3 py-1.5 text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              Students
            </Link>
          ) : null}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {children}
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto w-full max-w-6xl px-4 py-4 text-xs text-muted sm:px-6">
          Software Engineering Student Portal
        </div>
      </footer>
    </div>
  );
}
