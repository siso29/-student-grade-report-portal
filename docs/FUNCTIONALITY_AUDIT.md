# Student Grade Portal — Functionality Audit

Audit date: 2026-12-04
Auditor: Senior full-stack / QA / security review
Project: `~/student-grade-portal`
Branch: `main`
Baseline commit: `a93775c`

## 1. How this audit was performed

The audit was performed against the running application and the real database, not
against page names or button labels alone.

Baseline commands and results:

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | PASS (no output) |
| Lint | `npm run lint` | PASS (no findings) |
| Production build | `npm run build` | PASS (18 routes compiled) |
| Unit tests | `npx tsx --test tests/unit/*.mts` | PASS — 81 tests, 0 failures |
| Database health | `GET /api/health/database` | 200 `{status:"ok"}` |
| Unauthenticated student route | `GET /dashboard` | 307 → `/login` |
| Unauthenticated staff route | `GET /admin/dashboard` | 307 → `/admin/login` |
| Invalid student credentials | `POST /api/auth/student/login` | 401, generic message |
| Valid demo student credentials | `POST /api/auth/student/login` | 200, HttpOnly session cookie |
| Valid demo staff credentials | `POST /api/auth/staff/login` | 200, HttpOnly session cookie |
| Student cookie on staff route | `GET /admin/dashboard` | 307 → `/admin/login` |
| Staff cookie on student route | `GET /dashboard` | 307 → `/login` |
| Forged session token | `GET /dashboard` with fake cookie | 307 → `/login` |
| Wrong current password | `POST /api/auth/student/password` | 400, field error |
| Grade CSV preview (staff) | `POST /api/admin/import/preview` | 200, read-only preview |
| Grade CSV preview (no origin) | same endpoint | 403 |
| Grade CSV preview (cross-origin) | same endpoint | 403 |
| Non-CSV upload | same endpoint | 415 |
| Password hash leakage scan | JSON/HTML responses | No `passwordHash` / `scrypt$` values |

Database snapshot (counts only; no student records printed):

| Entity | Count |
|---|---:|
| Students | 1 (demo account) |
| Active students | 1 |
| Courses | 4 (demo seed) |
| Academic terms | 1 (demo seed) |
| Grades | 4 (demo seed) |
| Term summaries | 1 (demo seed) |
| Staff accounts | 1 (demo admin) |
| Import batches | 0 |
| Audit logs | 0 |
| Universities | 0 |

The confidential PDF exists at `private-data/StudentGradeRepor.pdf` (98 pages,
Dire Dawa University, Software Engineering, Year 3 Semester II, 2025/2026).
It is git-ignored and was not committed. Its contents were inspected only to
understand the official import layout. No real student rows have been imported
into the application database, and no real student data was invented.

## 2. Feature status

| Feature | Status | Evidence | Problem | Required action |
|---|---|---|---|---|
| Student login | WORKING | Live `POST /api/auth/student/login` returned 200 for demo account and 401 for bad password; scrypt hash verification in `src/lib/auth/crypto.ts`; generic failure messages | None found for the demo account | Keep; add integration coverage for inactive/expired cases |
| Staff login | WORKING | Live `POST /api/auth/staff/login` returned 200 for demo admin; role loaded from database | None found for the demo account | Keep; add STAFF-role fixture and role tests |
| Session creation/validation | WORKING | 43-char random token, SHA-256 token hash stored, HttpOnly cookie, 7-day expiry, active-account check in `src/lib/auth/session.ts` | Session is not rotated on ordinary login (a new token is issued, but older tokens remain valid) | Consider revoking prior sessions on login; document policy |
| Session expiration | PARTIALLY WORKING | Expiry comparison exists in `getStudentSession`/`getStaffSession` | No automated test and no live expired-cookie test | Add integration test using a short-lived session fixture |
| Logout / invalidation | WORKING | `POST /api/auth/logout` deletes the server-side row and cookie; same-origin enforced | Not covered by automated integration test | Add integration test |
| Password change | WORKING | Live wrong-password request returned 400; successful path hashes, clears `mustChangePassword`, revokes all sessions, issues fresh session | No successful live test to avoid changing the demo credential | Add integration test against a disposable test database |
| Inactive account rejection | PARTIALLY WORKING | Code checks `isActive` in credential verification and session lookup | Not live-tested; no disposable inactive fixture | Add integration test |
| Login rate limiting | WORKING | Fixed-window limiter with identifier + IP buckets; unit tests pass; 429 response mapping exists | In-memory only; not shared across processes | Document limitation; use shared store for multi-instance deployment |
| Secure cookies | WORKING | HttpOnly, `SameSite=Lax`, `Secure` in production, path `/` | `Secure` cannot be observed in local HTTP dev | Verify in production HTTPS deployment |
| Student-specific authorization | WORKING | Results DAL has no student-id parameter; it always uses the session student; live student could not reach staff routes | No direct live attempt to request another student's records because no such parameter exists | Add an explicit integration regression test with two students |
| Student dashboard | PARTIALLY WORKING | Page renders real name/ID and a real `mustChangePassword` flag | No academic-year, study-year, semester, credits, semester GPA, cumulative GPA, recent results, or performance summary from the database | Implement real dashboard statistics from grades/summaries |
| Student academic results | PARTIALLY WORKING | `/results` renders real database grades grouped by term; summary values come from `StudentTermSummary`; empty state exists | No academic-year/semester filter, no print/PDF export, no previous-performance detail, no dedicated results tests beyond pure grouping | Add filters, print layout, and integration coverage |
| Student profile | MISSING | No profile route or update action | Students cannot view a full profile or account status beyond dashboard | Add profile page with permitted fields only |
| Student account settings | PARTIALLY WORKING | `/settings/password` works and is server-guarded | No profile settings, no session/device information | Add profile/account summary; keep password flow |
| Admin dashboard | PARTIALLY WORKING | `/admin/dashboard` renders the real signed-in staff identity | No student/course/term/grade counts, no recent imports, no recent audit activity, no search; a “Planned” placeholder card is shown | Implement real statistics, recent activity, search, and links |
| Student management | MISSING | No list, create, edit, activate/deactivate, reset-password, or detail routes | Administrators cannot manage students through the UI | Implement ADMIN-only student management |
| Course management | MISSING | Courses exist only through seed/import side effects | No create/edit/search/deactivate UI or validation | Implement staff/admin course management |
| Academic term management | MISSING | Terms exist only through seed/import side effects | No create/edit/list UI; no duplicate protection surfaced to staff | Implement term management |
| Grade management (manual) | MISSING | No grade list/create/edit/search/filter UI | Staff can only import CSV; cannot correct a single grade or review history | Implement grade management with audit logging |
| Grade publication workflow | MISSING | Grades are visible to students as soon as they are written | No draft/review/approved/published states; no “publish” action | Add publication state and enforce student visibility |
| Grade uniqueness | WORKING | Database unique constraint on `(studentId, courseId, academicTermId)`; import uses upsert | No user-facing duplicate error handling in a manual form (form does not exist) | Preserve constraint; add clear form handling |
| CSV grade import | WORKING | Live preview accepted a valid CSV; rejects non-CSV; read-only preview; apply route re-validates and writes in a transaction | Does not create student accounts (by design); no PDF support; no publication step | Keep; add PDF path and publish/review state |
| PDF grade import | MISSING | Only `.csv` is accepted in both preview and apply routes | Original requirement is PDF upload with extraction/review | Implement PDF text extraction, parsing, preview, review, and approved apply |
| OCR for scanned PDFs | MISSING | No OCR dependency or pipeline | Scanned/image-only PDFs cannot be processed | Detect and report clearly; optional OCR deployment step |
| Student roster import | MISSING | No roster upload route or UI | Grade import requires students to already exist | Implement CSV/Excel roster preview and approved apply |
| Excel support | MISSING | No `.xlsx` dependency | Only CSV is supported | Add `.xlsx` support or document CSV-only limitation explicitly |
| GPA calculation module | PARTIALLY WORKING | Official summaries are displayed; `StudentTermSummary` stores official values; no calculation module is used for official imports | `src/lib/grades` does not contain a tested official-policy calculator; manual grade entry uses a simplified percentage mapping | Add isolated calculation module with official policy and edge-case tests |
| Official GPA preservation | PARTIALLY WORKING | Import stores supplied `gradePoint`; summary table stores official values | Import does not extract or store the PDF summary block (previous/semester/cumulative GPA and standing) | Extend PDF import to preserve official summary values |
| Printing | MISSING | No print stylesheet or print control | Students cannot print results | Add accessible print layout and print action |
| PDF export | MISSING | No PDF generation or print-to-PDF workflow | Students cannot export results | Add print-to-PDF instructions/styles and verify output |
| Search and filtering | MISSING | Admin pages have no search/filter controls; student results have no term filter | Large datasets would be unusable | Add server-side search/filter/pagination |
| Pagination | MISSING | No list pages exist for students/courses/grades | Cannot safely browse larger datasets | Add paginated admin lists |
| Audit logs | PARTIALLY WORKING | `AuditLog` model exists; grade import writes one audit row | No logs for student registration, profile changes, activation, password reset, grade create/edit/publish, roster import, course/term changes | Add audit writes to every administrative mutation |
| Database integrity | PARTIALLY WORKING | Unique constraints on student ID, course code, term, and grade tuple; foreign keys with restrict/cascade | No publication state; no soft-delete/archive for courses; no import summary persistence for PDF | Add safe schema changes with migrations |
| Security headers | MISSING | No CSP, frame, MIME, referrer, or permissions headers in `next.config.ts` | Reduced defense-in-depth | Add conservative headers |
| CSRF protection | WORKING | Same-origin check on login, logout, password change, import preview/apply; live 403 tests passed | Not applied to future admin routes yet | Reuse `checkSameOrigin` for all state-changing routes |
| File upload safety | WORKING | Extension, size, content-type, origin, auth, rate limit; in-memory parsing; no public upload directory | PDF path not implemented yet | Extend the same controls to PDF/roster uploads |
| Malformed request handling | WORKING | Invalid JSON, wrong content type, wrong size, wrong origin tested | No fuzz/integration suite | Add route-level tests |
| Password hash exposure | WORKING | DAL selects only required fields; live response scan found no hashes | Future admin endpoints must not select `passwordHash` | Enforce select projections and tests |
| Authorization tests | PARTIALLY WORKING | 81 unit tests cover authorization, rate limits, request security, import parsing, GPA grouping | No integration/e2e tests against a database | Add integration and e2e suites |
| Responsive layout | PARTIALLY WORKING | Tailwind responsive classes and mobile nav breakpoints exist | Not verified on real tablet/mobile; admin tables will need overflow handling | Add responsive checks for new tables/forms |
| Accessibility | PARTIALLY WORKING | Labels, captions, focus-visible, aria-live, semantic tables exist | No automated axe check; mobile nav has no menu fallback (links hidden on small screens) | Add mobile navigation and accessibility tests |
| Documentation | MISSING | `README.md` is still the default create-next-app text; no `docs/` directory | No setup, architecture, security, testing, or deployment documentation | Add required docs |
| Dead/placeholder UI | PARTIALLY WORKING | Admin dashboard shows a “Planned” student-records card; no dead buttons found in tested flows | Placeholder card signals missing functionality | Replace with real management links as features land |
| Unused/duplicate code | PARTIALLY WORKING | `requireAdmin`/`assertAdmin` exist but are unused; `login-form.tsx` is a thin wrapper | Unused guards will be used by admin modules; wrapper is harmless | Use admin guards; keep shared form wrapper |
| Performance | NOT VERIFIED | No load test; admin lists do not exist yet | No pagination or query-plan review for large data | Add pagination/index review with new lists |
| Deployment readiness | PARTIALLY WORKING | Build passes; Docker Compose for Postgres; no app container/CI | No production app deployment, backups, or CI | Document and add deployment/backup guidance |

## 3. Critical findings

1. **PDF import is entirely missing.** The original requirement is a PDF-first
   workflow. The current implementation only accepts CSV. This is the largest
   functional gap.
2. **No administrative management modules exist.** The dashboard is a shell;
   students, courses, terms, and individual grades cannot be managed through
   the application.
3. **No grade publication state.** Imported or manually written grades become
   visible to students immediately. The requirement explicitly says imported
   grades must be reviewed and approved before publication.
4. **Student dashboard statistics are not implemented.** The dashboard shows
   identity only, not academic data.
5. **No print/PDF export for students.**
6. **Audit coverage is one action only** (`GRADE_IMPORT_APPLIED`). Most
   administrative changes are not auditable yet.
7. **No integration/e2e tests.** The 81 unit tests are valuable but do not
   prove database-backed flows, session expiry, inactive-account rejection, or
   cross-student isolation end to end.
8. **The real roster has not been imported.** The database contains only one
   fictional demo student. The 98-page PDF exists privately, but no verified
   roster/grade import has been performed. No data was invented.

## 4. Prioritized implementation checklist

### Priority 1 — Security and integrity

- [ ] Add security headers (CSP, frame, MIME, referrer, permissions).
- [ ] Add integration tests for student isolation, inactive accounts, expired
      sessions, and role separation.
- [ ] Add audit logging to every administrative mutation.
- [ ] Enforce server-side role checks on every admin route and action.

### Priority 2 — Core academic functionality

- [ ] Real student dashboard statistics.
- [ ] Student results filters and print/PDF workflow.
- [ ] Student profile/account page.
- [ ] Admin dashboard statistics and recent activity.
- [ ] Student management (list, search, filter, pagination, create, edit,
      activate/deactivate, reset password, academic history).
- [ ] Course management.
- [ ] Academic-term management.
- [ ] Grade management with review/publication state and audit history.
- [ ] PDF import with preview, review, correction, approval, and transaction.
- [ ] Student roster import with preview and approval.

### Priority 3 — Supporting functionality

- [ ] Official GPA calculation module and tests.
- [ ] Search/filter/pagination across admin modules.
- [ ] Audit log viewer.
- [ ] Excel roster support.

### Priority 4 — Quality and operations

- [ ] Integration and e2e test suites.
- [ ] Accessibility and responsive verification.
- [ ] Performance/index review.
- [ ] Required documentation set.
- [ ] Deployment, backup, and CI guidance.

## 5. Constraints and data-safety notes

- `private-data/` is git-ignored and must remain private.
- The real PDF was not committed and its rows were not printed in this audit.
- No real student credentials or password hashes were printed.
- The demo student (`STU-2026001`) and demo staff (`admin`) are fictional seed
  accounts used only for local verification.
- Database migrations must be additive and reviewed; no reset, drop, or
  `--accept-data-loss` is permitted.
- Every implementation change must be tested, diff-reviewed, committed, pushed,
  and verified before the next change.
