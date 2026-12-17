# Phase 6.7.3 — Stabilize and verify phases 6.1–6.7

Date: 12 December 2026. Local only: disposable Supabase stack, synthetic `@example.test` data. No remote Supabase, real data, commits, pushes or deployments. `.env.local` was not read or changed; local settings were passed as PowerShell session variables.

## Result

| Step | Result |
| --- | --- |
| 1. Next.js 16.4.6 pin and audit | **Pass** |
| 2. Local Supabase, migrations, pgTAP | **Pass** — 307/307 assertions in 4 files |
| 3a. Admin browser checks (375 px, 1280 px) | **Pass**, with French-copy findings |
| 3b. Parent browser checks (375 px, 1280 px) | **Pass after fix** — see "Parent fix" below |
| 4a. Anonymous access to `/admin` and `/parent` | **Pass** — redirected to the login pages |
| 4b. Cross-tenant isolation (Admin) | **Pass** |
| 4c. Parent can't see another family's child | **Pass** — unlinked child and other-academy child return 404 |
| Unit tests, lint, typecheck, build | **Pass** after the fix — 112/112 tests, lint clean, typecheck clean, production build with all routes |

**Phase 6.7.3 is complete.** Every check passes, including the final re-run of tests, lint, typecheck and build with the Parent fix.

## 1. Dependencies

- `package.json` pins `next` and `eslint-config-next` to `16.4.6` (previously 16.4.2). `supabase` stays at `3.1.0`.
- The upgrade was first validated in a separate worktree from `HEAD` (`chore/next-16.4.6`): 74 committed tests, lint, typecheck, build and `next dev` passed.
- In the main checkout, the lockfile was updated with `npm install --package-lock-only` and `npm audit fix` (no `--force`). Originals are in `.phase-6.7.3-backup/`.
- `npm audit`: **0 vulnerabilities** (before: 1 critical `cross-spawn`, 8 moderate including `next`, `minimatch`, `@typescript-eslint/*`).
- Reason: Next.js 16.4.2 lacked the November 2026 security fixes released in 16.4.5; this app uses `cacheComponents: true`, which one of those advisories affects.

## 2. Database

- Docker Desktop engine reachable (`docker info` shows a Server section; WSL 2 default distribution `docker-desktop`). The earlier `E_ACCESSDENIED` came from the previous sandboxed shell, not from Windows.
- `npx supabase --version` → 3.1.0. `npx supabase start` → stack running on 127.0.0.1 (API 54321, DB 54322).
- `npx supabase test db` → `academy_security`, `parent_portal`, `rpc_hardening`, `shark_extensions`: **Files=4, Tests=307, PASS**.
- Note: the stack was already running, so migrations were not replayed from empty in this phase. A clean replay is `npx supabase db reset` (local only, wipes local data).

## 3. Browser checks

Fixtures: `scripts/phase673-fixtures.mjs` (new). It creates, per run, an Admin, a Parent linked to two children (Lina, Adam), an unlinked child in the same academy, and a second academy with its own child. It publishes one note and keeps one internal note for Lina.

### Admin

| Section | Loads | 375 px | 1280 px | Notes |
| --- | --- | --- | --- | --- |
| Vue d'ensemble `/admin/dashboard` | Yes | No overflow | No overflow | Counts match fixtures: 3 swimmers, 1 group, 3 sessions, attendance 2 present / 2 absent / 5 unmarked |
| Nageurs `/admin/swimmers` | Yes | No overflow | No overflow | 3 swimmers; Lina's page shows internal and published notes with publish controls |
| Entraîneurs `/admin/coaches` | Yes | No overflow | No overflow | 1 coach, 1 group, 3 swimmers |
| Groupes `/admin/groups` | Yes | No overflow | No overflow | Eyebrow label in English |
| Abonnements `/admin/subscriptions` | Yes | No overflow | No overflow | 60,000 TND, 1 paid |
| Présences `/admin/attendance` | Yes | No overflow | No overflow | Monthly rate 50 %; eyebrow label in English |
| Invitations parents `/admin/invitations` | Yes | No overflow | No overflow | Page in English |
| Suivi des imports `/admin/registrations` | Yes | No overflow | No overflow | Page in English; 1 open review batch |

### Parent

| Check | 375 px | 1280 px | Result |
| --- | --- | --- | --- |
| Sign-in `/parent/login` (French) | No overflow | — | Pass |
| Home `/parent` (Lina) | No overflow | No overflow | Pass: group, next session 14 Dec, attendance 50 % (present 11 Dec, absent 2 Dec), published note, paid status, certificate received |
| Child switching to Adam `/parent/children/<id>` | No overflow | No overflow | Pass: his own note and attendance (100 %); no subscription or document published |
| Published vs internal notes | — | — | Pass: only the published note appears; the internal note on Lina never shows |
| Unlinked child in the same academy | — | — | Pass: 404 |
| Child from another academy | — | — | Pass: 404 |

On mobile, the Parent top menu scrolls sideways inside its own bar; the page itself does not.

### Parent fix

- Symptom: after sign-in, `/parent` and `/parent/children/<id>` showed "Le portail est temporairement indisponible"; the server log showed `AcademyError: unavailable`.
- Diagnosis: `scripts/phase673-parent-diagnose.sql` ran every Parent read directly in the database as the synthetic parent, and all of them succeeded. So access rules were fine, and the error came from the app's API query.
- Cause: `src/features/academy/parent/access.ts` requested `attendance(...)` nested inside `sessions`. `attendance` has a foreign key to `session_roster`, not to `sessions`, so the database API (PostgREST) has no relationship to follow and rejects the query. `controlled()` turns that into `unavailable`. The Admin attendance read already nests `attendance` under `session_roster`, which is why Admin worked.
- Fix: nest `attendance(status,row_version)` on the `session_roster` row, then move it under `sessions` in code, so `ParentSessionRecord`, the dashboard and the tests keep the same shape. 5 lines added, 2 removed; line endings preserved; the original is in `.phase-6.7.3-backup/parent-access.ts`.
- Why the earlier phases missed it: the Phase 6.7 unit tests use in-memory fixtures with that shape, and runtime database checks were blocked until now.

### Access

- Signed out, `/admin` → `/admin/login`; `/parent/children/<id>` → `/parent/login`.
- As Admin, the other academy's swimmer ID in `/admin/swimmers?swimmer=<id>` shows nothing from that academy.

## Screenshots viewed

Captured in the in-app browser during the session, not saved to disk:
- Admin Vue d'ensemble at 375 px.
- Admin Présences at 1280 px.

## Open issues

1. **Fixed in this phase:** Parent workspace query (see "Parent fix"). Recommended follow-up: an integration test that runs the Parent queries against the local stack, so shape errors like this one fail in tests.
2. **English copy in French workspaces:** Admin login page, Invitations page, Import review page, the "ACADEMY WORKSPACE" eyebrow on Groupes, Présences and the Parent home page, and the shared "Page not found" page.
6. **Untranslated level:** the Parent workspace shows the raw value `beginner` instead of "Débutant".
3. **React warning:** "You provided a `value` prop to a form field without an `onChange` handler" on some Admin forms (server and browser logs).
4. **Turbopack root warning:** a stray `C:\Users\ASUS\Desktop\package-lock.json` outside the repository. Harmless; remove it or set `turbopack.root`.
5. **Supabase CLI 3.6.0 available** (pinned 3.1.0). No change made.

## Files changed in this phase

- `package.json`, `package-lock.json` (Next.js 16.4.6, audit fixes)
- `scripts/phase673-fixtures.mjs` (new)
- `scripts/phase673-parent-diagnose.sql` (new)
- `src/features/academy/parent/access.ts` (Parent attendance query fix)
- `docs/PHASE-6.7.3-VERIFICATION.md` (new)
- `docs/SHARK-ACADEMY-ROADMAP.md` (progress line)
- `.phase-6.7.3-backup/` (copies of the original `package.json`, `package-lock.json` and `parent/access.ts`)
