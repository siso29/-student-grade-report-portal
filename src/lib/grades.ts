export type GradeResult = {
  numericGrade: number;
  letterGrade: string;
  gradePoint: number;
};

export function gradeFromNumber(numericGrade: number): GradeResult {
  if (numericGrade >= 90) return { numericGrade, letterGrade: "A", gradePoint: 4 };
  if (numericGrade >= 80) return { numericGrade, letterGrade: "B", gradePoint: 3.5 };
  if (numericGrade >= 70) return { numericGrade, letterGrade: "C", gradePoint: 3 };
  if (numericGrade >= 60) return { numericGrade, letterGrade: "D", gradePoint: 2 };
  return { numericGrade, letterGrade: "F", gradePoint: 0 };
}

export function calculateGpa(
  grades: Array<{ credits: number; gradePoint: number }>
): { credits: number; gradePoints: number; gpa: number } {
  const credits = grades.reduce((sum, grade) => sum + grade.credits, 0);
  const gradePoints = grades.reduce(
    (sum, grade) => sum + grade.credits * grade.gradePoint,
    0
  );
  return {
    credits,
    gradePoints,
    gpa: credits === 0 ? 0 : gradePoints / credits,
  };
}

export function letterFromGpa(gpa: number): string {
  if (gpa >= 3.75) return "A";
  if (gpa >= 3.25) return "B";
  if (gpa >= 2.5) return "C";
  if (gpa >= 2) return "D";
  return "F";
}
