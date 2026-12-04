import type { Metadata } from "next";
import Link from "next/link";

import { TermCreateForm } from "@/components/admin/term-forms";
import { requireAdmin } from "@/server/dal/auth";

export const metadata: Metadata = {
  title: "Add academic term",
};

export const instant = false;

export default async function NewTermPage() {
  await requireAdmin();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href="/admin/terms"
          className="text-sm font-medium text-navy hover:text-navy-soft"
        >
          ← Back to terms
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
          Add academic term
        </h1>
        <p className="mt-1.5 text-sm leading-6 text-muted">
          Each combination of academic year, study year, and semester is unique.
        </p>
      </div>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <TermCreateForm />
      </section>
    </div>
  );
}
