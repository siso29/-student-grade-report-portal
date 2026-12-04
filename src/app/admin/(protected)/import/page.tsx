import type { Metadata } from "next";

import { ImportPreview } from "@/components/admin/import-preview";
import { requireStaff } from "@/server/dal/auth";

export const metadata: Metadata = {
  title: "Grade import",
};

export const instant = false;

export default async function ImportPage() {
  await requireStaff();

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-muted">Staff tools</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
          Grade import
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted">
          Upload a CSV to check every row, then confirm the import. Validation
          runs in memory and writes nothing; grades are saved only after you
          approve the summary. Imported grades are saved as drafts and stay
          hidden from students until an administrator reviews and publishes
          them.
        </p>
      </div>

      <ImportPreview />
    </div>
  );
}
