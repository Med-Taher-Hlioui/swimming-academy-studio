# Shark Academy OS — Phase 3.6 rollout

Historical preparation. The current media-safe package, completed local validation and single requested approval scope are in SHARK-PREVIEW-READY.md. Its source whitelist supersedes earlier counts and media-clearance checkpoints.

This is for Shark Aquatics, not ESS Digital. Work in C:/Users/ASUS/Desktop/swimming-academy-studio on preview/academy-dev. This document is a review plan; none of the remote actions below have been executed.

## Target lock and approval checkpoints

- GitHub: Med-Taher-Hlioui/swimming-academy-studio, a public repository. Baseline main: 187ef5b5386bb4cc1674dace6506a835bd5d4c6e. Use preview/academy-dev only. Do not use a wildcard push or merge into main.
- Existing Vercel: scope mohamed-tahar-hlioui (team_jF63UEexy8HxWW2OTEpo1ZPS), project swimming-academy-studio (prj_4iisZuqX0m4KF6aeWlPnUm6auPtq). The verified domain swimming-academy-studio.vercel.app belongs to this project. Git is unlinked, Git deployment creation is disabled, and existing deployments are Production. Never select this project for rollout writes. The local .vercel link points here; do not use it to deploy.
- Proposed Vercel: swimming-academy-studio-preview in the same scope; inspection returned project_not_found. Separate project settings, Git link and aliases are isolated by project ID; this does not protect against selecting the wrong project or reassigning the existing domain. Create no aliases or domains on the new project, never transfer a domain, never relink the production checkout, and compare its returned ID to the production ID before proceeding. No actual Preview protection or URL can be verified until this project exists.
- Supabase: academy-os-dev, dzepxtynubzhwmcezvvp, eu-west-1, Postgres 17.11, healthy. Read-only checks found zero applied migrations, application tables and Auth accounts; pgcrypto, btree_gist and pgTAP are available.

Get separate explicit approval for: (1) dedicated Vercel project and protection; (2) development backup and applying seven migrations; (3) synthetic provisioning; (4) exact staged inventory and public Git push; and (5) enabling the Git deployment trigger/first Preview. A push after integration is enabled is also deployment approval.

## 1. Isolate Vercel before any source is sent

After approval, use the dashboard to create the named project without importing Git or assigning a domain. Record its new ID; re-read the production ID, domain and disabled Git settings to establish a comparison. On the new project enable Vercel Authentication for generated deployments and verify authorized reviewers have access. Keep shareable bypasses disabled. Enable system environment variables. Configure the project-level Ignored Build Step before connecting Git, so a checkout without vercel.json still skips non-preview builds. Vercel exit 0 skips, exit 1 builds:

```sh
if [ "${VERCEL_ENV:-}" = "preview" ] && [ "${VERCEL_GIT_COMMIT_REF:-}" = "preview/academy-dev" ]; then exit 1; else exit 0; fi
```

Leave Git deployment creation off until the first reviewed branch push and deployment are approved. When connecting Git, confirm any initial import cannot build or alias production; cancel if settings cannot be established first. Keep the repository's preview branch allowlist. Production domain, settings and integration must match their baseline afterward.

## 2. Development database backup, dry run and migration

Recheck the project reference in Supabase immediately before every hosted operation. If catalog or migration state differs from the baseline, stop. Record a pre-change backup/restore point from the development dashboard if the plan supports it. Otherwise use the dashboard's direct/session connection with an operator-provided protected credential and client-side logical schema/data dumps, kept encrypted outside Git. Validate that the backup is readable and rehearse restore into a disposable database; document managed Auth/Storage limits and any missing restore capability. Stop if no recovery method is acceptable. Never restore over, truncate, or reset a hosted project automatically.

In an isolated CLI directory containing only the reviewed migrations and config, authenticate interactively, verify CLI 3.1.0 help and explicitly link to dzepxtynubzhwmcezvvp. Confirm that the CLI prints a hosted target with that reference for every remote operation. Inspect `supabase migration list --remote=dzepxtynubzhwmcezvvp`, then `supabase db push --remote=dzepxtynubzhwmcezvvp --skip-vault --dry-run`. If the installed CLI does not advertise those flags or cannot confirm the exact target, stop and use the documented equivalent after review. Dry run must show these seven in order, with no extra versions:

1. 20261112001125_academy_tables.sql
2. 20261112001131_academy_integrity.sql
3. 20261112001137_academy_security.sql
4. 20261112001143_academy_operations.sql
5. 20261112001200_shark_extension_tables.sql
6. 20261112001201_shark_extension_operations.sql
7. 20261112230845_parent_portal.sql

After approval of exact dry-run output, run the matching push without dry-run and without seed, include-all or automatic confirmation. Re-list history and compare all seven versions; inspect effective grants, RLS, invoker views and Parent RPCs. If an apply fails, stop, disable Preview access, and inventory what actually committed before choosing an approved forward fix or reviewed restoration. No blind history repair or reset.

## 3. Environment and synthetic accounts

In the new Vercel project's dashboard, add branch-scoped Preview variables by name: SHARK_PREVIEW_ENABLED, SHARK_PREVIEW_SUPABASE_URL, SHARK_PREVIEW_SUPABASE_PUBLISHABLE_KEY, SHARK_PREVIEW_ACADEMY_ID. Populate values from the verified development project and synthetic academy via dashboard only. Do not expose keys in shell arguments, logs, screenshots or Git. Platform-provided names: VERCEL, VERCEL_ENV, VERCEL_TARGET_ENV and VERCEL_GIT_COMMIT_REF. Do not add a service-role key, database password, CLI token or local workspace configuration to Vercel.

After provisioning approval, create verified synthetic Auth identities: one Admin, two Parents with distinct inboxes, and one outsider without membership. Generate unique credentials in a password manager; do not reuse local test fixture passwords. Bootstrap two synthetic academies, put an unrelated child in the second, and link the first Parent to two children in the first academy through Admin-issued, verified-email invitations. Link the second Parent to the unrelated child via the second academy's authorized Admin, if approved. Seed a published subscription snapshot and month, an unpublished month, explicit unknown and SQL NULL statuses, a published receipt and a published note. Never copy the workbook. Use an actual 72-hour expiry for hosted testing; do not backdate a real invitation. Cleanup: revoke links and pending invitations, revoke memberships, sign out and remove test identities in approved order. Preserve audit records; do not broadly delete rows or reset the project. Disable the Preview flag if cleanup cannot complete.

## 4. Commit inventory and first push

Local candidate scope for individual review: root app/build configuration, .github/workflows/preview-checks.yml, vercel.json, src/, public/, supabase/migrations and database tests, tests/, and required scripts. Review public media authorization separately. Hold all docs/ and rollout artifacts locally unless independently cleared; exclude all workbook copies, private reports, .env files except the placeholder-only .env.example, credentials, local tool state, and snapshots. Prior changes are mixed in the worktree; do not use git add -A.

Before approval, generate and review an exact path inventory from git status --porcelain=v1 --untracked-files=all, git diff --name-status HEAD and git ls-files --others --exclude-standard. Attach status, intended action and Git blob ID per proposed file (git hash-object --path=<path> -- <path>), and separately list held items. The [candidate inventory](SHARK-PHASE-3.6-INVENTORY.json) records 167 changed paths, including 34 public assets. It contains expected blob IDs for every proposed file; no paths are staged. Review the exact list and confirm public media clearance before any public push. The resume audit held 28 documentation paths locally and passed the artifact exclusions. After approval, stage named paths only, compare git diff --cached --name-status and git ls-files --stage against the approved inventory, inspect staged content, run the artifact scanner, and record the intended commit SHA. Push only git push origin HEAD:refs/heads/preview/academy-dev. Recheck main and production aliases. Enable native Git integration only on the separate project with the Preview-only gate active, then verify branch, SHA and Preview environment before sharing the generated URL.

## 5. Cloud smoke tests (after deployment approval)

Use the exact generated HTTPS Preview URL verified by project ID, SHA and branch. First open in a fresh unsigned browser: root and protected deep links must hit Vercel Authentication, with no app data. Then sign in to Vercel as an approved reviewer, leaving app cookies absent: homepage and fictional demo should load; /admin/dashboard and /parent must require app sign-in and carry private/no-store responses. Do not turn protection off to test.

| Test | Expected result |
| --- | --- |
| Homepage and /inscription | Public content and registration UI render once Vercel grants access. No private academy data. |
| /dashboard | Clearly fictional records; no synthetic cloud academy data. |
| Admin login and role denial | Correct Admin enters configured academy; Parent and outsider cannot enter. A foreign academy/child ID returns no records. |
| Parent login, invitations and tenant denial | Wrong email and replay denied; verified recipient can accept and sees only linked children. Foreign or revoked links reveal nothing; expired invites fail when tested. |
| Subscription and payment visibility | Published terms/months show only for linked child; unpublished rows, other family rows and raw provenance are absent. Blank and unknown are distinct; Parent has no mutation. |
| Session expiry and logout | Sign-out clears the role's scoped cookie family; retry deep links in the same session. Test expired/revoked refresh in a disposable session; the app requires new authentication. Secure/HttpOnly cookies and no-store responses remain in place. |

Record pass/fail, deployment ID, tested SHA and redacted evidence. Do not capture passwords, invitation tokens, or unrelated records. Rollback: disable the new Preview flag or Git integration and restrict/cancel the new deployment. Never promote or modify production. Revoke synthetic access before applying an approved database recovery procedure.

## Local verification and handoff

The preceding Phase 3.5 run passed the production build, TypeScript, lint, 68 application tests, five importer tests, 140 pgTAP assertions and artifact/HTTP checks. This turn re-ran 68 application tests and five importer tests, and the existing artifact check passed against the local build. A fresh production build and database replay were not run after repository write approval became unavailable. No cloud smoke test was run because there is no approved Preview deployment. The handoff is local; no cloud changes were made.

## Publication blocker follow-up, 13 November 2026

The default Turbopack build now passes after preserving stale generated .next output and rebuilding cleanly. Repeated builds passed, including after excluding .local-dev review/backup artifacts from lint and TypeScript. README now documents the protected Admin and Parent workspaces and separate Preview strategy. The refreshed inventory contains 125 technically eligible paths, 36 needing owner review and six exclusions. See SHARK-PHASE-3.6-BLOCKER-RESOLUTION.md and the 34-row media clearance CSV for current validation, approval questions and source hashes. Earlier validation paragraphs describe their original runs. Publication and all remote mutations remain on hold.
