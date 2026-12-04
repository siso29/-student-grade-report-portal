# Student Grade Portal Functionality Audit

**Audit scope:** existing source tree, database schema and migrations, authentication, server actions, API routes, pages, tests, configuration, Git status, remote, and baseline verification.

**Audit date:** 2026-12-04

## Executive Summary

The repository contains a small functional MVP for student/staff login, student grade viewing, staff grade entry, and password changes. It does not yet implement the full production requirements in the project brief.

The most important current risks are:

- Database configuration is not reliably verified: the baseline production build completed, but the health route reported a PostgreSQL password authentication failure during build-time execution.
- DDU official grading rules and report data are not present or confirmed in source control.
- Staff authorization is session-based but does not enforce role-specific permissions.
- Grade calculations currently invent or reuse unverified boundaries and GPA letter mappings.
- Grade records have no publication state, and staff-entered grades are immediately visible to students.
- PDF, spreadsheet, audit-log, report-download, and administrative management features are largely absent.
- There are no authentication, authorization, isolation, integration, PDF-import, or database tests.

## What Already Works

### Application foundation

- Next.js 16, React 19, TypeScript, Tailwind CSS, Prisma 7, PostgreSQL, and Docker Compose are configured.
- The project builds successfully.
- ESLint passes.
- Unit tests for the small grade-calculation module pass.
- A responsive, custom university-style interface replaces the default Next.js landing page.
- Private data is intended to be excluded through `/private-data/` in `.gitignore`.

### Database

- Prisma schema defines students, staff accounts, courses, academic terms, grades, term summaries, and session records.
- Migrations exist for the initial database and authentication-session tables.
- Unique constraints and foreign keys provide basic referential integrity.
- The seed script creates:
  - a staff account for `admin`;
  - a sample student;
  - four sample courses;
  - one sample term;
  - four sample grades;
  - a sample term summary.
- Cascade/restrict delete behavior is defined for student and grade relations.

### Authentication

- Passwords use Node `scrypt` with random per-password salts and timing-safe verification.
- Session tokens are generated with 32 random bytes and stored in the database only as SHA-256 hashes.
- Session cookies are HttpOnly, `SameSite=Lax`, server-expiring, and secure in production.
- Student and staff session records support expiration and revocation.
- Student/staff login and logout server actions exist.
- Students can change their own password.
- Proxy-level route matching protects `/student/:path*` and `/staff/:path*` from requests with no matching cookie.
- Server-side page/API/server-action checks also obtain session state for protected operations.
- Logging in as one account type revokes the other account type's cookie/session.

### Student functionality

- Student login page with account-type selection exists.
- Student dashboard loads only records associated with the authenticated student session.
- The dashboard displays course grades and the latest available term summary.
- Password-change enforcement redirects students with `mustChangePassword`.
- Basic mobile responsiveness exists in the shared stylesheet.

### Staff functionality

- Staff login page exists.
- Staff dashboard provides student creation/update and grade entry forms.
- A staff-only options API supplies active students, courses, and academic terms.
- Grade entry validates that a student, course, term, and grade are supplied.
- Numeric grades are constrained to 0 through 100.
- Saving a grade recalculates semester and cumulative summaries.
- Student upsert behavior and optional password reset behavior exist.

## What Partially Works

- **Route protection:** proxy checks only for cookie presence. Valid session/active-account checks exist in server components and protected actions/API routes, but this split is not yet a complete authorization layer.
- **Grade viewing:** the student dashboard is student-scoped, but filtering, academic-history navigation, report printing, and downloads are missing.
- **Grade management:** staff can enter and edit one grade at a time, but no search, filtering, bulk entry, bulk editing, publication controls, or result history exist.
- **Student management:** staff can create/update basic student fields, but no full management list, search, activation workflow, or account administration exists.
- **GPA calculations:** credit-weighted calculations exist, but official academic rules are not verified and no robust decimal/rounding policy is implemented.
- **Database setup:** Docker Compose and migration scripts exist, but local environment/database credentials may be out of sync and the live database has not been verified end-to-end.
- **Password-change flow:** validation and forced-change support exist, but staff password management and account lifecycle controls are absent.
- **Design:** responsive CSS and the navy/orange/white direction exist partially, but the project does not yet include all required navigation, loading, empty, error, and print states.

## What Is Missing

### Student requirements

- Course/semester/academic-year filtering and academic history views.
- Printable or downloadable academic report output.
- Verified official cumulative/semester reports.
- Complete empty/error/loading states and report status indicators.

### Staff/admin requirements

- Real database-backed admin dashboard statistics.
- Staff account creation, editing, activation, and role management.
- Course management and academic-year/semester management.
- Student search and management lists.
- Grade search, filtering, bulk entry, editing, and deletion controls.
- Explicit result publication/unpublication.
- Role-based separation of `ADMIN` and `STAFF` capabilities.

### PDF and spreadsheet workflows

- PDF upload and extraction.
- Extraction validation against students/courses.
- Duplicate/missing/invalid record detection.
- Human-review and correction screens.
- Explicit approval before publication.
- Import history and audit records.
- Spreadsheet/CSV student imports and administrative exports.

### Academic integrity and reporting

- Confirmed DDU grade boundaries, grade points, rounding rules, and academic-standing rules.
- Preservation of original official grade values during imports and edits.
- Official report generation and PDF export.

### Audit and operations

- Application audit logs for login, changes, imports, publications, and administrative actions.
- Session cleanup and operational monitoring.
- Migration/seed verification against an agreed baseline dataset.

## What Is Broken or Needs Correction

1. **Database authentication baseline is failing.**
   - `npm run build` itself returned successfully.
   - However, building executed the database health route and logged `P2010`/`28P01` password authentication failure for PostgreSQL.
   - The running app and actual login/migration/seed flows could not be considered verified in this audit.

2. **Student and staff routes may be vulnerable to stale cookie assumptions.**
   - Middleware/Proxy rejects only missing cookies; it does not independently verify token expiry or account status.
   - Server components/actions/API routes perform stronger checks, but direct route protection should not rely on cookie presence alone.

3. **Staff API options are role-blind.**
   - Any valid staff or admin session can use the options route.
   - The API does not distinguish `ADMIN` from `STAFF`.

4. **Management actions contain important authorization gaps.**
   - `saveGrade` and `createStudent` require any staff session but do not enforce a role or intended permission.
   - They accept IDs supplied by the caller without verifying that submitted records exist in the current database context before upsert operations.
   - Error handling is broad and unaudited.

5. **Grade calculations are likely incorrect for the DDU requirements.**
   - `gradeFromNumber` uses invented boundaries at 90/80/70/60.
   - GPA letter mapping uses invented thresholds.
   - `academicStanding` uses `GPA >= 2` as “Good Standing” and invents “Probation” below it.
   - These rules must not be treated as official.

6. **Grades are publishable implicitly.**
   - There is no `isPublished` or approval state.
   - Saving a grade immediately makes it available to the student dashboard.

7. **Seed credentials are committed as sample defaults.**
   - Seeded passwords are visible in source and README.
   - They are acceptable only for disposable development databases and must not be used in production.

## Security Risks

- A live `.env` exists but is ignored and was not inspected or exposed during this audit.
- Database credentials in `.env.example` are development-only placeholders but could be mistaken for production values.
- Staff role values exist in Prisma but are not enforced in server-side authorization.
- Proxy route checks are weaker than server-session checks and should not be the sole security boundary.
- Session cleanup of expired sessions is partial and no scheduled cleanup is configured.
- No CSRF-specific controls or origin protections were identified beyond Next.js/server-action infrastructure.
- No rate limiting, lockout, MFA, password-strength policy, or login auditing is present.
- Student dashboard queries are ID-bound to the session, but no dedicated isolation tests demonstrate this behavior.
- Management actions and APIs do not create audit records.
- The seed script contains known development credentials and resets sample password hashes on every seed.
- No confidentiality controls exist for PDF import yet because PDF import does not exist.
- No private PDFs or spreadsheet files were found in the repository.

## Database Risks

- The live database connection could not be authenticated during baseline verification.
- The schema lacks publication/approval fields for grades or imports.
- The schema lacks staff/admin permission records and audit tables.
- The schema lacks import job, import row, and import history models.
- GPA/summary fields use decimal and integer types, but rounding behavior is not tested or formally defined.
- The `Grade.numericGrade` and `Grade.gradePoint` fields preserve numeric values, but no constraint establishes official value domains.
- `Student.passwordHash` is nullable and permits account records that cannot sign in.
- Unique constraints prevent duplicate grade records for a student/course/term, but they do not track superseded official values or approvals.
- Academic-term ordering is lexical/field-based and may need a robust term sequence to avoid incorrect cumulative calculations.
- Recalculation assumes `AcademicTerm` insertion ordering can be sorted by academic year, study year, and semester; this is not a formal chronology guarantee.
- Cascading deletion of a student deletes grades and summaries/sessions, which may conflict with academic-record retention requirements.
- Course deletion is restricted, preventing cleanup while grades exist.
- No database backups, restore, or migration rollback strategy is documented.

## Testing and Verification Status

### Verified

- Unit tests: pass.
- ESLint: pass.
- TypeScript production build compilation: pass.
- Production build static generation: completes.
- Repository secret/private-document scan: no PDFs, spreadsheets, or private-data files found.

### Not Verified

- Real database migrations against a healthy configured database.
- Database seed execution.
- Database health endpoint with valid credentials.
- Student login and password-change flows.
- Staff login and logout flows.
- Session expiry and revocation.
- Student data isolation.
- Staff/admin role enforcement.
- Grade entry/edit persistence and summary recalculation against the database.
- PDF/CSV import workflows.
- PDF report generation.
- E2E browser flows.
- Production deployment behavior.
- Browser accessibility and keyboard behavior.

## Existing Data and DDU Requirements

The repository does not contain the supplied private academic PDF, 45-student roster, or grade dataset. No private grade information should be added to GitHub.

The DDU academic records and official grading rules have not been found in source control. Until they are supplied in a controlled private location and validated, the current grade boundaries and standing rules must not be used as official rules.

## Recommended Next Single Task

**Fix and verify the local database configuration and health baseline before feature work.**

This task should:

1. Confirm the actual local Docker/PostgreSQL credential configuration without exposing secrets.
2. Ensure the application and Prisma use a consistent `DATABASE_URL`.
3. Apply existing migrations and seed only on the development database.
4. Verify `/api/health/database`, login, migration status, and seeded-account access.
5. Add or update a focused integration test for database connectivity if practical.

This is the highest-priority task because every authentication, grade, report, and import feature depends on a reliable database connection. No new feature implementation should proceed until this baseline is confirmed.
