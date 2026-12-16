import { existsSync } from "node:fs";
import { join } from "node:path";

export const ROSTER_PDF_FILENAMES = [
  "SE Internship Payment 2019  - Address 1.pdf",
  "SE Internship Payment 2019 - Address 1.pdf",
] as const;

/**
 * Resolves the roster PDF path inside `privateDataDir`, preferring the exact
 * two-space original filename (`SE Internship Payment 2019  - Address 1.pdf`)
 * without requiring the file to be renamed.
 */
export function resolveExistingRosterPdfPath(privateDataDir: string): string {
  for (const filename of ROSTER_PDF_FILENAMES) {
    const candidate = join(privateDataDir, filename);
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  return join(privateDataDir, ROSTER_PDF_FILENAMES[0]);
}
