import "server-only";

import {
  getPrivateReportsDir,
  getStudentReportMetadataFromStorage,
  resolveStudentReportAccessFromStorage,
  type StudentReportAccessOutcome,
  type StudentReportMetadata,
} from "@/lib/pdf/report-access";
import { createConfiguredReportStorage } from "@/lib/pdf/report-storage";
import { assertStudent } from "@/server/dal/auth";

/**
 * Returns private PDF report metadata for the session-authenticated student.
 * Never accepts a student ID from browser input.
 */
export async function getCurrentStudentReportMetadata(): Promise<StudentReportMetadata> {
  const student = await assertStudent();
  const storage = createConfiguredReportStorage({
    reportsDir: getPrivateReportsDir(),
  });
  return getStudentReportMetadataFromStorage(student, storage);
}

/**
 * Reads the single-page PDF report belonging exclusively to the
 * session-authenticated student.
 */
export async function readCurrentStudentReportPdf(): Promise<StudentReportAccessOutcome> {
  const student = await assertStudent();
  const storage = createConfiguredReportStorage({
    reportsDir: getPrivateReportsDir(),
  });
  return resolveStudentReportAccessFromStorage(student, storage);
}
