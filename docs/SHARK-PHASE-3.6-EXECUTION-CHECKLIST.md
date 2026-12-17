# Shark Academy OS — Phase 3.6 publication audit and execution checklist

Historical preparation. The current media-safe package, completed local validation and single requested approval scope are in SHARK-PREVIEW-READY.md. Its source whitelist supersedes earlier counts and media-clearance checkpoints.

Status: **HOLD. No publication or remote execution authorized.** The latest local build recovery, validation results and decisions are recorded in SHARK-PHASE-3.6-BLOCKER-RESOLUTION.md. Exact media decisions are in SHARK-PHASE-3.6-MEDIA-CLEARANCE.csv. Scope: Shark repository `Med-Taher-Hlioui/swimming-academy-studio`, local `preview/academy-dev`. This audit is not permission to publish.

## File decisions

The [publication audit CSV](SHARK-PHASE-3.6-PUBLICATION-AUDIT.csv) has one decision, reason, action and expected Git blob for **each of the 167** inventory paths. APPROVED means technically eligible for inclusion if the final commit is authorized; NEEDS REVIEW and EXCLUDE must not be staged as-is. The CSV and this checklist stay local.

- **125 APPROVED:** code, configuration, migrations, tests, the corrected README and superseded route deletions. Four scan hits were verified as synthetic phone fixtures, an intentionally invalid URL or commented example SMTP addresses.
- **36 NEEDS REVIEW:** all 34 media files, the public media manifest and public site contact/coach configuration. The corrected README is technically eligible. Review the current media table and blocker-resolution report before publication.
- **6 EXCLUDE:** local Admin/Parent browser and fixture harnesses, disposable database provenance probe, and private-manifest media generator. Do not include the existing held docs, workbook, environment files, raw media, local tool metadata, database snapshots or private review reports. The placeholder-only `.env.example` is eligible.

Every surviving file was read and checked against its inventoried Git blob. Text checks covered privileged Supabase/JWT credentials, private-key markers, common token patterns, password-bearing database URLs and likely PII. No credential-shaped finding or blob drift was reported. This is a bounded scan, not a guarantee about all potential secret formats. The public site config intentionally contains a business contact and named coach information; verify authority to publish both on GitHub.

The 34 assets are referenced in the source or manifest. Responsive variants have a delivery purpose; they are not raw originals. The prior owner declaration covers website use of six photographs and two videos; it does not establish permission for copies in public GitHub history, rights in all decorative assets, authorization for named portraits, or documented promotional permissions for every identifiable child. Confirm these with the owner and rights holders; where evidence is missing, use original or cleared replacements, then regenerate the manifest and inventory and rerun checks. Embedded metadata marker checks are limited and are not a full metadata or image/consent audit. No public repository license was found in the inspected tree; confirm the owner's intended publication and licensing terms separately. Protection of a Vercel deployment does not make its public GitHub source private.

## Target verification and isolation

- Existing Shark production: team `mohamed-tahar-hlioui`, project `swimming-academy-studio` / `prj_4iisZuqX0m4KF6aeWlPnUm6auPtq`, domain `swimming-academy-studio.vercel.app`. The local Vercel link is production: **do not run unscoped deployment or env commands in this checkout**. Do not connect its Git integration, change its aliases, or push or merge `main`.
- Planned project: `swimming-academy-studio-preview`, same team, **new and different project ID**. No custom domain, promotion or production alias. Its protection is a required acceptance check, not something verified on an existing Preview.
- Supabase: only `academy-os-dev` / `dzepxtynubzhwmcezvvp`. Read-only checks confirmed PostgreSQL 17.11, empty migration history, zero application tables and zero Auth accounts. Required extensions are available and pgcrypto is already in `extensions`. The seven inventoried migrations match the locally tested schema (140 pgTAP assertions passed in Phase 3.5). This is compatibility evidence, not a hosted apply result; the approved remote dry run remains a gate.
- ESS Digital is outside the scope. No command or setting in this checklist targets it. Shark production and ESS Digital were not changed by this audit.

## Execution checklist — do not run mutations until explicitly approved

1. **Approve source and media first.** Resolve all 37 holds, keep EXCLUDE paths out, generate a refreshed path/blob inventory and review the precise public commit. Stage only the approved list after approval, with literal Git paths to handle bracketed routes. In PowerShell, use the reviewed CSV or an approved replacement with the same columns:

   ```powershell
   git branch --show-current
   git ls-remote --heads origin
   $approved = Import-Csv '<final-approved-audit.csv>' | Where-Object decision -eq 'APPROVED'
   foreach ($row in $approved) {
     if ($row.action -ne 'delete') {
       $hash = git hash-object "--path=$($row.path)" -- "$($row.path)"
       if ($LASTEXITCODE -ne 0 -or $hash -ne $row.inventory_blob) { throw "Inventory changed: $($row.path)" }
     } elseif (Test-Path -LiteralPath $row.path) { throw "Deletion changed: $($row.path)" }
   }
   # STOP here until staging is authorized.
   foreach ($row in $approved) {
     git --literal-pathspecs add -A -- "$($row.path)"
     if ($LASTEXITCODE -ne 0) { throw "Staging failed: $($row.path)" }
   }
   git diff --cached --name-status --no-renames
   git diff --cached --check
   git ls-files --stage
   ```

   Verify the index contains exactly the approved paths and blob IDs; run TypeScript, lint, app/importer tests, build, and the artifact check against the actual staged export. Then, only after commit/push approval: `git commit -m "Prepare protected Shark Academy preview"`; `git push origin HEAD:refs/heads/preview/academy-dev`. Keep the new project unlinked until the deployment trigger is authorized; do not use `git add -A` without paths, push `main`, or force-push.

2. **Approve Vercel project creation and protection.** Run from a clean directory with no production link:

   ```powershell
   vercel.cmd project create swimming-academy-studio-preview --scope mohamed-tahar-hlioui
   vercel.cmd project inspect swimming-academy-studio-preview --scope mohamed-tahar-hlioui
   vercel.cmd project protection enable <NEW_PREVIEW_PROJECT_ID> --sso --scope mohamed-tahar-hlioui
   ```

   Verify the ID differs from production before the protection command. On the new project, open **Settings → Deployment Protection** and confirm Vercel Authentication covers generated Preview URLs, intended reviewer access only, and no bypass or public share links. Enable Vercel system environment exposure, leave Git disconnected, and set the new project's **Ignored Build Step** before connecting Git:

   ```sh
   if [ "${VERCEL_ENV:-}" = "preview" ] && [ "${VERCEL_GIT_COMMIT_REF:-}" = "preview/academy-dev" ]; then exit 1; else exit 0; fi
   ```

   If protection or the project-level gate cannot be configured before Git connection, stop. Do not change any setting on the production project.

3. **Approve development backup and migration.** Use a separately prepared CLI directory containing only the seven approved migration files and configuration. Verify an acceptable development restore point or encrypted logical backup and rehearse restoration locally. Use explicit targeting with the pinned Supabase v3 CLI, after confirming its help and secure interactive authentication:

   ```powershell
   npx.cmd --yes supabase@3.1.0 migration list --remote=dzepxtynubzhwmcezvvp
   npx.cmd --yes supabase@3.1.0 db push --remote=dzepxtynubzhwmcezvvp --dry-run
   # STOP for approval of the seven exact pending versions.
   npx.cmd --yes supabase@3.1.0 db push --remote=dzepxtynubzhwmcezvvp
   npx.cmd --yes supabase@3.1.0 migration list --remote=dzepxtynubzhwmcezvvp
   ```

   Confirm CLI target **academy-os-dev / dzepxtynubzhwmcezvvp**, regardless of any branch label shown by Supabase. Expect seven pending versions before apply and the same seven recorded afterward. No seed, automatic confirmation, remote reset or history repair. Verify RLS and restricted grants against the intended app roles. If any migration fails, stop, check which versions committed and choose a separately approved forward fix or recovery. See the [Supabase CLI flags](https://supabase.com/docs/reference/cli/supabase-db-push).

4. **Approve synthetic provisioning.** In the exact development Supabase dashboard, disable public/anonymous signup for the test project, then use **Authentication → Users → Add user** for the verified synthetic Admin, two Parents, and outsider. Generate distinct passwords in a password manager; do not reuse local fixture passwords. In its SQL editor as the approved database operator, bootstrap only verified synthetic Admin UUIDs, one for each test academy (same operator Admin can own both if approved):

   ```sql
   select public.academy_bootstrap('preview-synthetic-a', 'Preview Synthetic A', '<VERIFIED_SYNTHETIC_ADMIN_UUID>'::uuid, 'Preview Synthetic Admin');
   select public.academy_bootstrap('preview-synthetic-b', 'Preview Synthetic B', '<VERIFIED_SYNTHETIC_ADMIN_UUID>'::uuid, 'Preview Synthetic Admin');
   ```

   Record the returned academy IDs privately. Through the authorized Admin interface create fictional swimmers, issue verified Parent invitations and prepare the visibility fixtures. For items not exposed in the UI, use the existing authorized RPCs with the synthetic Admin session: `academy_issue_invitation`, `academy_record_monthly_status`, `academy_publish_subscription_record`, `academy_save_note`, and `academy_publish_note`. Seed one published term, a published month, an unpublished month, distinct unknown/NULL observations, a published receipt and a note. Do not invent real transactions or use the workbook. Cleanup only approved fixtures: revoke invitations and guardian links with the existing RPCs, revoke memberships, end sessions and disable or remove synthetic Auth accounts where references allow. Preserve audit records.

5. **Approve Preview variables and Git activation.** On **the new project ID only**, set **Settings → Environment Variables → Preview → preview/academy-dev**. Names only: `SHARK_PREVIEW_ENABLED`, `SHARK_PREVIEW_SUPABASE_URL`, `SHARK_PREVIEW_SUPABASE_PUBLISHABLE_KEY`, `SHARK_PREVIEW_ACADEMY_ID`. Use the dedicated development project and synthetic academy. No service-role or secret key, database password, local flags, or production values. System-provided names: `VERCEL`, `VERCEL_ENV`, `VERCEL_TARGET_ENV`, `VERCEL_GIT_COMMIT_REF`. Only after approving the exact first deployment, connect the new project's Git settings to the reviewed repository and enable preview builds. Abort if the connection would trigger a build outside the Preview gate.

6. **Verify both access layers and production isolation.** Inspect the resulting deployment by its exact ID, project, Git SHA and Preview environment. With a fresh browser, confirm Vercel blocks both root and protected deep links. With Vercel access but no app session, confirm the homepage and fictional demo load and Admin/Parent still require app sign-in. Then test role and cross-academy denial, published/unpublished and blank/unknown status behavior, read-only Parent access, wrong-email/replayed invitations, secure cookies, no-store, expiry and logout. Recheck Shark production domain, project and Git settings; do not target ESS. On failure disable the new Preview activation flag or Git connection, restrict/cancel only the Preview, and follow the approved development recovery plan if needed. Do not promote.

[Project CLI and protection](https://vercel.com/docs/cli/project) · [Vercel Authentication](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication)