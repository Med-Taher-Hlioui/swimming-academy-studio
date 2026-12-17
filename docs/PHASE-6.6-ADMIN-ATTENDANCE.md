# Phase 6.6 — Admin Attendance

Status: implemented locally for owner review. No schema or migration changes.

## What works

- French Admin attendance workspace with daily and monthly summaries, selected month/year, a day within that month, a date-range filter for session and individual history (maximum 366 days), group and coach scopes, session-state and attendance-state filters, swimmer search, and paginated session results.
- Summary values come from stored dated sessions, frozen session rosters, and current attendance marks. Cancelled sessions and withdrawn roster entries are excluded from attendance counts. Scheduled, open, completed, and cancelled session counts remain separately visible.
- The rate is **present marks divided by all recorded marks** (present + absent + excused). Unmarked swimmers are shown separately and do not become absences or enter the rate denominator. No marks produces “—”, not 0%.
- Session details show the saved group, level, capacity, time-zone-aware time, coach snapshots, and frozen roster. Time is labeled as unrecorded where the session has no saved start/end time.
- Each roster entry shows whether its linked group assignment was effective on the session date. Manual/imported entries without a date-effective assignment are called out. Effective group assignments missing from the frozen roster are listed separately and never receive an automatic absence.
- Admins can use existing session creation and status RPCs, record present/absent/excused, clear an incorrect mark, and correct marks on closed sessions with a required reason. The forms submit the existing row version and a fresh request UUID. Mutations reload authoritative data and revalidate both Admin and Parent route layouts.
- Session and individual swimmer history show immutable prior/current values, revision number, reason, Tunis-local timestamp, and actor membership identifier. Individual monthly summaries and selected-range history are available from the swimmer link in the session roster.
- Empty messages, the existing Admin Suspense loading fallback and route error boundary, and shared success/error notices remain in use. The attendance workspace includes compact mobile layouts and keyboard focus treatments.

## Existing backend and security used

- Session creation uses `academy_create_session` through the existing server-only Admin repository. The function creates immutable group/level/capacity snapshots and materializes the dated coach and swimmer assignments. The database requires an active group, an effective roster, and exactly one effective primary coach. Optional schedule rules must be effective for the selected day; without one, the application labels the time as unrecorded.
- Session changes use the existing versioned `academy_session_status` RPC.
- Attendance marks and unmarks use the existing idempotent, version-checked `academy_mark_attendance` RPC. Direct browser table writes were not added.
- Academy ID and Admin role are checked server-side; existing RLS and RPC checks remain authoritative. The UI does not bypass tenant isolation.
- The schema's unique current-record constraints and append-only attendance history remain unchanged.
- Parent access is unchanged: existing Parent reads remain restricted to verified linked children. The Parent dashboard already reads attendance through its authorized child projection. There is no separate attendance publication switch in the schema.
- The Coach role has database policies but no operational Coach workspace in the application yet. This phase does not claim Coach browser visibility or add fake Coach operations. A future Coach workspace must query the same session/roster/attendance relationships under Coach RLS.

## Files changed

- `src/features/academy/admin/attendance/model.ts` — date-period, filtering, pagination, roster eligibility, status and summary rules.
- `src/features/academy/admin/attendance/attendance.tsx` — Admin attendance overview, session directory, detail, status transitions, mark forms, and history.
- `src/features/academy/admin/reads.ts` — academy-pinned nested session, coach, roster, attendance and individual history reads.
- `src/features/academy/admin/operations.tsx` — delegates its Attendance export to the new workspace; Import Review remains in place.
- `src/features/academy/admin/actions.ts` — preserves attendance filters and supports the optional existing schedule-rule argument.
- `src/features/academy/admin/admin.css` — responsive attendance workspace styles.
- `src/features/academy/admin/ui.tsx` — French navigation label and general conflict feedback.
- `src/features/academy/backend/contracts.ts` — typed session status, mark, roster, coach snapshot, and audit actor records.
- `src/features/academy/backend/repositories.ts` — complete session snapshot fields, optional schedule rule, and audit actor in history reads.
- `tests/admin-attendance.test.ts` — daily/monthly summary, mark denominator, cancellation/withdrawal, filters, effective assignments, history and pagination.
- `tests/academy-backend.test.ts` — Admin-scoped session and attendance RPC validation, including invalid statuses and Parent denial.
- `docs/SHARK-ACADEMY-ROADMAP.md` — Phase 6 progress.
- `docs/PHASE-6.6-ADMIN-ATTENDANCE.md` — this report.

## Validation

- `npm test`: **PASS — 108 tests**.
- `npm run typecheck`: **PASS**.
- `npm run lint`: **PASS** with no warnings after removing an unused import.
- `npm run build`: **PASS** — Next.js 16.4.2 Turbopack compiled and generated the App Router pages. The existing workspace-root warning remains because a Desktop-level `package-lock.json` is outside this Git repository.
- `git diff --check`: **PASS** with Git line-ending notices for existing working-copy files; no whitespace errors.
- Docker/Supabase: **UNAVAILABLE**. Docker CLI is installed, but `docker info` cannot connect to the Docker Desktop Linux engine because access to `//./pipe/dockerDesktopLinuxEngine` is denied. `supabase --version` is not available as a command. No remote Supabase project was used.
- Database replay, pgTAP/RLS integration, authenticated browser workflows, reload persistence, and viewport screenshots: **NOT RUN** because the local Docker/Supabase stack is unavailable. No screenshots are claimed.

## Remaining limitations

1. Roster, actor, and Parent/Coach behavior must be verified against the disposable local Supabase stack before release. The UI uses the established schema and operations, but runtime RLS/browser behavior was not executable in this environment.
2. The Coach workspace remains unimplemented. Coach sign-in and session visibility must be tested when that UI phase is approved.
3. Attendance reads retrieve all matching sessions and nested rosters for the selected report month and session-history interval before UI pagination. This is appropriate for the current review workload but should become a server-paginated/reporting query for larger academies.
4. Creating a session with a recurring schedule rule is easiest after selecting its group in the group filter; the rule choices are then limited to rules effective on the chosen date. The database remains the final validation authority.
5. A session without an existing schedule rule can be created with no time; the UI states that the time was not recorded rather than inventing one.

Phase 6.6 stops here pending owner review. Phase 6.7 has not started. Work remained local: no real data, migration, remote operation, OAuth/session change, commit, push, or deployment was performed.
