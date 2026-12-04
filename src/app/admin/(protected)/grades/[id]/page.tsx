import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { GradeEditForm, GradePublishForm } from "@/components/admin/grade-forms";
import { requireStaff } from "@/server/dal/auth";
import { getGradeDetail, getGradeFormOptions } from "@/server/dal/admin-grades";

export const metadata: Metadata = {
  title: "Grade record",
};

export const instant = false;

export default async function GradeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const staff = await requireStaff();
  const { id } = await params;
  const grade = await getGradeDetail(id);

  if (!grade) {
    notFound();
  }

  const options = await getGradeFormOptions();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          href="/admin/grades"
          className="text-sm font-medium text-navy hover:text-navy-soft"
        >
          ← Back to grades
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-navy sm:text-3xl">
            {grade.courseCode}
          </h1>
          <span
            className={
              grade.status === "PUBLISHED"
                ? "rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-success"
                : "rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900"
            }
          >
            {grade.status === "PUBLISHED" ? "Published" : "Draft"}
          </span>
        </div>
        <p className="mt-1.5 text-sm text-muted">{grade.courseTitle}</p>
      </div>

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <dl className="grid gap-5 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Student
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              <Link
                href={`/admin/students/${grade.studentId}`}
                className="text-navy underline underline-offset-2"
              >
                {grade.studentNumber}
              </Link>{" "}
              · {grade.studentName}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Academic term
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {grade.academicYear} · Year {grade.studyYear} · Semester{" "}
              {grade.semester}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Numeric grade
            </dt>
            <dd className="mt-1 font-medium tabular-nums text-foreground">
              {grade.numericGrade.toFixed(2)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Letter grade and points
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {grade.letterGrade} · {grade.gradePoint.toFixed(2)} points
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">
              Last updated
            </dt>
            <dd className="mt-1 font-medium text-foreground">
              {grade.updatedAt.toLocaleDateString("en-GB", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </dd>
          </div>
        </dl>
      </section>

      {staff.role === "ADMIN" ? (
        <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-navy">Publication</h2>
          <div className="mt-3">
            <GradePublishForm id={grade.id} status={grade.status} />
          </div>
        </section>
      ) : (
        <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm text-muted shadow-sm">
          Only administrators can publish or unpublish grades. You can still
          correct draft values below.
        </p>
      )}

      <section className="rounded-xl border border-line bg-surface p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-navy">Correct grade</h2>
        <p className="mt-1.5 text-sm leading-6 text-muted">
          Correcting a published grade returns it to draft so it can be reviewed
          again before students see the change. Every correction is audited.
        </p>
        <div className="mt-4">
          <GradeEditForm
            id={grade.id}
            options={options}
            initial={{
              studentId: grade.studentId,
              courseId: grade.courseId,
              academicTermId: grade.academicTermId,
              numericGrade: grade.numericGrade,
              letterGrade: grade.letterGrade,
              gradePoint: grade.gradePoint,
            }}
          />
        </div>
      </section>
    </div>
  );
}
