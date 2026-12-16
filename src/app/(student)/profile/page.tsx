import type { Metadata } from "next";
import Link from "next/link";

import { ProfileForm } from "@/components/student/profile-form";
import { requireStudentWithChangedPassword } from "@/server/dal/auth";
import { getCurrentStudentProfile } from "@/server/dal/profile";

export const metadata: Metadata = {
  title: "Profile",
};

export const instant = false;

function Detail({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </dt>
      <dd className="mt-1 text-sm font-medium text-foreground">{value}</dd>
    </div>
  );
}

export default async function ProfilePage() {
  await requireStudentWithChangedPassword();
  const profile = await getCurrentStudentProfile();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          href="/dashboard"
          className="text-sm font-medium text-navy hover:text-navy-soft"
        >
          ← Back
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
          Profile
        </h1>
      </div>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <dl className="grid gap-5 sm:grid-cols-2">
          <Detail label="Student ID" value={profile.studentId} />
          <Detail
            label="Status"
            value={
              <span
                className={
                  profile.isActive
                    ? "rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-success"
                    : "rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-danger"
                }
              >
                {profile.isActive ? "Active" : "Inactive"}
              </span>
            }
          />
        </dl>
      </section>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <ProfileForm initialFullName={profile.fullName} />
      </section>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/settings/password"
          className="inline-flex rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
        >
          Change password
        </Link>
        <Link
          href="/results"
          className="inline-flex rounded-md border border-blue-600 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700 transition-colors hover:bg-blue-600 hover:text-white"
        >
          Grade report
        </Link>
      </div>
    </div>
  );
}
