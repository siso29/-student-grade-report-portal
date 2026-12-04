import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getStudentSession } from "@/lib/auth/session";
import { logoutStudent } from "@/app/actions/auth";

export const instant = false;

export default async function StudentDashboard() {
  const session = await getStudentSession();
  if (!session) redirect("/login?role=student");
  if (session.student.mustChangePassword) {
    redirect("/student/change-password");
  }

  const [grades, summaries] = await Promise.all([
    prisma.grade.findMany({
      where: { studentId: session.student.id },
      include: { course: true, academicTerm: true },
      orderBy: [
        { academicTerm: { academicYear: "desc" } },
        { academicTerm: { studyYear: "desc" } },
        { course: { code: "asc" } },
      ],
    }),
    prisma.studentTermSummary.findMany({
      where: { studentId: session.student.id },
      include: { academicTerm: true },
      orderBy: [
        { academicTerm: { academicYear: "desc" } },
        { academicTerm: { studyYear: "desc" } },
      ],
    }),
  ]);

  const latestSummary = summaries[0];

  return (
    <main className="portal-shell">
      <header className="portal-header">
        <div>
          <p className="eyebrow">Student portal</p>
          <h1>{session.student.fullName}</h1>
          <p className="muted">{session.student.studentId}</p>
        </div>
        <nav className="header-actions">
          <Link className="button button-secondary" href="/student/change-password">
            Change password
          </Link>
          <form action={logoutStudent}>
            <button className="button button-danger">Sign out</button>
          </form>
        </nav>
      </header>

      <section className="stats-grid">
        <article className="stat-card">
          <span>Cumulative GPA</span>
          <strong>{latestSummary?.cumulativeGpa?.toFixed(2) ?? "0.00"}</strong>
        </article>
        <article className="stat-card">
          <span>Current standing</span>
          <strong>{latestSummary?.academicStanding ?? "Not available"}</strong>
        </article>
        <article className="stat-card">
          <span>Completed credits</span>
          <strong>{latestSummary?.cumulativeCredits ?? 0}</strong>
        </article>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Official record</p>
            <h2>Grade report</h2>
          </div>
        </div>
        {grades.length === 0 ? (
          <p className="empty-state">No grades have been published yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Academic term</th>
                  <th>Course</th>
                  <th>Credits</th>
                  <th>Grade</th>
                  <th>Letter</th>
                  <th>Points</th>
                </tr>
              </thead>
              <tbody>
                {grades.map((grade) => (
                  <tr key={grade.id}>
                    <td>
                      {grade.academicTerm.academicYear} - Study year{" "}
                      {grade.academicTerm.studyYear} - Semester{" "}
                      {grade.academicTerm.semester}
                    </td>
                    <td>
                      <strong>{grade.course.code}</strong>
                      <span className="table-subtitle">{grade.course.title}</span>
                    </td>
                    <td>{grade.course.credits}</td>
                    <td>{Number(grade.numericGrade).toFixed(2)}</td>
                    <td><span className="grade-badge">{grade.letterGrade}</span></td>
                    <td>{Number(grade.gradePoint).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
