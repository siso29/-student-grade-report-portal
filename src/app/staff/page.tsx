"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { logoutStaff } from "@/app/actions/auth";
import {
  createStudent,
  saveGrade,
  type ManagementState,
} from "@/app/actions/management";

type StudentOption = { id: string; studentId: string; fullName: string };
type CourseOption = { id: string; code: string; title: string };
type TermOption = {
  id: string;
  academicYear: string;
  studyYear: number;
  semester: string;
};

export default function StaffDashboard() {
  const router = useRouter();
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [terms, setTerms] = useState<TermOption[]>([]);
  const [gradeState, gradeAction, gradePending] = useActionState(
    saveGrade,
    {} as ManagementState
  );
  const [studentState, studentAction, studentPending] = useActionState(
    createStudent,
    {} as ManagementState
  );

  useEffect(() => {
    Promise.all([
      fetch("/api/staff/options").then((response) => {
        if (response.status === 401) router.replace("/login?role=staff");
        return response;
      }),
    ])
      .then(([response]) => response.json())
      .then((data) => {
        setStudents(data.students ?? []);
        setCourses(data.courses ?? []);
        setTerms(data.terms ?? []);
      })
      .catch(() => {
        setStudents([]);
        setCourses([]);
        setTerms([]);
      });
  }, [router]);

  return (
    <main className="portal-shell">
      <header className="portal-header">
        <div>
          <p className="eyebrow">Staff workspace</p>
          <h1>Grade management</h1>
          <p className="muted">Create students and publish academic grades.</p>
        </div>
        <form action={logoutStaff}>
          <button className="button button-danger">Sign out</button>
        </form>
      </header>

      <div className="staff-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Grade entry</p>
              <h2>Save grade</h2>
            </div>
          </div>
          <form action={gradeAction} className="form-grid">
            <label>
              Student
              <select name="studentId" required defaultValue="">
                <option value="" disabled>Select student</option>
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.studentId} - {student.fullName}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Course
              <select name="courseId" required defaultValue="">
                <option value="" disabled>Select course</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.code} - {course.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Academic term
              <select name="academicTermId" required defaultValue="">
                <option value="" disabled>Select term</option>
                {terms.map((term) => (
                  <option key={term.id} value={term.id}>
                    {term.academicYear} / Year {term.studyYear} / {term.semester}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Numeric grade
              <input name="numericGrade" type="number" min="0" max="100" step="0.01" required />
            </label>
            {gradeState.error && <p className="form-error">{gradeState.error}</p>}
            {gradeState.success && <p className="form-success">{gradeState.success}</p>}
            <button className="button button-primary" disabled={gradePending}>
              {gradePending ? "Saving..." : "Save grade"}
            </button>
          </form>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Student record</p>
              <h2>Create or update student</h2>
            </div>
          </div>
          <form action={studentAction} className="form-stack">
            <label>
              Student ID
              <input name="studentId" placeholder="STU-2026001" required />
            </label>
            <label>
              Full name
              <input name="fullName" placeholder="Full name" required />
            </label>
            <label>
              Password reset (existing account)
              <input name="password" type="password" minLength={8} />
            </label>
            <p className="muted">
              New students use their student ID as a temporary password and
              must change it before viewing grades.
            </p>
            {studentState.error && <p className="form-error">{studentState.error}</p>}
            {studentState.success && <p className="form-success">{studentState.success}</p>}
            <button className="button button-secondary" disabled={studentPending}>
              {studentPending ? "Saving..." : "Save student"}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}
