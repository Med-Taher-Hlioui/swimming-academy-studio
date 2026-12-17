# Phase 6.4 — Admin Groups

## Scope and implementation

The legacy Groups panel has been replaced in the existing `/admin/groups` route with a French, responsive directory and selected-group workspace. It continues to use `adminPage`, the authorized Admin repository, academy-filtered reads, existing Server Actions and the existing versioned PostgreSQL operations. There is no second CRUD store and no migration was added or changed.

The directory supports academy-scoped name search, level and archive-state filters, exact-count pagination in 25-row pages, current coach names, date-effective swimmer counts, capacity and archive state. A selected profile supports create/edit, reversible archive/restore, swimmer roster, coach assignment and roster history, group assignment history, weekly recurrence rules already represented by `schedule_rules`, and dated session links to Attendance. Missing roster, coach, rule and session data has an explicit empty state. Admin route loading/error boundaries and save feedback are reused.

Swimmer assignments continue to use `academy_transfer_swimmer`; ending an allocation preserves the dated history. Coaches continue to be related through dated `group_coaches` rows and the group roster; no direct swimmer/coach relation was added. Assignments affect existing Swimmer and Coach views because those screens read the same authorized group relations and are revalidated after a mutation. The database remains authoritative for level, capacity, date exclusions, optimistic row versions, academy boundaries and role access.

Recurring schedules use the existing `academy_schedule_rule` and `academy_end_schedule_rule` operations and the academy timezone. They are displayed as weekday rules and explicitly do not create sessions by themselves. Existing dated sessions link to Attendance; generated and manual session behavior remains on its current service.

## Archive behavior and limits

The UI requires explicit confirmation and blocks an archive preflight when dated swimmer/coach assignments, active rules or future non-cancelled sessions remain. It reads all pages before that preflight rather than treating a first page as the complete relationship set. The existing group-save RPC independently rejects active swimmer allocations. Because the existing RPC does not atomically check coach assignments, recurring rules and sessions, the UI preflight is not a database transaction: simultaneous Admin mutations may race. If the database rejects a concurrent/invalid write, the action returns an error and the page reloads authoritative state. A future schema change could move all archive blockers into one database RPC, but no schema change is in scope for this phase.

The existing schedule-rule ending operation only shortens a rule to a date after its effective start. A future-dated rule therefore cannot be ended before it starts with the current schema/API; archive remains blocked until it can be ended. Likewise, a future dated coach assignment cannot be cancelled before its effective start through the current end-assignment operation. No cancellation shortcut or direct table write was invented.

The schema supports no group age/category field. The page shows only the persisted level and does not infer age bands. The free-text `schedule_label` is presented as descriptive information; actual recurring schedule details come only from `schedule_rules`.

## Security and data handling

- All listed and related records are read through the configured authenticated Admin SSR client with the academy ID pinned by repository scope and RLS.
- Mutations continue through existing Admin-authorized RPCs. New schedule calls use the existing versioned schedule API and are not direct browser-to-table writes.
- Parent routes, Parent queries, invitations, publishing boundaries and role claims were not changed.
- Tests use fixed synthetic IDs/data only. No private workbook, real swimmer or real contact data was accessed.
- No database migrations, remote Supabase resources, OAuth sessions, credentials, deployments, Git commits or pushes were changed.

## Files changed for Phase 6.4

- `src/app/admin/[[...section]]/page.tsx` — routes Groups to the new feature export.
- `src/features/academy/admin/views.tsx` — exports the new Groups page.
- `src/features/academy/admin/groups/groups.tsx` — French directory, group profile, dated assignments, schedule rules and session links.
- `src/features/academy/admin/groups/model.ts` — bounded filters, pagination and dated roster/history helpers.
- `src/features/academy/admin/admin.css` — scoped responsive Groups styles.
- `src/features/academy/admin/actions.ts` — preserves group directory filters and routes the existing schedule-rule operations; explicit archive confirmation and archive readiness check.
- `src/features/academy/admin/management.tsx` — optional French/filter preservation fields on reused assignment forms.
- `src/features/academy/admin/operations.tsx` — removes the now-unrouted legacy Groups component; Attendance and Import Review remain.
- `src/features/academy/admin/ui.tsx` — archive-blocker notice.
- `src/features/academy/backend/contracts.ts` — typed recurring schedule-rule row.
- `src/features/academy/backend/repositories.ts` — typed group/schedule operations and complete-page archive readiness reads.
- `src/features/academy/backend/validation.ts` — typed archive blocker error code.
- `tests/admin-groups.test.ts` — filter/pagination, temporal roster, capacity count and history-state tests.
- `tests/academy-backend.test.ts` — scoped group CRUD/transfer/schedule validation and Admin-only checks.
- `scripts/admin-groups-smoke.mjs` — local-only synthetic browser workflow, persistence checks and 320/390/768/1024/1440px screenshot capture.
- `docs/SHARK-ACADEMY-ROADMAP.md` — phase status update.

## Validation results

- `npm test`: **PASS — 94 tests**, including group filter/history/capacity calculations, group and schedule repository validation, tenant-scoped authorization tests and existing Academy OS regression coverage.
- `npm run typecheck`: **PASS** on the final application source.
- `npm run lint`: **PASS**, no warnings on the final source tree.
- `npm run build`: **PASS** on Next.js 16.4.2 Turbopack; all App Router routes compile and generate successfully. Next emitted its existing workspace-root warning because a parent Desktop `package-lock.json` sits outside this repository.
- `node --check scripts/admin-groups-smoke.mjs` and `node --check .local-dev/phase64-run-all.mjs`: **PASS**.
- `git diff --check`: **PASS**; Git printed only existing LF/CRLF normalization warnings.
- Local Docker/Supabase availability: **BLOCKED**. `docker info` could not reach the Docker Desktop Linux engine (named-pipe permission error), `supabase` CLI was not available as a command, and local Supabase API/PostgreSQL ports 58321/58322 were closed.
- Database/pgTAP/RLS runtime validation: **NOT RUN**. No hosted project was used as a substitute.
- Browser workflows and screenshots: **NOT RUN / NOT GENERATED** because the local authenticated database stack was unavailable. Run `node .local-dev/phase64-run-all.mjs` when it is available; it uses a loopback-only backend and synthetic Admin fixture, and writes screenshots to ignored `.local-dev/phase64/`.

## Run the local preview

After the approved local Supabase test stack and synthetic Admin fixture are available, start the local app and run:

```powershell
node .local-dev\phase64-run-all.mjs
```

The runner uses only the local synthetic Supabase target and Admin fixture, starts the local production build on port 3198, and writes screenshots into ignored `.local-dev/phase64/`. Do not use real children's records in the local review.

## Remaining verification and limitations

1. Run a clean local Supabase migration replay and pgTAP suite when Docker Desktop's Linux engine is available; specifically verify schedule-rule RPC grants, role isolation, cross-academy access and archive relationships.
2. Run the browser workflow above for actual database persistence, duplicate/conflicting dated assignments, archive/restore and the five responsive viewports; review generated screenshots.
3. Consider an additive, separately approved database change for atomic group archive checks covering swimmer/coach assignments, schedule rules and future sessions. This phase's preflight does not eliminate concurrent mutation races.
4. The current schema has no age/category field, file storage is out of scope, and a Coach workspace is still not implemented.
