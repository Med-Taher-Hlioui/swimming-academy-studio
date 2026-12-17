# Shark Academy OS — implementation roadmap

## Phase 6 progress

- **6.1 Admin Overview:** implemented locally; see `PHASE-6.1-ADMIN-OVERVIEW.md`.
- **6.2 Admin Swimmers:** implemented locally; see `PHASE-6.2-ADMIN-SWIMMERS.md`.
- **6.3 Admin Coaches:** implemented locally; browser/database verification awaits the local Supabase stack; see `PHASE-6.3-ADMIN-COACHES.md`.
- **6.4 Admin Groups:** implemented locally on existing academy-scoped repositories and dated relationships; automated unit checks pass. Database/browser verification remains blocked while Docker/Supabase are unavailable; see `PHASE-6.4-ADMIN-GROUPS.md`.
- **6.5 Admin Subscriptions & Payments:** implemented locally on the existing academy-scoped subscription, monthly-status and audit views/RPCs. Unit/repository tests, lint and TypeScript pass. Database/browser/RLS runtime verification remains blocked while Docker/Supabase are unavailable; see `PHASE-6.5-ADMIN-SUBSCRIPTIONS.md`. No migration or remote operation was performed.
- **6.6 Admin Attendance:** implemented locally on existing dated sessions, frozen rosters, authorized mark/status RPCs and append-only attendance history. The synthetic unit/repository suite passes; local database/RLS/browser verification remains blocked by the unavailable Docker Desktop Linux engine and Supabase CLI. See `PHASE-6.6-ADMIN-ATTENDANCE.md`. No migration or remote operation was performed.
- **6.7 Parent Workspace:** implemented locally using the verified-child Parent authorization and published-data projections. Added French responsive navigation, child switching, actual sessions vs recurring rules, parent-scoped attendance summaries and published subscription statuses. Notifications remain an honest unsupported empty state. All 112 automated tests, lint, TypeScript and build pass; authenticated browser/database/RLS validation is still blocked because Docker’s Linux engine is inaccessible and the Supabase CLI is unavailable. See `PHASE-6.7-PARENT-WORKSPACE.md`.
- **6.7.1 Parent verification:** focused source, policy/test-fixture and responsive CSS review completed. Fixed the shared English eyebrow on Parent pages and translated Parent document title metadata. `npm test` (112), lint, TypeScript, production build and whitespace checks pass. Docker/Supabase and local browser runtime remain unavailable, so pgTAP/RLS, authenticated workflows and viewport checks are explicitly not verified. See `PHASE-6.7.1-VERIFICATION.md`.
- **6.7.2 Local environment restoration:** Node/npm and repository dependencies are available. Docker Desktop is installed, but its Linux engine pipe remains unavailable and WSL reports `E_ACCESSDENIED`; Supabase CLI is absent and the approved `npx` CLI attempt stalled. Next dev printed “Ready” but did not leave a reachable listener on 3196. Local-only env placeholders and recovery steps are documented in `PHASE-6.7.2-LOCAL-ENVIRONMENT.md`. No synthetic records were created and no `.env.local` values were read or changed.
- **6.7.3 Stabilize and verify (complete):** Next.js 16.4.6 and 0 audit issues; local Supabase running with 307/307 pgTAP assertions passing; 112 unit tests, lint, typecheck and build pass. Admin and Parent browser checks pass at 375 and 1280 px, including other-family and other-academy isolation, after fixing the Parent attendance query in `parent/access.ts` (attendance was nested under `sessions` instead of `session_roster`). Final re-run: 112 tests, lint, typecheck and build pass. See `PHASE-6.7.3-VERIFICATION.md`.
- **6.8 Admin Documents (complete):** `/admin/documents` with a 7-document checklist per swimmer, "À régulariser" filter (missing, refused, expired, expiring within 30 days), expiry dates for medical certificate and insurance, explicit publication to Parents, and a French Parent documents card. One additive migration with 21 pgTAP assertions (328 total pass), 11 new unit tests (123 total pass), lint, typecheck and build pass. See `PHASE-6.8-ADMIN-DOCUMENTS.md`.
- **7 Attendance radar (complete):** `/admin/radar` with rates per coach, group and swimmer (week, month, September–August season), alerts for consecutive absences (excused resets) and under-threshold monthly rate (3 marks minimum), unmarked sessions, family follow-ups with history and a copyable French message, per-academy thresholds and an Overview card. Two additive migrations; 360 pgTAP assertions and 133 unit tests pass; lint, typecheck and build pass. Browser check confirmed by the owner. See `PHASE-7-ATTENDANCE-RADAR.md`.
- **8 Performance model (complete):** times in hundredths per event and pool, publication to Parents, soft delete with reason and append-only history, World Aquatics points (Admin-set competition sex), best times, strongest stroke rule, skill checklist (achieved visible to Parents) and season categories. One additive migration; 413 pgTAP assertions and 143 unit tests pass; lint, typecheck and build pass. No screens yet (Phases 9 and 10). See `PHASE-8-PERFORMANCE-MODEL.md`.
- **9 Coach workspace (complete):** `/coach` in French, mobile first: today's sessions with one-tap "Faire l'appel", a three-mark roster with "Tous présents", my swimmers with search and level filter, swimmer profile (best times, progress chart, strongest stroke, skills, season attendance, notes), batch Chronos entry and notes with an explicit, confirmed publish. Coach sign-in through an Admin-issued invitation that links the coach card. One additive migration; 453 pgTAP assertions and 158 unit tests pass; lint, typecheck and build pass; phone-size browser check done. See `PHASE-9-COACH-WORKSPACE.md`.
- **10 Parent progress (complete):** Accueil opens with attendance, the latest coach note and a progress line; new Progrès tab (best times, improvements in plain French, achieved skills); in-app Notifications feed (published coach notes, absence alerts with the radar rules, reminders for published documents) with read/unread per parent account. Email and WhatsApp documented for later, not built. One additive migration; 483 pgTAP assertions and 168 unit tests pass; lint, typecheck and build pass; phone-size browser check done after fixing an ambiguous relationship. See `PHASE-10-PARENT-PROGRESS.md`.
- **11 Swimmer interface (discovery approved, build not started):** own login from 15 granted and controlled by a verified guardian, a read-only "Vue de l'enfant" in the parent account for younger swimmers, 4 screens (Ma semaine, Mes temps, Mes badges, Mon coach) plus optional goals, a separate "share with swimmer" choice for notes, and the database changes needed. No code. See `PHASE-11-SWIMMER-DISCOVERY.md`.
- **12 Simplicity pass and launch readiness (built, Windows checks pending):** every role's main task takes at most two taps at 375 px; remaining English in Admin (sign-in, invitations, import review, page eyebrow) and the 404 page translated; Parent contrast fixed; read-only field warnings fixed; a French "Quatre espaces" demo page shows Admin, Coach, Parent and Swimmer with fictional data; launch checklist ready for sign-off. Nothing deployed or imported. See `PHASE-12-SIMPLICITY-AUDIT.md` and `PHASE-12-LAUNCH-CHECKLIST.md`.
- **Next:** restore Docker/WSL access and local Supabase CLI, then rerun authenticated Parent browser/RLS checks. Phase 6.8 (Documents) has not started. No migration, remote operation, commit or deployment was performed.

| Phase | Objective and reusable pieces | Tasks and expected files | Dependencies and security | Tests and completion criteria |
| --- | --- | --- | --- | --- |
| 0 | Audit workspace, workbook, schema and existing pgTAP | Four SHARK Markdown documents in docs/ | Workbook local, aggregate reporting, no remote database access | All worksheets and columns reviewed, mappings and uncertainties recorded, local validation status below |
| 1A | Validate the 18-table baseline and specify extensions | Correct the pgTAP fixture and document tenant, access and import design | Confirmed codebook and isolated local database | Four migrations replay and all 60 baseline assertions pass |
| 1B | Implement approved schema extensions and synthetic policy tests | Two additive migrations and a dedicated pgTAP suite | Explicit approval of Phase 1A design | Complete locally: six migrations replayed, 117 pgTAP assertions passed |
| 2 | Typed backend, validation and repeatable importer. Reuse SSR helpers and controlled operations | Server-only repositories, typed contracts, validation, local dry run and transaction-safe apply design | Phase 1, approved codebook. Confirmed actor, scoped writes, private review data | Synthetic dry run and local backend verification; workbook apply remains gated |
| 3 | Connect Admin workspace. Reuse dashboard, swimmers, groups, registrations and attendance UI | Protected /admin routes using the Phase 2 repositories; demo routes remain separate | Phase 2. Server-side role checks, validated mutations, redacted errors | Admin CRUD and scoped totals validated, anonymous and other-tenant requests denied |
| 4 | Parent sign-in and child workspace. Reuse SSR and invitation RPCs | Local /parent sign-in, callback, invitations and verified child views; Admin invitation issuance | Verified Auth account and Admin-approved child link and history cutoff | Parent sees only approved children, dates, notes and subscriptions. Revoked and cross-tenant access rejected |
| 5 | Approved real-data migration and acceptance | Runbook, private approved import summary and end-to-end fixtures | Owner approval, backup and restore rehearsal, staged dry run and review | Counts reconcile, repeat run is idempotent, audit and role checks pass, sign-off recorded |
| 6 | Coach discovery and future implementation | Requirements and role review in docs, later coach routes after approval | Owner interviews and existing Coach RLS review | Approved workflow and acceptance criteria before implementation |

See [workbook mapping](SHARK-DATA-MAPPING.md), [backend architecture](SHARK-BACKEND-ARCHITECTURE.md), and [import strategy](SHARK-IMPORT-PLAN.md).

## Phase 0 validation

The existing application suite passed all 48 tests from a temporary compilation directory. The four migrations and pgTAP fixtures were reviewed statically. Supabase CLI 3.1.0 and Docker 29.8.0 applied all four migrations successfully in an isolated database on 127.0.0.1:55322. The unmodified pgTAP suite passed 59 of 60 assertions. Test 17 expected SQLSTATE 23503 for a cross-academy group foreign key but received 23P01 because its proposed range overlapped an existing open-ended swimmer assignment. In the temporary test copy, a bounded date range before the existing assignment isolated the foreign key and all 60 assertions passed. Phase 1 should apply that fixture correction to the repository test, then rerun the baseline. The repository SQL was preserved.

Phase 1A added an exact repository-root ignore rule for the workbook.

## Phase 1B validation

The local replay passed 60 baseline and 57 extension pgTAP assertions. All 48 application tests, TypeScript and lint passed. See the [Phase 1B report](SHARK-PHASE-1B-REPORT.md) for details. Phase 2 awaits approval.

## Phase 2 handoff

June–November 2026 is confirmed. The backend and dry-run importer were implemented before the Admin integration. See the [Phase 2 report](SHARK-PHASE-2-REPORT.md) for validation and apply limitations.

## Phase 3 handoff

The protected local Admin workspace is available under /admin. The existing demo routes remain fictional. No Parent or Coach workflow has started. See the [Phase 3 report](SHARK-PHASE-3-REPORT.md) for routes, security and validation.

## Phase 4 handoff

The local Parent workspace uses verified guardian links and live membership checks. Its child activity and publication boundaries are covered by the local SQL suite. See the [Phase 4 report](SHARK-PHASE-4-REPORT.md) for setup, validation and remaining production decisions.

## Recommended next Codex prompt

> Use the exact Phase 5 preparation prompt in [the Phase 4 report](SHARK-PHASE-4-REPORT.md) after approving the Phase 4 handoff.
