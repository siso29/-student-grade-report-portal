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
          ← Back to dashboard
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
          Profile and account
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          View your account details and update your permitted profile field.
        </p>
      </div>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-navy">Account details</h2>
        <dl className="mt-4 grid gap-5 sm:grid-cols-2">
          <Detail label="Student ID" value={profile.studentId} />
          <Detail
            label="Account status"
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
          <Detail
            label="University"
            value={
              profile.university
                ? `${profile.university.name} (${profile.university.code})`
                : "Not assigned"
            }
          />
          <Detail
            label="Campus"
            value={
              profile.campus
                ? `${profile.campus.name} (${profile.campus.code})`
                : "Not assigned"
            }
          />
          <Detail
            label="Member since"
            value={profile.createdAt.toLocaleDateString("en-GB", {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}
          />
          <Detail label="Password" value="Protected with a hashed password" />
        </dl>
      </section>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-navy">Profile information</h2>
        <p className="mt-1.5 text-sm leading-6 text-muted">
          Your student ID, academic records, and account status are protected.
          Contact the registrar or ICT office if an official record is wrong.
        </p>
        <div className="mt-4">
          <ProfileForm initialFullName={profile.fullName} />
        </div>
      </section>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-navy">Security</h2>
        <p className="mt-1.5 text-sm leading-6 text-muted">
          Change your password regularly. Changing it signs out your other
          devices. Sessions expire automatically after seven days.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/settings/password"
            className="inline-flex rounded-md border border-navy px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-navy hover:text-white"
          >
            Change password
          </Link>
          <Link
            href="/results"
            className="inline-flex rounded-md border border-line px-3 py-2 text-sm font-semibold text-navy transition-colors hover:bg-background"
          >
            View academic results
          </Link>
        </div>
      </section>
    </div>
  );
}
