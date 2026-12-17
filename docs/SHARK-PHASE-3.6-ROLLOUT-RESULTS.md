# Phase 3.6 — Development Preview rollout results

Validated 13 November 2026. This records the completed rollout and supersedes the earlier planning-only status in SHARK-PHASE-3.6-ROLLOUT.md.

## Working deployment

- Preview: https://swimming-academy-studio-preview-9dmoytgyy-mohamed-tahar-hlioui.vercel.app
- Vercel project: swimming-academy-studio-preview, prj_xbA4UvA1UjSMrIvhQYcOb4pdjkCV, scope mohamed-tahar-hlioui.
- Deployment: dpl_7ijwT5qYmeeDMRpdBfdQ2k7rQFF2, READY, Preview environment; not promoted to production.
- Source: Med-Taher-Hlioui/swimming-academy-studio, preview/academy-dev, 3b1038a855f3ed4f8b43703f625bd2f749f25e75.
- Vercel Authentication enabled before deployment. Anonymous root, Admin and Parent requests redirected to Vercel authentication. The temporary CLI testing bypass was revoked; zero automation bypasses remain.
- Test access instructions are in an ignored local private file, restricted to the current Windows user. Credentials are not included in this report or Git.

## Database target and recovery

Only academy-os-dev (dzepxtynubzhwmcezvvp), eu-west-1, was changed. The official IPv4-compatible Session Pooler on port 5432 resolved DbConfigIpv6Error. Supabase CLI 3.1.0 was explicitly linked to this project; no Transaction Pooler was used for migrations.

Read-only history initially showed no migrations. The dry run showed exactly seven approved migrations. All seven then applied successfully, and history matched:

1. 20261112001125_academy_tables.sql
2. 20261112001131_academy_integrity.sql
3. 20261112001137_academy_security.sql
4. 20261112001143_academy_operations.sql
5. 20261112001200_shark_extension_tables.sql
6. 20261112001201_shark_extension_operations.sql
7. 20261112230845_parent_portal.sql

The pre-change public-schema logical backup was encrypted with Windows DPAPI and restored into a disposable local database. Docker-based dump DNS failed, so native PostgreSQL 17 pg_dump was used with protected process environment credentials. The official CLI filter for platform-owned default privileges was applied to the local restore copy. This is a tested application-schema recovery artifact, not a complete managed-platform/Auth/PITR backup. No remote reset or history repair occurred.

## Synthetic records

Four verified synthetic Auth identities were created: Admin, Parent A, Parent B and an outsider without memberships. The seed intentionally consumes three account IDs; the fourth is excluded to test denied access. Twenty-one seed-related function signatures and their grants/search paths were verified before executing the transactional seed.

Main academy counts: 8 fictional swimmers, 3 groups, 3 coaches, 8 subscriptions, 48 monthly observations, 9 dated sessions, 15 attendance marks, 16 document observations, 8 contacts, 16 notes and 3 verified guardian relationships. A second synthetic academy contains an unrelated swimmer for tenant-isolation checks. No real workbook or real children were imported.

## Verification

| Check | Result |
| --- | --- |
| Clean GitHub CI installation | Pass after optional-dependency lock metadata repair |
| npm test | 68 passing application tests |
| Python importer tests | 5 passing |
| npm run lint | Pass |
| npm run typecheck | Pass |
| npm run build | Pass: default Turbopack on Linux CI and Vercel; no Webpack override |
| Local database security suite | 140 passing pgTAP assertions before rollout |
| Hosted security catalog | All application tables protected; no unintended anonymous academy-routine execution |
| Hosted Auth/RLS | Admin sees 8 swimmers; Parent A 2; Parent B 1; outsider 0; cross-academy queries empty; Parent writes denied |
| Hosted Parent visibility | Published data shown; internal notes and unpublished months hidden; unknown and NULL retained distinctly |
| Hosted browser authentication | Admin pages, Parent denial from Admin, both family views, outsider denial, Secure/HttpOnly scoped cookies and logout pass |
| Hosted public/demo browser suite | Pass: trial requests, registration guidance, carousel, guided tour, drafts/calendar, reset, map fallback and custom 404 |
| Responsive browser suite | Pass at 320, 360, 390, 430, 768, 1024, 1280 and 1440 pixels |
| Publication/media | Neutral placeholders; uncleared photograph/video URLs unavailable; no misleading unavailable-video controls |
| Production dependency audit | Zero production vulnerabilities; seven moderate development-toolchain advisories remain |

Browser evidence is retained locally under the isolated deployment checkout's .browser-test directory. Test harness fixes wait for completed logout and tolerate canceled browser interceptions. A transient network connection timeout was retried; application assertions were retained. The full final browser suite exited successfully.

## Publication and environment changes

The initial commit 3ded562 contains only the reviewed 128-path source inventory, verified against exact paths and blob IDs. Follow-up 3b1038a repairs package-lock.json optional WASM metadata needed by clean npm ci; existing package versions and root dependencies were preserved. CI run 43345135493 passed on the deployed SHA.

Four sensitive, Preview-only variables are scoped to preview/academy-dev: SHARK_PREVIEW_ENABLED, SHARK_PREVIEW_SUPABASE_URL, SHARK_PREVIEW_SUPABASE_PUBLISHABLE_KEY and SHARK_PREVIEW_ACADEMY_ID. No operator/service-role credential or database password was added to Vercel.

Automatic approval review rejected an unnecessary request to set autoExposeSystemEnvs. The request was not applied. A narrower settings update succeeded, and the already-enabled platform default supplied the required Vercel metadata without that mutation.

Git deployment creation remains disabled; this rollout used an explicitly targeted Git-source Preview deployment. Future updates require a deliberate deployment of the approved branch. The branch/environment build guard rejects other targets.

## Preserved boundaries and limitations

Git main remains 187ef5b5386bb4cc1674dace6506a835bd5d4c6e. Shark production remains on its existing project and deployment, with Git deployment creation disabled. No production domains, aliases, secrets or schema were changed. ESS Digital was not operated on. Existing uncommitted documentation and local work were preserved.

This is a protected development Preview containing synthetic data. The original /dashboard and SHARK AI workflows remain fictional browser-memory demonstrations, separate from the database-backed /admin and /parent workspaces. SHARK AI remains deterministic, with no external AI calls. Subscription/payment entries are synthetic observations, not payment processing. Photos and videos remain placeholders pending publication rights. The historical local pgTAP suite is distinguished from the hosted Auth/RLS checks above; destructive security fixtures were not run against the hosted project. Real workbook import, production release, public media clearance and automatic Git deployments are outside this rollout.
