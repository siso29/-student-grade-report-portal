import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStaffSession } from "@/lib/auth/session";

export async function GET() {
  const session = await getStaffSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [students, courses, terms] = await Promise.all([
    prisma.student.findMany({
      where: { isActive: true },
      select: { id: true, studentId: true, fullName: true },
      orderBy: { studentId: "asc" },
    }),
    prisma.course.findMany({
      select: { id: true, code: true, title: true },
      orderBy: { code: "asc" },
    }),
    prisma.academicTerm.findMany({
      select: {
        id: true,
        academicYear: true,
        studyYear: true,
        semester: true,
      },
      orderBy: [{ academicYear: "desc" }, { studyYear: "desc" }],
    }),
  ]);

  return NextResponse.json({ students, courses, terms });
}
