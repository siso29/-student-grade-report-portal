import "dotenv/config";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/auth/crypto";

const connectionString =
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:5436/student_grades";
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

type PrivateRosterRow = {
  studentId: string;
  fullName: string;
  initialPassword: string;
};

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let value = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      values.push(value);
      value = "";
    } else {
      value += character;
    }
  }

  values.push(value);
  return values;
}

async function importPrivateRoster(): Promise<number> {
  const rosterPath = resolve(process.cwd(), "private-data/student-roster.csv");
  if (!existsSync(rosterPath)) return 0;

  const [headerLine, ...lines] = readFileSync(rosterPath, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim());
  const headers = parseCsvLine(headerLine);

  const rows: PrivateRosterRow[] = lines.map((line) => {
    const values = parseCsvLine(line);
    const row = Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
    return {
      studentId: String(row.studentId).trim(),
      fullName: String(row.fullName).trim(),
      initialPassword: String(row.initialPassword).trim(),
    };
  }).filter((row) => row.studentId && row.fullName && row.initialPassword);

  for (const row of rows) {
    await prisma.student.upsert({
      where: { studentId: row.studentId },
      create: {
        studentId: row.studentId,
        fullName: row.fullName,
        passwordHash: await hashPassword(row.initialPassword),
        mustChangePassword: false,
      },
      update: {
        fullName: row.fullName,
        passwordHash: await hashPassword(row.initialPassword),
        mustChangePassword: false,
        isActive: true,
      },
    });
  }

  return rows.length;
}

async function main() {
  const importedStudentCount = await importPrivateRoster();

  const adminPassword = await hashPassword("Admin123!");
  await prisma.staffAccount.upsert({
    where: { username: "admin" },
    create: {
      username: "admin",
      passwordHash: adminPassword,
      role: "ADMIN",
    },
    update: {
      passwordHash: adminPassword,
      role: "ADMIN",
      isActive: true,
    },
  });

  const courses = await Promise.all(
    [
      ["CS101", "Introduction to Computing", 3],
      ["MATH101", "Calculus I", 4],
      ["ENG101", "Academic English", 3],
      ["PHY101", "Physics I", 4],
    ].map(([code, title, credits]) =>
      prisma.course.upsert({
        where: { code: code as string },
        create: { code: code as string, title: title as string, credits: credits as number },
        update: { title: title as string, credits: credits as number },
      })
    )
  );

  const term = await prisma.academicTerm.upsert({
    where: {
      academicYear_studyYear_semester: {
        academicYear: "2026/2027",
        studyYear: 1,
        semester: "I",
      },
    },
    create: {
      academicYear: "2026/2027",
      studyYear: 1,
      semester: "I",
    },
    update: {},
  });

  const studentPassword = await hashPassword("Student123!");
  const student = await prisma.student.upsert({
    where: { studentId: "STU-2026001" },
    create: {
      studentId: "STU-2026001",
      fullName: "Mekdes Alem",
      passwordHash: studentPassword,
      mustChangePassword: false,
    },
    update: {
      fullName: "Mekdes Alem",
      passwordHash: studentPassword,
      mustChangePassword: false,
      isActive: true,
    },
  });

  const grades = [
    [0, 92],
    [1, 87],
    [2, 84],
    [3, 78],
  ] as const;

  for (const [index, numericGrade] of grades) {
    const gradePoint =
      numericGrade >= 90 ? 4 : numericGrade >= 80 ? 3.5 : numericGrade >= 70 ? 3 : 2;
    const letterGrade =
      numericGrade >= 90 ? "A" : numericGrade >= 80 ? "B" : numericGrade >= 70 ? "C" : "D";
    await prisma.grade.upsert({
      where: {
        studentId_courseId_academicTermId: {
          studentId: student.id,
          courseId: courses[index].id,
          academicTermId: term.id,
        },
      },
      create: {
        studentId: student.id,
        courseId: courses[index].id,
        academicTermId: term.id,
        numericGrade,
        letterGrade,
        gradePoint,
      },
      update: { numericGrade, letterGrade, gradePoint },
    });
  }

  const allCredits = courses.reduce((sum, course) => sum + course.credits, 0);
  const gradePoints =
    courses[0].credits * 4 +
    courses[1].credits * 3.5 +
    courses[2].credits * 3.5 +
    courses[3].credits * 3;
  await prisma.studentTermSummary.upsert({
    where: {
      studentId_academicTermId: {
        studentId: student.id,
        academicTermId: term.id,
      },
    },
    create: {
      studentId: student.id,
      academicTermId: term.id,
      semesterTotalCredits: allCredits,
      semesterTotalGradePoints: gradePoints,
      semesterGpa: gradePoints / allCredits,
      semesterLetterGrade: "B",
      cumulativeCredits: allCredits,
      cumulativeGradePoints: gradePoints,
      cumulativeGpa: gradePoints / allCredits,
      cumulativeLetterGrade: "B",
      academicStanding: "Good Standing",
    },
    update: {
      semesterTotalCredits: allCredits,
      semesterTotalGradePoints: gradePoints,
      semesterGpa: gradePoints / allCredits,
      semesterLetterGrade: "B",
      cumulativeCredits: allCredits,
      cumulativeGradePoints: gradePoints,
      cumulativeGpa: gradePoints / allCredits,
      cumulativeLetterGrade: "B",
      academicStanding: "Good Standing",
    },
  });

  console.log("Seeded admin and sample student accounts.");
  if (importedStudentCount > 0) {
    console.log(`Imported ${importedStudentCount} private roster students.`);
  }
  console.log("Staff: admin / Admin123!");
  console.log("Student: STU-2026001 / Student123!");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
