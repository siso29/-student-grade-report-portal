import "dotenv/config";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/auth/crypto";
import {
  generateTemporaryPin,
  writeProtectedInitialPinsCsv,
  type InitialPinRecord,
} from "../src/lib/auth/pin";

const connectionString =
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:5436/student_grades";
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const DEMO_STUDENT_ID = "STU-2026001";
const DEFAULT_ADMIN_PASSWORD = "Admin123!";

type PrivateRosterRow = {
  studentId: string;
  fullName: string;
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

/**
 * Imports the private class roster from private-data/student-roster.csv.
 *
 * New students receive a unique random temporary PIN (never their student ID)
 * and must change it on first sign-in. Existing students with credentials keep
 * their password and account unchanged unless RESET_ROSTER_PASSWORDS=true is
 * explicitly set.
 */
async function importPrivateRoster(): Promise<number> {
  const rosterPath = resolve(process.cwd(), "private-data/student-roster.csv");
  if (!existsSync(rosterPath)) return 0;

  const [headerLine, ...lines] = readFileSync(rosterPath, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim());
  const headers = parseCsvLine(headerLine);

  const rows: PrivateRosterRow[] = lines
    .map((line) => {
      const values = parseCsvLine(line);
      const row = Object.fromEntries(
        headers.map((header, index) => [header, values[index] ?? ""])
      );
      return {
        studentId: String(row.studentId).trim(),
        fullName: String(row.fullName).trim(),
      };
    })
    .filter((row) => row.studentId && row.fullName);

  if (rows.length === 0) return 0;

  const resetPasswords = process.env.RESET_ROSTER_PASSWORDS === "true";
  const existing = await prisma.student.findMany({
    where: { studentId: { in: rows.map((row) => row.studentId) } },
    select: { id: true, studentId: true, passwordHash: true },
  });
  const existingById = new Map(existing.map((row) => [row.studentId, row]));
  const newlyProvisionedPins: InitialPinRecord[] = [];

  for (const row of rows) {
    const current = existingById.get(row.studentId);

    if (current) {
      const needsPin = resetPasswords || !current.passwordHash;
      if (!needsPin) {
        continue;
      }

      const temporaryPin = generateTemporaryPin(row.studentId);
      await prisma.student.update({
        where: { id: current.id },
        data: {
          passwordHash: await hashPassword(temporaryPin),
          mustChangePassword: true,
        },
      });
      newlyProvisionedPins.push({
        studentId: row.studentId,
        fullName: row.fullName,
        temporaryPin,
      });
      continue;
    }

    const temporaryPin = generateTemporaryPin(row.studentId);
    await prisma.student.create({
      data: {
        studentId: row.studentId,
        fullName: row.fullName,
        passwordHash: await hashPassword(temporaryPin),
        mustChangePassword: true,
      },
    });
    newlyProvisionedPins.push({
      studentId: row.studentId,
      fullName: row.fullName,
      temporaryPin,
    });
  }

  const pinsPath = writeProtectedInitialPinsCsv(
    resolve(process.cwd(), "private-data/initial-pins.csv"),
    newlyProvisionedPins
  );
  if (pinsPath) {
    console.log(`Saved newly generated temporary PINs to ${pinsPath}.`);
  }

  return rows.length;
}

/**
 * Creates the administrator account. Set ADMIN_PASSWORD to choose the initial
 * password; without it, the development default is used. Re-running with
 * ADMIN_PASSWORD set rotates the password, which is also how it is changed
 * later because there is no staff password screen yet.
 */
async function seedAdminAccount(): Promise<void> {
  const configuredPassword = process.env.ADMIN_PASSWORD;
  const passwordHash = await hashPassword(
    configuredPassword ?? DEFAULT_ADMIN_PASSWORD
  );

  await prisma.staffAccount.upsert({
    where: { username: "admin" },
    create: {
      username: "admin",
      passwordHash,
      role: "ADMIN",
    },
    update: {
      role: "ADMIN",
      isActive: true,
      ...(configuredPassword ? { passwordHash } : {}),
    },
  });
}

/**
 * Sample courses/student/grades for trying the portal out. Skip this for a
 * real class by setting SEED_DEMO_DATA=false.
 */
async function seedDemoData(): Promise<void> {
  const courses = await Promise.all(
    [
      ["CS101", "Introduction to Computing", 3],
      ["MATH101", "Calculus I", 4],
      ["ENG101", "Academic English", 3],
      ["PHY101", "Physics I", 4],
    ].map(([code, title, credits]) =>
      prisma.course.upsert({
        where: { code: code as string },
        create: {
          code: code as string,
          title: title as string,
          credits: credits as number,
        },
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

  const student = await prisma.student.upsert({
    where: { studentId: DEMO_STUDENT_ID },
    create: {
      studentId: DEMO_STUDENT_ID,
      fullName: "Mekdes Alem",
      passwordHash: await hashPassword(DEMO_STUDENT_ID),
      mustChangePassword: true,
    },
    update: {
      fullName: "Mekdes Alem",
      isActive: true,
      passwordHash: await hashPassword(DEMO_STUDENT_ID),
      mustChangePassword: true,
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
        status: "PUBLISHED",
      },
      update: {
        numericGrade,
        letterGrade,
        gradePoint,
        status: "PUBLISHED",
      },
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
}

async function main() {
  const importedStudentCount = await importPrivateRoster();
  await seedAdminAccount();

  const seedDemo = process.env.SEED_DEMO_DATA !== "false";
  if (seedDemo) {
    await seedDemoData();
  }

  console.log("Seeded administrator account.");
  if (importedStudentCount > 0) {
    console.log(`Imported ${importedStudentCount} private roster students.`);
  }
  if (seedDemo) {
    console.log(
      `Sample student: ${DEMO_STUDENT_ID} / ${DEMO_STUDENT_ID} (must change password)`
    );
  }
  console.log(
    "Admin password: configured ADMIN_PASSWORD or the development default. Change it for a real class."
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
