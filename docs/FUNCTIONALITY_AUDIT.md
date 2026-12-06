> **Historical document.** This audit was written before the 2026-12-06
> cleanup. The PDF/provenance work it describes was reverted, the legacy
> `/student` and `/staff` routes were removed (they bypassed grade
> publication), the build and tests pass, and deployment documentation was
> added. See `README.md` and `docs/DEPLOYMENT.md` for current behavior.

# Student Grade Portal Functionality Audit

Audit date: 2026-12-04
Project: `~/student-grade-portal`
Branch: `main`
HEAD at audit: `fdb8eb7` (`feat(grades): add manual grade management and publication workflow`)
Remote: `origin` points to the requested GitHub repository.

## Scope and method

This audit covers the current source tree and the existing, uncommitted
worktree. It reviews project instructions and documentation, Next.js routes and
components, Server Actions, authorization and data-access modules, Prisma
schema and migrations, import code, and unit tests. No application feature,
database, or private academic record was changed or inspected.

The audit does not treat the presence of a page as proof of end-to-end
functionality. No browser end-to-end or disposable-database integration suite
is present, and those flows were not independently exercised in this audit.
`prisma migrate status` was run read-only; it reported the local database schema
up to date.

## Verification results

| Check | Result |
|---|---|
| ESLint (`npm run lint`) | PASS |
| Unit tests (`npx tsx --test tests/unit/*.mts`) | PASS — 108 tests |
| TypeScript (`npx tsc --noEmit`) | FAIL — nullable PDF-grade work is not fully integrated; see Broken |
| Production build (`npm run build`) | FAIL — reaches TypeScript check and fails with the same errors |
| Prisma migration status | PASS — local database reports all 7 migrations applied |
| `git diff --check` | PASS |
| DB-backed routes, auth, UI, and cross-student isolation | NOT VERIFIED in this audit |
| Browser/device accessibility and responsive behavior | NOT VERIFIED in this audit |

## What already works (implemented, not E2E-certified)

- Student and staff credential endpoints, scrypt password verification,
  generic invalid-credential responses, and database-backed session records.
- Session cookies are HttpOnly, SameSite=Lax, Secure in production, and use
  random bearer tokens whose hashes are stored server-side. Sessions expire
  after seven days; logout and password-reset flows revoke sessions.
- Server-side student/staff/admin guards distinguish `STAFF` from `ADMIN`.
  Student identity for result access is derived from the session; student
  result queries filter to that identity and published grades only.
- Student dashboard, results by term, year/semester filters, profile view and
  permitted name update, password change, and browser print/Save-as-PDF.
- Staff/admin catalogue screens for students, courses, academic terms, and
  grades. Student search and admin lists are paginated. Staff can create and
  correct grades as drafts; administrators control publication.
- Manual grade, student, course, and term mutations have server-side
  validation. Important mutations write audit-log records in database
  transactions.
- CSV grade import has a read-only preview, row validation and duplicate
  detection, same-origin/auth checks, upload-size checks, per-staff rate limits,
  and a transaction-based apply path. The apply path rejects invalid rows and
  unknown students, avoids creating student records, and saves imported grades
  as drafts.
- Student result GPA/standing values are displayed from stored academic
  summaries; the result-shaping module does not recalculate official values.
- Security response headers are configured in `next.config.ts`. Private data
  is git-ignored; `git ls-files` reports no tracked private-data files or PDFs.

## Partially implemented

- **PDF grade import:** the current worktree has an uncommitted parser for
  extracted text from the DDU report layout, including page-level validation,
  duplicate student/term detection, and parsing of visible summary values. It
  is not connected to a PDF upload/extraction route, preview UI, correction
  workflow, or apply transaction. `pdf-parse` is in the modified package
  manifest, but no server-side extractor calls it. There are no PDF parser
  tests. Scanned-PDF OCR is absent.
- **Grade publication:** manual and CSV application paths explicitly write
  drafts and administrators can publish/unpublish. However, the database
  default for `Grade.status` is `PUBLISHED` to preserve old rows; any future
  create path that omits an explicit status would publish a grade immediately.
- **Academic calculations:** official `StudentTermSummary` values are
  preserved and displayed when present. There is no verified DDU rules-based
  GPA calculator, and the CSV apply service does not import term summaries.
  Manual/CSV grade fields are range-checked independently; the code does not
  confirm numeric mark, letter grade, and grade point are mutually consistent.
- **CSV import review and provenance:** the user can preview and confirm a
  file, and applied grades stay drafts. The user cannot edit extracted rows in
  the preview. New, uncommitted provenance fields and migrations are not yet
  consistently populated by the existing CSV apply service.
- **Dashboard:** student dashboard contains actual published academic data.
  Staff dashboard is a navigation/identity page, not an administrative
  statistics dashboard.
- **Audit logging:** several high-impact mutations and imports are logged, but
  there is no audit-log review page, retention policy, or comprehensive access
  review. Metadata can include personally identifiable information and
  academic grade values.
- **University/campus structure:** schema and student records support
  university/campus identifiers. Import application limits student matching
  when the staff account is assigned a university, but general staff grade,
  course, and term queries are not consistently scoped by university.

## Missing

- End-to-end PDF import workflow: safe file extraction, registered-student and
  course matching, human correction/approval, persisted import history,
  imported summaries, and explicit publication after review.
- Student roster mapping import and Excel (`.xlsx`) support. There is no
  student/staff/account export workflow.
- Staff-account management (create, assign role/university, deactivate,
  reset credentials, revoke sessions).
- Audit-log viewing and retention/administrative review controls.
- Automated database integration tests, HTTP route tests, authentication/session
  lifecycle tests, explicit two-student isolation tests, and browser E2E tests.
- PDF-import-specific tests and tests proving publication cannot be bypassed.
- A `test`, `typecheck`, or migration/seed script in `package.json`; tests
  currently require invoking `tsx` directly.
- Project-specific setup/security/deployment documentation. The README is
  still the generated Next.js starter README, and there is no `.env.example`.
- Production operations evidence: CI pipeline, application deployment guide,
  database backup/restore procedure, monitoring, and load/performance checks.

## Broken in the current worktree

The production build and direct TypeScript check fail because the uncommitted
PDF/provenance work made `Grade.numericGrade` nullable without updating every
admin-grade consumer:

- The grade edit action dereferences `existing.numericGrade` as non-null.
- The grade list and detail pages call `.toFixed()` on a nullable numeric
  grade.
- `admin-grades` maps nullable Prisma values as non-null and its list result
  omits newly required `source`, `needsReview`, and `reviewNote` fields.
- The detail result type also assumes a numeric mark is always present.

This is both a build failure and a runtime risk for PDF rows with no printed
numeric mark. Current unit tests pass but do not cover those admin rendering
paths. All corresponding source/migration/package changes were uncommitted at
the time of this audit.

## Security risks and database risks

1. **Build is currently failing.** Do not release this worktree until nullable
   numeric-grade handling and provenance fields are made consistent and the
   production build passes.
2. **Publication default is fail-open for new code.** Schema/migration default
   is `PUBLISHED`; existing application flows explicitly set `DRAFT`, but a
   future writer that omits status could expose an unreviewed result.
3. **Rate limiting is process-local.** It does not coordinate across multiple
   app instances or survive restarts. When proxy trust is not configured, IP
   resolution is `unknown`, so IP throttling is not per-client.
4. **Tenant boundaries are incomplete.** The schema includes university
   assignments, but general staff data access is not scoped to them. This is a
   cross-institution confidentiality risk if the app is used beyond one
   university.
5. **Upload body limit depends partly on `Content-Length`.** CSV endpoints
   check the advertised length before parsing and the file size after
   `request.formData()`. Requests without a trustworthy length can still be
   buffered before the per-file size check.
6. **Official grade consistency is unverified.** Inputs accept independently
   valid numeric/letter/point values without confirmed DDU conversion or
   consistency rules. Do not invent or enforce policy until the registrar
   confirms it.
7. **Audit records contain sensitive details.** Names, student identifiers,
   grade values, and optionally IP addresses are stored in metadata without a
   documented retention or review policy.
8. **Uncommitted migrations are not in GitHub yet.** The current local
   database reports them applied, but the two new migration directories and
   their related schema/parser changes are untracked or modified. A clean
   checkout of the remote branch will not contain this in-progress schema.
9. **Operational configuration is undocumented.** `.env` exists locally and
   was not read or copied. Keep it private; the repository lacks a documented,
   safe example and production secret-management procedure.

Positive controls observed include hashed passwords, server-side role checks,
student-session-derived result access, HttpOnly cookies, same-origin checks on
state-changing API routes, input validation, upload limits, response
no-store headers on import/auth routes, configured security headers, and no
tracked private academic PDFs.

## Worktree and privacy notes

The branch is `main` and its local upstream status was `origin/main` at audit
time. The current worktree already contains modified package/schema/result/DAL
files and two untracked migrations plus `src/lib/import/pdf-grades.ts`.
These changes predate this audit; they were not altered. The local
`private-data/` directory is ignored and no private PDFs or records are tracked.
The confidential source material was not opened or included in this report.

The existing version of this audit was stale: it described an earlier baseline
and said student/course/term/grade management, student dashboards, result
filters, and print support were missing. Those features now exist in source;
they still need integration/browser verification.

## Recommended next single task

Fix the current PDF-grade nullable-type integration so admin lists/details and
grade-edit audit paths safely handle a missing numeric mark and retain the new
provenance fields. Add focused tests for a grade with `numericGrade: null`, then
rerun TypeScript, lint, unit tests, and production build. Do not begin the full
PDF upload workflow until this change builds cleanly and the registrar has
confirmed the grading/report interpretation.
