import "dotenv/config";
import { resolve } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../src/generated/prisma/client";
import {
  PdfProcessingError,
  processGradePdfPipeline,
  type StudentProvisioningStore,
} from "../src/lib/pdf/pipeline";
import { resolveExistingRosterPdfPath } from "../src/lib/pdf/roster-file";

const PRIVATE_DATA_DIR_RELATIVE = "private-data";
const REPORT_PDF_RELATIVE = "private-data/StudentGradeRepor.pdf";
const REPORTS_DIR_RELATIVE = "private-data/reports";
const INITIAL_PINS_RELATIVE = "private-data/initial-pins.csv";

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const cwd = process.cwd();

  const rosterPdfPath = resolveExistingRosterPdfPath(
    resolve(cwd, PRIVATE_DATA_DIR_RELATIVE)
  );
  const gradeReportPdfPath = resolve(cwd, REPORT_PDF_RELATIVE);
  const reportsDir = resolve(cwd, REPORTS_DIR_RELATIVE);
  const initialPinsCsvPath = resolve(cwd, INITIAL_PINS_RELATIVE);

  const connectionString =
    process.env.DATABASE_URL ??
    "postgresql://postgres:postgres@127.0.0.1:5436/student_grades";

  const prisma = dryRun
    ? null
    : new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

  const store: StudentProvisioningStore = {
    async findStudentsByIds(studentIds) {
      if (!prisma) return [];
      return prisma.student.findMany({
        where: { studentId: { in: [...studentIds] } },
        select: { id: true, studentId: true, passwordHash: true },
      });
    },
    async createStudentWithPin(input) {
      if (!prisma) return;
      await prisma.student.create({
        data: {
          studentId: input.studentId,
          fullName: input.fullName,
          passwordHash: input.passwordHash,
          mustChangePassword: true,
          isActive: true,
        },
      });
    },
    async setStudentInitialPin(input) {
      if (!prisma) return;
      await prisma.student.update({
        where: { id: input.id },
        data: {
          passwordHash: input.passwordHash,
          mustChangePassword: true,
        },
      });
    },
  };

  try {
    const summary = await processGradePdfPipeline({
      rosterPdfPath,
      gradeReportPdfPath,
      reportsDir,
      initialPinsCsvPath,
      store,
      dryRun,
    });

    console.log(
      dryRun
        ? "Dry-run PDF verification succeeded (no files or DB rows written):"
        : "PDF processing completed:"
    );
    console.log(`- Roster students parsed: ${summary.roster.students.length}`);
    console.log(`- Source grade report pages: ${summary.matching.totalPages}`);
    console.log(`- Matched student pages: ${summary.matching.matched.length}`);
    console.log(`- Missing students: ${summary.matching.missing.length}`);

    if (summary.matching.missing.length > 0) {
      for (const missing of summary.matching.missing) {
        console.log(`  * ${missing.studentId} — ${missing.fullName} (Grades not yet available)`);
      }
    }

    if (summary.roster.warnings.length > 0 || summary.matching.warnings.length > 0) {
      console.log("- Warnings:");
      for (const warning of [
        ...summary.roster.warnings,
        ...summary.matching.warnings,
      ]) {
        console.log(`  * ${warning}`);
      }
    }

    if (!dryRun) {
      console.log(`- Extracted 1-page PDFs written: ${summary.writtenReportsCount}`);
      console.log(`- New student accounts created: ${summary.createdAccounts}`);
      console.log(
        `- Existing students provisioned with initial PIN: ${summary.credentialedExistingAccounts}`
      );
      console.log(
        `- Existing student accounts preserved unchanged: ${summary.preservedExistingAccounts}`
      );
      console.log(`- Manifest path: ${summary.manifestPath}`);
      if (summary.writtenPinsFilePath) {
        console.log(
          `- Newly generated temporary PINs saved to: ${summary.writtenPinsFilePath}`
        );
      } else if (summary.createdAccounts > 0 || summary.credentialedExistingAccounts > 0) {
        console.log(
          "- New accounts initialized with Student ID as temporary password (mustChangePassword=true)."
        );
      } else {
        console.log("- Existing credentials untouched.");
      }
    }
  } catch (error) {
    if (error instanceof PdfProcessingError) {
      console.error(`Error: ${error.message}`);
      for (const detail of error.details) {
        console.error(`  - ${detail}`);
      }
      process.exitCode = 1;
      return;
    }
    throw error;
  } finally {
    await prisma?.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
