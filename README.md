# Software Engineering Student Portal

A secure academic results portal for one class/program. Students sign in with
their student ID, change their temporary password, and view only **published**
grades. Staff enter grades manually or by CSV, review drafts, and an
administrator publishes them.

Built with Next.js (App Router), React, Prisma, and PostgreSQL.

## Features

- Student sign-in with student ID + password; temporary passwords must be
  changed before results are visible.
- Staff/admin sign-in with username + password and role-based access
  (`ADMIN` vs `STAFF`).
- Student dashboard, results by term, academic-year/semester filters, profile,
  password change, and print / Save-as-PDF.
- Admin screens for students, courses, academic terms, and grades.
- Grade workflow: all new grades are **drafts**; only an administrator can
  publish or unpublish them.
- CSV grade import with read-only preview, row validation, duplicate detection,
  all-or-nothing apply, and audit logging.
- Server-side sessions, scrypt password hashing, same-origin checks, upload
  limits, and security headers.

## Quick start (local)

```bash
cp .env.example .env
docker compose up -d
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://localhost:3000.

Seeded accounts:

| Account | Username | Password |
|---|---|---|
| Administrator | `admin` | `Admin123!` (or `ADMIN_PASSWORD`) |
| Sample student | `STU-2026001` | `STU-2026001` (must change) |

Students from `private-data/student-roster.csv` are imported with their
student ID as the temporary password. That directory is git-ignored and is
never uploaded.

## Using it for a real class

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the full Vercel + Neon
walkthrough. The short version:

1. Create a Neon Postgres database.
2. Run migrations and seed against the **direct** connection string, with
   `SEED_DEMO_DATA=false` and a strong `ADMIN_PASSWORD`.
3. Deploy to Vercel with `DATABASE_URL` set to the **pooled** connection
   string.
4. Sign in as `admin`, import grades as CSV, review drafts, then publish.

## Grade CSV format

Required columns (case-insensitive, spaces/underscores tolerated):

```csv
studentId,courseCode,courseTitle,credits,academicYear,studyYear,semester,numericGrade,letterGrade,gradePoint
STU-2026001,CS101,Introduction to Computing,3,2026/2027,1,I,92,A,4.0
```

- `semester`: `I` or `II` (also accepts `1` / `2`).
- `academicYear`: e.g. `2026/2027` or `2026/27`.
- `numericGrade` 0–100, `gradePoint` 0–5, `credits` 1–30.
- Maximum 5,000 rows and 512 KB per file.
- Imports are all-or-nothing and are saved as drafts.

## Checks

```bash
npm test          # unit tests
npm run typecheck
npm run lint
npm run build
```

## Notes

- This portal is designed for a **single institution**. Multi-university
  tenant scoping is not enforced outside CSV imports.
- Results are not an official transcript.
- In production, set a strong `ADMIN_PASSWORD`; the default is for local
  development only.
