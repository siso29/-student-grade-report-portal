import "server-only";

import {
  getPrivateReportsDir,
  getStudentReportMetadata,
  resolveStudentReportAccess,
  type StudentReportAccessOutcome,
  type StudentReportMetadata,
} from "@/lib/pdf/report-access";
import { assertStudent } from "@/server/dal/auth";

/**
 * Returns private PDF report metadata for the session-authenticated student.
 * Never accepts a student ID from browser input.
 */
export async function getCurrentStudentReportMetadata(): Promise<StudentReportMetadata> {
  const student = await assertStudent();
  return getStudentReportMetadata(student, getPrivateReportsDir());
}

/**
 * Reads the single-page PDF report belonging exclusively to the
 * session-authenticated student.
 */
export async function readCurrentStudentReportPdf(): Promise<StudentReportAccessOutcome> {
  const student = await assertStudent();
  return resolveStudentReportAccess(student, getPrivateReportsDir());
}
