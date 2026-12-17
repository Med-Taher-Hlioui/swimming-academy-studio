# Phase 6.3 — Admin Coaches

**Status: implemented locally; browser/database validation is blocked by the unavailable local Supabase stack.**

This slice replaces the legacy Coaches panel with a French Admin workspace while retaining the existing App Router, `adminPage` authorization boundary, repository/service layer, Server Actions, Supabase operations and dated relationship model. It does not add a second CRUD or persistence architecture.

## What works in the implementation

- Academy-scoped coach directory backed by exact-count Supabase reads, with 25-row pagination, name search, current/archived/all filters, and linked/unlinked membership filters. Search is limited to coach names because there are no coach contact fields in the current schema.
- Record creation and editing through the existing `academy_save_coach` operation. Names are required and bounded by the existing backend validator. A repeated normalized name is flagged for review, not blocked: the database has no unique coach-name constraint and names are not reliable identity keys.
- Reversible archive and restore through the existing operation, with an explicit confirmation checkbox before archive. The existing database operation retains records and history and rejects archiving a coach attached to upcoming non-cancelled sessions.
- A profile showing the coach record, account-membership state, current groups, current rosters, group links, and dated assignment history.
- Coach-to-group assignment creation and assignment ending use the existing versioned operations. Changing an assignment is represented as ending the prior dated row and adding a replacement row; no direct swimmer-to-coach record is introduced. Database date/exclusion constraints remain authoritative for invalid or overlapping assignments.
- Current swimmer counts are derived from active dated swimmer-to-group rows in the coach’s current groups. Group and swimmer links point to the existing Admin views. Successful Server Actions revalidate the Admin and Parent layouts and reload data from Supabase.
- Responsive French UI, explicit empty states, query-filter preservation after mutations, shared retryable Admin failure boundary, save pending state, and semantic status styling.
- An automated Edge/Chrome smoke workflow has been added for coach create/edit/reload, group and swimmer relationship updates, assignment conflicts/ending/history, archive/restore, filters, empty results, pagination clamping, and 320/390/768/1024/1440px screenshots. It requires the local synthetic Supabase stack and test Admin fixture.

## Schema and authorization findings

- `coaches` stores `display_name`, optional `membership_id`, archive timestamp and row version. It does **not** store coach phone, email, biography or qualifications; the UI does not invent them.
- `academy_memberships` is academy scoped and RLS permits Admin reads. The directory reads only the coach membership ID and status. It shows “no account associated”, “active membership”, “revoked membership” or “association unavailable”. An active membership is not evidence that the coach can currently sign in; no credential is shown or generated.
- No Admin UI flow provisions an Auth user, sends an invitation or links a newly created user to a Coach membership. Account provisioning remains out of scope and requires a separate secure workflow.
- Dated group assignments are the only coach/swimmer relationship. Current rosters are derived through `group_coaches` → `groups` ← `group_swimmers`; session coach snapshots and attendance history remain unchanged.
- Reads use the authenticated Admin SSR client and explicit academy filters. Writes use existing RPCs that require Admin authorization, academy scoping and row-version checks. Parent/Coach role changes are not introduced.
- No migration, RLS policy, credential, remote project, commit, push or deployment was changed.

## Changed and added files in this phase

- `src/app/admin/[[...section]]/page.tsx` — route dispatcher now uses the dedicated Coach feature.
- `src/features/academy/admin/views.tsx` — exports the Coach feature through the existing view boundary.
- `src/features/academy/admin/coaches/coaches.tsx` — directory, profile, rosters, assignments and forms.
- `src/features/academy/admin/coaches/model.ts` — typed query normalization and dated roster/account display helpers.
- `src/features/academy/admin/admin.css` — responsive Coach workspace styling.
- `src/features/academy/admin/reads.ts` — academy-scoped, paginated Coach search and membership-state reads.
- `src/features/academy/admin/actions.ts` — preserves Coach directory state after mutations and requires explicit archive confirmation.
- `src/features/academy/admin/management.tsx` — existing assignment forms now support French labels and return-filter preservation.
- `src/features/academy/admin/ui.tsx` — French conflict feedback and configurable checkbox value.
- `src/features/academy/backend/contracts.ts` — typed Coach membership read model.
- `src/features/academy/backend/repositories.ts` — Admin-only scoped coach detail and membership reads.
- `tests/admin-coaches.test.ts` — query, pagination, account-state and roster derivation tests.
- `tests/academy-backend.test.ts` — academy-scoped Coach detail/account read coverage.
- `scripts/admin-coaches-smoke.mjs` — local synthetic browser workflow and screenshot capture.

Other already-modified files shown by Git belong to previous phases and were preserved.

## Validation results

- `npm test`: **PASS — 88 tests**, including Coach query/account/roster tests, Admin-only repository access, existing authorization, attendance, Parent privacy and synthetic workspace tests.
- `npm run typecheck`: **PASS**.
- `npm run lint`: **PASS**, no errors or warnings after cleanup.
- `npm run build`: **PASS** with Next.js 16.4.2 Turbopack; all routes compiled and generated.
- Browser Coach workflows and screenshots: **NOT RUN / NOT GENERATED**. The local synthetic API (`127.0.0.1:58321`) and PostgreSQL (`127.0.0.1:58322`) ports are unreachable, so no local Admin session can authenticate. The script is ready for execution when that local stack is available.
- PostgreSQL/pgTAP RLS and tenant-isolation suite: **NOT RUN**. `docker info` reports the Docker Desktop Linux engine pipe is unavailable. No remote Supabase project was contacted as a fallback.
- Existing application unit tests continue to cover Admin role gating, academy-scoped repository calls and Parent projections. They do not replace database-backed RLS tests.

## Remaining limitations

1. No contact fields or Coach account provisioning/invitation flow exists in the current Admin UI/schema contract.
2. Assignment edits use end-and-replace because the existing Admin interface exposes versioned assignment ending and creation, not an in-place edit operation.
3. Browser persistence, visual review screenshots, live database validation and RLS/tenant-isolation execution remain pending until the local synthetic Supabase stack is available.
4. The directory derives current group/swimmer counts from complete related reads. This is correct for the present scale, but should be replaced with an appropriately scoped aggregate/read model before very large academies.

## Local browser validation when Supabase is available

Build the application first, start the existing synthetic local Supabase stack and then run:

```powershell
node .local-dev/phase63/run-all.mjs
```

The private wrapper uses ignored `.local-dev` configuration, forces the backend URL to the local synthetic API, starts the current production build, supplies only the synthetic Admin fixture to the browser script, and stops the server when the workflow finishes. The smoke script writes screenshots to ignored `.local-dev/phase63/`.
