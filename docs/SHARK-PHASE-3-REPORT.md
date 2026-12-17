# Shark Aquatics Academy OS — Phase 3 report

Phase 3 connects a separate, authenticated Admin workspace to the existing database and Phase 2 repositories. Existing demo URLs remain available and clearly fictional; they do not receive Admin records. The public site and registration flow are unchanged.

| Route | Connected behavior |
| --- | --- |
| `/admin`, `/admin/dashboard` | Active roster totals, active subscriptions, plan distribution, June–November 2026 payment status counts, document receipt counts and active group summaries. Counts are observations, never money collected or balances. |
| `/admin/swimmers` | Server-side name search, status and level filtering, paging, create, edit and archive, restricted birth dates, guardian contact create/edit/link/unlink and Certificat/Extrait receipt updates. Unknown skill level requires review because the approved swimmer schema requires a level. |
| `/admin/subscriptions` | Plan create/edit, swimmer subscription assignment, exact historical price snapshot, monthly status filtering and updates; corrections preserve raw source markers and provenance. Blank, unknown and no observation are separate. |
| `/admin/groups`, `/admin/attendance` | Group creation/editing, dated swimmer transfers, session creation/open/close/cancellation and attendance on actual recorded rosters. Coach assignment editing is not enabled. |
| `/admin/registrations` | Validates and displays a redacted dry-run summary without storing it, lists scoped review batches and exceptions, and saves review decisions. No workbook upload or apply operation. |
| `/admin/login` | Local password sign-in for pre-provisioned synthetic identities; no account creation workflow or hosted Auth calls. |

Admin uses per-request Supabase SSR cookies scoped to `/admin`, verified Auth identity, active Admin membership and an active academy. The academy ID is configured on the server and cannot be overridden by a route or form. Both protected pages and server actions verify access. The publishable key works under RLS; writes use the approved SQL operations and expected versions. The browser never receives a privileged key. Contact association does not create a verified guardian relationship. Login and mutation failures use safe messages rather than provider or SQL details.

Local opt-in configuration: set `SHARK_LOCAL_ADMIN=1`, `SHARK_LOCAL_SUPABASE_URL` to the loopback Supabase API, `SHARK_LOCAL_SUPABASE_PUBLISHABLE_KEY` to its publishable key, and `SHARK_LOCAL_ACADEMY_ID` to the approved local academy UUID. Run the app bound to `127.0.0.1`. Never set the synthetic fixture secret in the application process. The fixture script accepts only a disposable Phase 3 local stack, and its credentials and data are synthetic.

## Verification

- Disposable local Supabase: all six migrations replayed; all 117 pgTAP assertions passed (60 baseline, 57 extensions). No migration changes.
- Application and backend suite: 62 passed (including three Phase 3 tests). Python importer: five passed.
- TypeScript, full lint and the production Turbopack build passed. The initial build hit a local CSS worker error; a later type-check run caught and resolved a fixture environment typing mismatch.
- Production browser smoke passed against the disposable Supabase stack: anonymous, Parent and foreign-academy Admin denial; valid Admin sign-in; invalid/unknown level rejection; swimmer create, search and edit; foreign record denial; restricted birth date, contact and document updates; plan creation and edit, historical price retention and blank/unknown statuses; dated group assignment, session opening and attendance; scoped import review; and rejection of an expired/invalid cookie. An initial DevTools timeout was resolved on retry. All browser assertions completed; the original runner lingered after its last assertion and was stopped. The standalone runner now exits explicitly after cleanup.
- Session creation requires existing eligible swimmers and a recorded primary coach. The test inserted a synthetic coach assignment into the disposable database; the workspace does not create one automatically.

## Remaining work and boundaries

The fictional demo, SHARK AI and public trial flow continue to use their existing adapters. No Parent workspace or login, Coach workspace, document file uploads, transaction ledger, public deployment or workbook apply was implemented. Auth onboarding was exercised only with disposable synthetic identities. Real account provisioning, production hosting, audit retention and production credential management require separate approval. Limited catalog and group summaries show the first 50 entries; swimmer directory search is paginated. Contact candidates remain separate from verified guardian access.

## Recommended Phase 4 prompt

> Implement Phase 4, the secure Parent workspace, in `C:/Users/ASUS/Desktop/swimming-academy-studio` after approval. Read the SHARK architecture, roadmap, schema extensions, and Phase 2 and Phase 3 reports. Inspect the Parent projections, verified guardian policies and invitation RPCs. Preserve existing uncommitted work and the Admin and demo flows.
>
> Implement a separate server-protected Parent route group and scoped sign-in using the existing Supabase SSR boundary. Use active Parent membership and an Admin-verified guardian link. Use the existing invitation and revocation operations with synthetic local identities only. Show verified children, approved subscription information, published monthly status and document receipts. Exclude raw source markers, birth dates, contact candidates, import metadata, other children and other academies. Do not treat a contact as evidence of authorization. Require confirmation of any additional history cutoff before exposing historical data.
>
> Add local browser, application and SQL tests for unauthorized access, revoked links, unpublished data, tenant separation, session expiration and invitation acceptance. Run all tests, TypeScript, lint and production build. Document results and remaining production decisions. No real accounts or records, remote Supabase changes, workbook import, Coach workspace, deployment, commit or push. Stop after Phase 4 local validation and reporting.
