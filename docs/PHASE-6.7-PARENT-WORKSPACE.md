# Phase 6.7 — Parent Workspace

## Result

Implemented a French, responsive Parent workspace using the existing authenticated SSR client, `parentWorkspace` authorization, verified guardian-child repository, and published-data RPCs. Child IDs continue to be resolved against the authenticated parent’s verified-child list before child-specific records are loaded. A forged or foreign child ID remains a not-found response.

The new navigation covers Accueil, Mes enfants, Planning, Présences, Abonnements and Notifications. Child switching preserves academy context. The parent layout now uses the established Geist font and a navy/aqua visual system with desktop sidebar, mobile horizontal navigation, keyboard focus treatment, skip link, loading labels and a French error boundary. Login and invitation screens use French labels.

## Implemented views

- **Accueil:** linked children, current active group, next actual dated session, marked attendance rate for the selected month, active published subscription indicator, recent attendance, published notes and the existing published document-status summary.
- **Mes enfants:** low-detail child profile, current group, actual upcoming dated sessions, coach names only from authorized session coach snapshots, and a monthly attendance summary.
- **Planning:** upcoming dated sessions separately from effective recurring rules. The interface says explicitly that a recurring rule is not confirmation of a dated session.
- **Présences:** individual roster-backed history with present, absent, excused and unmarked states. The rate is present divided by recorded marks (present + absent + excused); unmarked rows are shown separately and excluded from the denominator, matching Admin attendance logic.
- **Abonnements:** only the existing published subscription and monthly-observation projections. Paid, pending, unpaid, unknown, a recorded blank, and no published observation remain distinct. No cash, debt or balance totals are shown.
- **Notifications:** honest empty state. No notification delivery or persistence architecture exists, so the UI does not create pretend notifications.

## Security and data boundaries

- All workspace reads run server-side through the authenticated local Parent Supabase client; no service-role credentials or frontend-only filtering were introduced.
- Current groups and effective schedule rules are explicitly scoped by academy and selected verified swimmer; RLS remains an additional enforcement layer.
- Session, coach snapshot and attendance reads are explicitly scoped by academy and swimmer, with active roster rows only. Existing RLS limits sessions and attendance to the verified Parent relationship and approved history window.
- Subscription and monthly status views continue to use the published Parent RPCs. Parent-only data does not query Admin plan catalogs or Admin payment history.
- No schema/migration, account, session, OAuth, remote database, deployment, commit or push changes were made.

## Known data/API limitations

1. The current Parent publication RPC does not include a subscription plan label. The page displays published amount and dates and states that the plan name is not included; it does not query the Admin-only plan catalog.
2. Parent RLS does not permit reading current group-to-coach assignments. Coach names are shown only when present in an authorized actual session snapshot. The UI does not infer a current group coach.
3. No notifications persistence or delivery model exists; the notification page remains an explanatory empty state.
4. A compact published document-status summary remains on Home to preserve the previous portal behavior. Documents navigation, download, upload and document management remain Phase 6.8; no document file surface was introduced.
5. Date-bounded session visibility and all RLS behavior still need execution against the local database and an authenticated browser once local Docker/Supabase services are available.

## Changed files

- `src/app/parent/page.tsx` — section, period and child query handling.
- `src/app/parent/children/[id]/page.tsx` — section/period query handling while retaining the existing verified-child server gate.
- `src/app/parent/layout.tsx` — Geist, French locale scope and Parent styles; noindex metadata remains.
- `src/app/parent/login/page.tsx` and `src/app/parent/invite/page.tsx` — French labels and copy.
- `src/app/parent/error.tsx` — Parent route error/retry state.
- `src/features/academy/parent/access.ts` — authorized Parent-scoped reads for effective group links, schedule rules and session roster details.
- `src/features/academy/parent/dashboard.tsx` — redesigned workspace views using existing services and authorized projections.
- `src/features/academy/parent/ui.tsx` — reusable responsive Parent shell, navigation, section and notices.
- `src/features/academy/parent/model.ts` — section parsing, period handling, attendance summary and payment status distinctions.
- `src/features/academy/parent/parent.css` — Parent-only Geist/navy/aqua design and responsive states.
- `tests/parent-workspace.test.ts` — synthetic tests for sections, periods, attendance denominators and payment distinctions.
- `docs/PHASE-6.7-PARENT-WORKSPACE.md` — this report.
- `docs/SHARK-ACADEMY-ROADMAP.md` — Phase 6.7 status update.

## Validation

- `npm test`: **PASS — 112 tests, 0 failures**.
- `npm run typecheck`: **PASS**.
- `npm run lint`: **PASS — no warnings or errors**.
- `npm run build`: **PASS — Next.js 16.4.2 Turbopack production build**. Existing warning remains that a Desktop-level `package-lock.json` is outside the repository root.
- `docker info`: **UNAVAILABLE** — Docker CLI exists, but connection to the Docker Desktop Linux engine pipe is denied.
- `supabase --version`: **UNAVAILABLE** — Supabase CLI is not installed/available in PATH.
- Authenticated browser flows, responsive viewport checks, local database replay and pgTAP/RLS probes: **NOT RUN** because the local Docker/Supabase stack is unavailable. No screenshots were generated; `.local-dev/phase67/` is ignored/private and a screenshot without an authenticated synthetic Parent session would not validate the workspace.
- No remote Supabase project or hosted deployment was accessed.

Phase 6.7 is complete locally and stops for owner review. Phase 6.8 has not started.

## Phase 6.7.1 focused verification follow-up

The focused follow-up found and fixed the shared English `ACADEMY WORKSPACE` eyebrow appearing on French Parent pages; Parent-scoped styling now hides it. The Parent browser title metadata is also French. No authorization/data flow defect was confirmed from static review. Runtime Docker/Supabase, pgTAP/RLS, authenticated browser and responsive viewport checks remain unverified. See [PHASE-6.7.1-VERIFICATION.md](PHASE-6.7.1-VERIFICATION.md).
