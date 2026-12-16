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
        <h1 className="text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
          Grade import
        </h1>
        <p className="mt-1 text-sm text-muted">
          Upload a CSV to preview and import draft grades.
        </p>
      </div>

      <ImportPreview />
    </div>
  );
}
