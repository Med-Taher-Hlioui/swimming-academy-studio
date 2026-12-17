# Phase 6.5 — Admin Subscriptions & Payments

## Implemented

The existing `/admin/subscriptions` route now presents a French, responsive subscriptions workspace using the current Admin SSR repository, academy-scoped read views and versioned RPCs. It does not introduce a parallel store or any schema change.

- Search swimmers and filter by term state, monthly status, plan and selected month/year; paginate the filtered directory.
- View subscription details, snapshot price, exclusive end date, group assignment at the selected month start, monthly observations and their import source marker.
- Create a plan or update an existing plan's name, code, monthly price and active flag. An updated catalog price does not rewrite an existing term's price snapshot.
- Create a confirmed subscription for a non-archived swimmer with an active plan; edit its existing dates/lifecycle; create a new term for renewal. The existing database operation enforces date overlap and academy constraints.
- Record and correct monthly statuses through the existing operations, including a recorded blank value. Original imported source markers remain distinct from manual entries and missing observations.
- View subscription and monthly-status changes through the existing read-only Admin audit projection.
- Publish or hide a subscription/monthly status through the existing Parent publication operation. Server revalidation includes Parent routes, and the Parent workspace continues to use verified-child-only published projections.
- Show expected monthly term value and status-associated price indicators with explicit scope and warnings. Unknown, recorded blank and missing statuses are counted separately and excluded from payment amount indicators. These figures are not receipts, transactions, cash received, account balances or debts.

Shared Admin loading and route error boundaries, version-conflict notices, save feedback and empty states are retained. The page uses responsive tables with horizontal scrolling at narrow widths and collapses panels/forms for mobile.

## Payment semantics and calculation limits

| Source value | Stored normalized status | UI meaning |
| --- | --- | --- |
| `P` | `paid` | Payé |
| `A` | `pending` | En attente |
| `NP` | `unpaid` | Impayé |
| `-` | `unknown` | Inconnu |
| blank cell | `NULL` | Valeur vide enregistrée |
| no status row | No observation | Aucune observation |

The monthly expected-value indicator sums the saved monthly price snapshots for confirmed terms with a known start date whose date range intersects the selected month. No proration is applied. Status-associated indicators multiply the saved price snapshot by a recorded paid/pending/unpaid status only when the term has known dates covering that month and is not in review; they explicitly do not prove an actual transaction. Missing, unknown and blank observations do not become unpaid amounts. Confirmed terms without a start date are excluded and surfaced in a warning. Raw status counts remain aligned with the Overview even if a historical observation has no usable amount basis.

The schema contains no payment transaction, receipt, cash collection date or balance table. Therefore actual collected revenue, outstanding receivables and financial balances are not available. Subscription archive/delete and reassignment of the plan on an existing term are not supported by the current database operations; terms can be ended, and a renewal is a new term subject to existing overlap constraints.

## Authorization and related workspaces

All reads go through `openAdmin()` and the Admin repository, which validates the authenticated active Admin membership and pins the academy ID on every view read. Writes continue through existing Admin RPC operations with input validation, optimistic versions and RLS. The page does not grant Parent access to the Admin views or academy-level figures. Parent publication still requires an existing verified relationship and remains limited to that parent's published child data. No Parent implementation was changed.

The current overview's monthly status counts continue to use the same database status values. The subscription workspace repeats those counts for its selected period and separately reports missing monthly observations among confirmed terms covering the period.

## Tests and validation

- `npm test`: **PASS — 101 tests**. Added tests cover status/source semantics, selected-period scoping, exclusive subscription dates, filters/pagination, expected and status-associated indicators, unknown/blank/missing exclusions, repository academy scope, Admin-only access, validated create/edit/correction RPC calls, and Parent projection isolation. Existing Academy OS tests also pass.
- `npm run lint`: **PASS**.
- `npm run typecheck`: **PASS**.
- `npm run build`: **PASS** — Next.js 16.4.2 Turbopack compiled the App Router, including the existing `/admin/[[...section]]` route. The existing workspace-root warning remains because a Desktop-level `package-lock.json` is outside this Git repository.
- Docker/Supabase availability: **BLOCKED**. Docker Desktop's Linux engine returned a named-pipe permission error; the Supabase CLI is not installed as a command; local Supabase ports 58321/58322 were closed.
- Database migrations, pgTAP/RLS runtime checks, authenticated browser workflows and responsive screenshots: **NOT RUN** because the local database stack was unavailable. No remote project was used as a substitute.

## Changed files

- `src/features/academy/admin/subscriptions/model.ts` — validated filters, period semantics, status/source labels, pagination and safe amount indicators.
- `src/features/academy/admin/subscriptions/subscriptions.tsx` — subscription directory, profile, catalog, term and monthly-status forms, parent publication, history and explanatory financial scope.
- `src/features/academy/admin/admin.css` — scoped responsive subscription UI styling.
- `src/features/academy/admin/views.tsx` — routes the existing `Subscriptions` export to the feature module and removes the legacy panel.
- `src/features/academy/admin/actions.ts` — preserves selected subscription, period and directory filters after existing mutations.
- `src/features/academy/admin/management.tsx` — allows publication controls to preserve subscription filters and selected profile.
- `src/features/academy/backend/contracts.ts` — typed audit-view row.
- `src/features/academy/backend/repositories.ts` — academy-scoped full-directory, period-observation and subscription-audit reads.
- `tests/admin-subscriptions.test.ts` — subscription/status calculation tests.
- `tests/academy-backend.test.ts` — Admin-scoped repository, operation validation and Parent denial tests.
- `docs/PHASE-6.5-ADMIN-SUBSCRIPTIONS.md` — this implementation report.
- `docs/SHARK-ACADEMY-ROADMAP.md` — Phase 6.5 status.

## Remaining verification and limitations

1. Start Docker Desktop's Linux engine, install/use the approved local Supabase CLI, replay the existing migrations in a disposable local database, and run pgTAP/RLS tests.
2. Configure a synthetic local Admin and Parent, run the authenticated browser smoke workflow, verify create/edit/correct/publish/reload persistence and Parent child boundaries, and capture 320, 390, 768, 1024 and 1440px screenshots under `.local-dev/phase65/`.
3. Actual payment receipts, collected amounts and account balances require an approved schema/business process; this UI intentionally does not claim those figures.
4. Browser-side database operations have not been exercised in this phase because local Supabase was unavailable. No migration, real data, remote database, credentials, OAuth session, deployment, commit or push was changed.

Phase 6.5 stops here pending owner review. Phase 6.6 has not started.
