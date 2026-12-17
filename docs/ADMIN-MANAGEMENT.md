# Admin management completion

## Scope and audit

Implemented locally on `preview/academy-dev`, using the existing SSR caller, configured academy, typed repository and seven existing database migrations. No schema changes, cloud mutations, real workbook import, commits, pushes or deployment were performed. Existing uncommitted documentation and scripts were preserved.

Before this change, the Admin workspace already supported swimmer create/edit/search, restricted birth dates, guardian contacts, document receipt statuses, group create/edit and swimmer transfers, subscription plans/assignments, monthly observations, dated sessions and attendance entry. Parent invitations could be issued. Coach assignment was explicitly unavailable in the UI; coach CRUD, coach/group rosters, assignment ending, attendance corrections, subscription term edits, publication controls, notes and relationship revocation were not exposed in Admin screens.

## Operational features

| Area | Implemented behavior |
| --- | --- |
| Dashboard/swimmers | Add-swimmer shortcut, existing create/edit/filter/archive actions, guardian contact links, receipt statuses, subscription/group links, dated group history and attendance corrections |
| Coaches | Add/edit/archive coach records; assign one coach to multiple groups; primary/supporting coaches; dated assignment history and ending; current swimmers derived from current group membership |
| Groups | Existing create/edit, reviewed level, capacity and schedule label; direct swimmer selection and transfer; current capacity occupancy; linked roster and dated coach assignments |
| Subscriptions | Existing exact TND plan prices and immutable assignment price snapshots; term/lifecycle editing; all calendar months and selectable billing year; explicit publication/hiding of subscriptions and monthly observations |
| Monthly semantics | Paid, pending, unpaid and unknown are distinct recorded statuses; blank remains SQL NULL; a missing observation remains absence of a row, never inferred as unpaid or blank. Original Excel source markers are retained and displayed |
| Sessions/attendance | Existing dated creation, opening, closing/cancellation and frozen rosters; present, absent, excused and unmarked states; immutable revision history visible per session and per swimmer; history links resolve the session group automatically |
| Parents/documents | Existing contacts and verified invitation issuance; invitation history/revocation; verified relationship revocation; document receipt publication/hiding; internal notes, editing, explicit publication and withdrawal |
| Feedback | Disabled pending save buttons, success/error notices, loading boundary and retryable Admin error boundary; mutations invalidate Admin and Parent server-rendered views |

Assignments are effective on `[valid_from, valid_until)`, with today calculated in Africa/Tunis. Cancelled, future and ended assignments are excluded from current rosters. Historical assignment rows remain intact. Coach changes affect later session creation; existing dated sessions retain their snapshots. No direct swimmer-to-coach relationship was added.

Roster and history reads page through all records rather than silently stopping at 100. Existing swimmer-directory pagination remains. Every write uses an authenticated Server Action and existing academy-scoped RPC, not a privileged key. Optimistic versions, capacity, level compatibility, tenant constraints, RLS and explicit publication checks remain database-enforced. An invitation token is still single-use and expiring; a contact record or coach record never creates an Auth account.

## Validation

- `npm test`: 74 passing, zero failures (previous 68 plus six management tests).
- `npm run lint`: pass, no warnings.
- `npm run typecheck`: pass.
- `npm run build`: pass, unchanged default Turbopack command.
- Local pgTAP: 140 passing assertions, zero failures across academy security (60), Parent Portal (23) and Shark extensions (57).
- New real-database integration: capacity rejection, primary-coach overlap rejection, multi-group coaching, supporting coaches, stale versions, Parent write denial and cross-academy references pass on disposable localhost Supabase.
- Final production-build Admin browser workflow: swimmer create/edit, note/document publication, coach create/edit, dated assignment ending, group roster, session creation, all attendance statuses/history, subscription terms/statuses and 390px roster pass.
- Final production-build Parent browser regression: Admin/Parent role separation, both family views, published monthly data, hidden internal notes/unpublished month, outsider denial, cookies and logout pass.
- Final production-build public/demo browser regression: pass across 320–1440px, trial requests, registration guidance, coach carousel, guided tour, SHARK AI draft/calendar, reset, map fallback, no-JavaScript content and custom 404; no browser runtime errors.

A cached Turbopack PostCSS worker failed initially even outside the sandbox. Preserving stale `.next` inside ignored `.local-dev` and rebuilding cleanly resolved it; no Webpack override was introduced. Browser server logs additionally exposed request-time Date usage during Admin prerendering. The Admin Server Component now explicitly awaits `connection()` before authentication and live record reads, following the installed Next.js documentation.

One test initially assumed the synthetic Admin belonged to only one academy; the existing seed intentionally provisions that identity in both. The corrected test checks cross-academy references even for that multi-academy Admin, and denial of the other academy for a Parent. Database security rules were not relaxed.

## Files changed for this task

Existing files:

- `src/app/admin/[[...section]]/page.tsx` — Coaches view and explicit request-time rendering.
- `src/app/admin/invitations/page.tsx` — full swimmer selection, invitation history and revocation.
- `src/features/academy/admin/actions.ts` — validated management actions and view invalidation.
- `src/features/academy/admin/operations.tsx` — group coaches/rosters and session history.
- `src/features/academy/admin/ui.tsx` — Coaches navigation, billing-period controls and pending saves.
- `src/features/academy/admin/views.tsx` — swimmer history/publication and subscription editing.
- `src/features/academy/backend/contracts.ts` — typed coach, assignment, note and attendance revision models.
- `src/features/academy/backend/repositories.ts` — authenticated wrappers over existing RPCs and scoped history reads.
- `tests/academy-backend.test.ts` — validation, authorization, scoping and publication operation tests.

New files:

- `src/app/admin/error.tsx` — safe retry boundary.
- `src/features/academy/admin/management.tsx` — coach, assignment, publication and swimmer-history views.
- `src/features/academy/admin/management-rules.ts` — effective-date and complete-page loading helpers.
- `src/features/academy/admin/save-button.tsx` — reusable pending button.
- `src/features/academy/admin/view-helpers.ts` — shared query/styles/types without circular component imports.
- `tests/admin-management.test.ts` — effective dates, Tunis date boundary and complete roster reads.
- `scripts/admin-management-integration.mjs` — localhost-only database test.
- `scripts/admin-management-smoke.mjs` — localhost-only browser test.
- `docs/ADMIN-MANAGEMENT.md` — this report.

Ignored `.local-dev` runners, logs, synthetic credentials and preserved build output are not publication candidates. Previously uncommitted files listed by Git are not automatically part of this change.

## Remaining boundaries

- Documents are receipt/status records; actual medical/document file upload and secure file storage are not implemented.
- Coach records do not provision login accounts. Existing membership associations are preserved on edit; creating memberships/accounts remains a separate authorized provisioning operation.
- Parent relationships show their verified membership identifier; this does not expose another user's private profile or Auth email. Guardian contact details and the invitation recipient history remain separately available.
- Coach replacement uses explicit assignment ending followed by a new dated assignment. It is not a combined atomic replacement form. Existing session snapshots are intentionally not rewritten; cancel/recreate future sessions when needed. Same-day/future assignment cancellation and session coach substitution remain backend operations without dedicated new UI.
- Scheduling supports individual dated sessions and a training label, not a recurring calendar editor or bulk session generator.
- Long operational lists are fully read for correct rosters; very large academies will need dedicated server-side paginated/search views.
- Tests used fictional local data. The already-deployed protected Preview still runs the previous commit until publication is explicitly approved.

## Publish to the protected Preview

1. Review this task's source/test/script files and this report separately from pre-existing uncommitted work. Run the publication scanner; exclude `.local-dev`, credentials, workbook files and uncleared media.
2. Approve a precise named-file commit on `preview/academy-dev`; never stage all current work blindly. Push only to `Med-Taher-Hlioui/swimming-academy-studio`, that branch.
3. No migrations are required. Keep academy-os-dev and the existing branch-scoped Preview variables unchanged.
4. Explicitly deploy the approved SHA to `swimming-academy-studio-preview` under `mohamed-tahar-hlioui`, with Vercel Authentication enabled. Git auto-deployment remains disabled under the existing rollout strategy.
5. Recheck protected access, synthetic Admin CRUD/rosters, Parent family/publication isolation, public-site behavior and noindex. Do not promote or modify Shark production or ESS Digital.

For local integration scripts, provide `SHARK_MANAGEMENT_FIXTURES` through a private process environment, never command-line credential values or committed files. Integration fields are `{url,key,academy,otherAcademy,admin:{email,password},parent:{email,password}}`; browser fields are `{admin:{email,password},parent:{email,password}}`, with `SHARK_SMOKE_ORIGIN` pointing to the local production server. Only localhost and synthetic example.test identities are accepted. Both scripts create fictional records and should run only against the disposable local academy.
