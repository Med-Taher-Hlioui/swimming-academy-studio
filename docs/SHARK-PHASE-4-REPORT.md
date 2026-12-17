# Shark Aquatics Academy OS — Phase 4 report

Phase 4 adds the local Parent workspace using the same Supabase Auth project and existing guardian, membership, attendance and publication data. The Admin and fictional demo workspaces remain separate.

| Route | Behavior |
| --- | --- |
| `/parent/login` | Password sign-in for a pre-provisioned verified account. The invitation intent allows sign-in before the account has a Parent membership. |
| `/parent/auth/callback` | Exchanges an Auth PKCE code using the scoped verifier cookie and allows only fixed internal destinations. Invalid and unverifiable codes return a generic error. |
| `/parent/invite` | Verified account submits an Admin-issued token by POST. No raw token appears in the URL. |
| `/parent`, `/parent/children/[id]` | Select an authorized academy and linked child; see current groups, upcoming sessions, recent attendance, published subscription and monthly statuses, relevant documents, and published progress notes. |
| `/admin/invitations` | Authorized Admin attests independent verification, selects child and cutoff, and receives the one-time 72-hour token for secure manual handoff. This does not create an Auth user or send email. |

## Security and visibility

Parent and Admin use the same SSR client factory and publishable API key, with separate HTTP-only, path-scoped local cookies. The proxy refreshes sessions and marks protected responses private and no-store. The portal checks the verified Auth account and active Parent role for the chosen academy, then resolves that membership's unrevoked guardian links before selecting a child. The sign-out action invalidates the local Auth session and clears the Parent cookie family. Server-side Auth errors and token rejection do not reveal recipient or account details.

The additive migration `20261112230845_parent_portal.sql` adds a Parent-only acceptance wrapper over the original audited invitation RPC and a security-invoker activity projection. The original operation retains SHA-256 token storage, 72-hour expiry, active issuing Admin, verified recipient email, tenant lock, single-use transition and verified guardian link creation. Contact names or phones never grant access. The activity RPC also checks the child and history cutoff explicitly, so another role on the same account does not expand the Parent portal's view. It returns only scheduled/open upcoming sessions, actual authorized attendance, and undeleted published notes whose creation and publication dates meet the cutoff; linked note sessions must also meet it. Direct Parent note RLS now applies the same historical rule. Revocation is checked against live rows, not cached UI state.

Financial and document views use the existing published projections and have no mutation controls. Published prices use the historical TND snapshot. Month labels use recorded year and month, including June–November 2026 when present; a blank is distinct from explicit unknown. These statuses establish no payment dates, collections or balances. The portal shows only Certificat and Extrait and does not handle files. Birth dates, raw markers, internal notes, guardian contact details, import metadata and other families are excluded.

## Local setup

1. Start an isolated local Supabase stack with the seven migrations and no real seed. Set `SHARK_LOCAL_PARENT=1`, `SHARK_LOCAL_SUPABASE_URL` to the loopback API and `SHARK_LOCAL_SUPABASE_PUBLISHABLE_KEY` to the local publishable key. To use the Admin invitation form, also set `SHARK_LOCAL_ADMIN=1` and `SHARK_LOCAL_ACADEMY_ID` to the intended local academy UUID.
2. Use only pre-provisioned verified synthetic accounts. For the browser harness, `node scripts/parent-fixtures.mjs <disposable-container>` creates fixtures in a stack named `supabase_db_shark-p4-<10 hex characters>`. Pass the local fixture secret only to that command as `SHARK_SMOKE_SECRET`; remove it before starting the app. Its JSON output is synthetic fixture IDs and a cutoff; pass it to the smoke runner as `SHARK_PARENT_FIXTURES`.
3. Build locally and run Next bound to `127.0.0.1`. The browser smoke defaults to port 3194; run `node scripts/parent-browser-smoke.mjs` against that production server. To try manually, issue an invitation at `/admin/invitations`, sign in at `/parent/login?intent=invite` as the verified recipient, then paste the token. Do not share tokens in logs or screenshots.

## Verification

- All seven migrations replayed in a disposable local Supabase stack. 140 pgTAP assertions passed: 117 baseline and 23 new. The new suite covers expiration, replay, wrong recipient, invitation role, direct note RLS, historical visibility, dual roles, child and tenant scope, financial mutation denial and revocation.
- 66 application and backend tests and five synthetic importer tests passed. Standalone TypeScript, lint and the production build passed.
- Production browser smoke exited successfully: anonymous and non-Parent denial, invalid PKCE callback, Admin token issuance, wrong-recipient and replay denial, verified acceptance, multiple children and academies, cross-child and cross-tenant denial, visible attendance and published records, hidden historical and internal information, logout and expired-session denial.

## Remaining gaps

Production account provisioning, email delivery, HTTPS cookie configuration and deployment are outside this local phase. The portal does not send Auth emails or provision users. Browser coverage uses local password sign-in and tests rejection of an invalid PKCE callback; successful external email/SSO callback delivery was not exercised. The activity view shows the latest 50 attendance entries and notes and next 20 sessions per child; it does not paginate older authorized records. No real workbook, real identity, workbook apply, Coach workspace, remote change, deployment, commit or push.

## Exact Phase 5 real-data migration preparation prompt

> Implement Phase 5 preparation for Shark Aquatics Academy OS in `C:/Users/ASUS/Desktop/swimming-academy-studio` only after approval. Read the SHARK roadmap, architecture, mapping, import plan, schema extensions, and Phase 2–4 reports. Preserve existing uncommitted work and all Admin, Parent and demo flows.
>
> Prepare the migration runbook and approval evidence. Validate the approved June–November 2026 mapping, stable identities, explicit skill levels, selected subscriptions and historical prices, guardian contact review, document markers and monthly provenance. Treat blanks and explicit unknown separately. Never create Auth accounts or verified guardian links from workbook data, and never infer transactions, collections or balances. Keep any authorized workbook private and excluded from Git; use synthetic workbooks for automated tests and shared outputs.
>
> Implement and rehearse a single atomic, academy-scoped apply on an isolated local database using synthetic data. Bind it to an Admin-approved manifest, preview and selection digests, billing year and row versions; enforce idempotent receipts, concurrency protection, conflict quarantine and audit. Rehearse backup and restore and guarded compensation that refuses to overwrite later edits. Add reconciliation totals and an acceptance checklist covering tenant isolation, publication, revocation, raw-value redaction and rollback. Run the complete SQL, application, importer, TypeScript, lint, build and browser suites and document results.
>
> Stop with the runbook, redacted evidence and explicit go/no-go criteria. Do not import a real workbook, provision real accounts, change remote infrastructure, deploy, commit or push without separate approval. No Coach workspace work.
