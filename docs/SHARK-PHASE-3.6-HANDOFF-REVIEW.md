# Phase 3.6 handoff publication review

Historical handoff snapshot. The subsequent local build recovery, corrected README and regenerated inventory are recorded in SHARK-PHASE-3.6-BLOCKER-RESOLUTION.md. Use that report for current counts and build status.

Reviewed locally on 13 November 2026. Status is HOLD for publication approval. APPROVED below means technically eligible for the proposed source commit. It carries no authorization to stage, commit, push or execute a remote mutation.

## Repository and inventory verification

| Item | Current evidence |
| --- | --- |
| Working directory | C:/Users/ASUS/Desktop/swimming-academy-studio |
| Branch | preview/academy-dev |
| Remote | https://github.com/Med-Taher-Hlioui/swimming-academy-studio.git |
| HEAD | 187ef5b5386bb4cc1674dace6506a835bd5d4c6e |
| GitHub | Public, default branch main. git ls-remote --heads origin returned only main at the same SHA. |
| Worktree | 198 changed paths before this report. Nothing staged. Existing application work preserved. |
| Frozen candidate inventory | 167 paths, all inventoried content hashes match, all nine deletion targets remain absent. |
| Held items | 28 documents in the inventory and three subsequent local audit artifacts outside its candidate list. This report is an additional held document. |

The existing rollout, inventory, publication CSV, execution checklist, preview deployment plan, Phase 3 report, Phase 4 report and Academy roadmap were reviewed. The later Phase 4 implementation explains the Parent functionality absent from the older Phase 3 report.

The exact per-file decisions and blob IDs remain in [SHARK-PHASE-3.6-PUBLICATION-AUDIT.csv](SHARK-PHASE-3.6-PUBLICATION-AUDIT.csv). The frozen candidate list remains in [SHARK-PHASE-3.6-INVENTORY.json](SHARK-PHASE-3.6-INVENTORY.json). Both files match the current application source. Neither was regenerated or overwritten in this audit.

## Publication decisions

| Decision | Paths | Disposition |
| --- | --- | --- |
| APPROVED | 124 | 115 source/configuration/test files and nine superseded route deletions. Exact list is the APPROVED rows in the CSV. |
| NEEDS REVIEW | 37 | 34 media assets, src/config/public-media-manifest.json, src/config/public-site.ts and README.md. |
| EXCLUDE | 6 | Local-only harnesses and media generator listed below. |

All surviving candidate files were read for content scanning and compared with their expected Git blob. Checks covered private-key markers, privileged Supabase key patterns, JWTs, common GitHub token formats, password-bearing PostgreSQL URLs, email and phone patterns. The privileged-key-shaped hit in tests/supabase-config.test.ts is an intentionally invalid unit-test fixture. Public configuration contains the owner-provided business phone and coach identities. Synthetic test identities, numeric coordinates and lockfile values account for other scan hits. This bounded inspection found no actual credential in the candidate source. It cannot establish every possible secret format or third-party publication right.

The six local-only exclusions retain the earlier audit decision and remain available locally.

- scripts/admin-browser-smoke.mjs
- scripts/admin-fixtures.mjs
- scripts/import/check_local_provenance.py
- scripts/parent-browser-smoke.mjs
- scripts/parent-fixtures.mjs
- scripts/prepare-public-media.mjs

These harnesses contain disposable local provisioning and fixture details. The media generator depends on the private local source audit. Their exclusion is a publication-scope choice from the existing checklist. It does not identify leaked production credentials.

The 28 held documents, inventory JSON, publication CSV, execution checklist and this review stay outside the proposed public commit. The workbook, local environment files, original media collection, local tool state, screenshots, database artifacts and private review documents remain excluded. git check-ignore verified the actual workbook, .env.local, .vercel/project.json and .local-dev. No tracked workbook, environment file or Vercel metadata was found. .env.example contains names and placeholders only. .vercelignore excludes all workbook extensions, environment files and local tooling state.

## Media review

The 34 files total 3,496,804 bytes. They comprise one official logo, three coach portraits, two decorative images, 24 responsive derivatives of six swimming photographs, two video posters and two MP4 files. All 32 images decoded successfully. A local contact sheet of 14 representative images covered the logo, portraits, decorations, largest photo variants and posters. The existing media tests passed dimensions, derivative and MP4 metadata checks. Both video files were read and hash-checked. A full video playback/content review was not repeated in this audit.

Several photographs and video posters show children. The prior owner declaration recorded in V0.3.1-MEDIA-INTEGRATION.md approves the supplied swimming photographs and videos for website use. Earlier owner messages also identify the coach portraits and shark artwork to use. Permission for public GitHub source distribution, portrait publication by the depicted people, and rights in the decorative artwork still need confirmation against the intended publication scope. The current manifest's approved status records the earlier website declaration. It does not independently prove those additional rights.

All 34 files have a source or manifest reference. Responsive sizes have a delivery purpose. No raw original or clearly unused public asset was identified. Basic metadata-marker scans found no EXIF/GPS/XMP markers. This is limited metadata evidence. Photographer attribution, embedded video metadata and applicable promotional consent require owner review where uncertain.

README.md needs a scoped update before publication. Its statement that the application has no authentication conflicts with the current protected Admin and Parent implementation. Its deployment description also describes an older branch state. This audit leaves that file on NEEDS REVIEW and preserves the current content for a separately reviewed correction.

The 124 technically eligible paths alone are insufficient for a coherent first deployment because the site references media still awaiting clearance. Resolve the 37 review paths together, replace or omit disputed content with approval, then regenerate the exact inventory and hashes for the final staging decision.

## Actual workspace implementation

Admin has authenticated dashboard, swimmers and guardian contact handling, subscriptions, monthly statuses, document receipts, groups, attendance, import review and Parent invitation issuance. Coach-assignment editing remains a documented gap.

Parent is implemented locally at /parent/login, /parent/auth/callback, /parent/invite, /parent and /parent/children/[id]. Inspection confirmed verified-identity checks, active Parent memberships, guardian-link resolution, explicit child/academy selection checks, controlled invitation acceptance and published child projections. The seventh migration supplies Parent acceptance and activity RPCs. The portal is read-only for child records. Successful external email/SSO callback delivery, cloud provisioning and hosted end-to-end behavior remain unverified. Historical activity is bounded to the current implementation's result limits.

Workspace configuration enables hosted access only on the designated standard Vercel Preview branch, against academy-os-dev, with an explicit activation flag. Admin and Parent use role-scoped HttpOnly cookies, Secure in Preview, per-request authentication and private/no-store responses. Public and fictional demo routes remain separate. These checks support the proposed isolation design. Actual deployment protection must be verified on the new Vercel project.

## Cloud readiness and isolation

Read-only Supabase connector checks confirmed academy-os-dev, dzepxtynubzhwmcezvvp, ACTIVE_HEALTHY, eu-west-1, PostgreSQL 17.11. Migration history, application tables in public/private and Auth accounts are all zero. pgcrypto 1.3 is already installed in extensions. btree_gist and pgTAP are available. All seven local migrations match the frozen inventory and parse successfully. No current schema collision was identified. Hosted migration execution remains untested and requires explicit approval.

The Vercel connector returned a team-scope authorization error. The authenticated Vercel CLI provided read-only verification in the explicit mohamed-tahar-hlioui scope. Production remains swimming-academy-studio, prj_4iisZuqX0m4KF6aeWlPnUm6auPtq. Its Git link is null and Git deployment creation is disabled. The local .vercel link remains a production hazard for an unscoped command. The proposed swimming-academy-studio-preview returned project_not_found.

A separate project can isolate settings, Git integration, credentials and domains when explicitly selected by its new project ID. No new project exists yet, so current protection, reviewer access and lack of production aliases cannot be certified. The future acceptance gate must compare the new ID with production, retain the production domain and link, configure protection before source delivery, and use explicit project/team targeting for every operation. The existing checkout must retain its current link. No ESS resource was opened or selected.

## Fresh local validation

| Check | Result in this audit |
| --- | --- |
| npm test | 68 passed, zero failures |
| python -B -m unittest discover -s scripts/import | Five passed, synthetic dry run only, zero applied rows |
| npm run lint | Passed |
| npm run typecheck | Passed |
| npm run build | Failed with Turbopack CSS worker process exit, also on retry outside the sandbox |
| npm run build -- --webpack | Passed outside the sandbox |
| node scripts/preview-security-check.mjs | Passed against fresh Webpack output |
| git diff --check | Passed, existing LF/CRLF warnings only |
| pglast parse_sql | All seven migration files parsed |
| docker info | Sandbox pipe permission denied, outside-sandbox engine check returned Docker 29.8.0 |
| Local SQL replay and pgTAP | Not rerun in this audit. No running Shark test container was found. The 140 passes and seven-migration replay remain prior reported results. |
| Authenticated browser flows | Not rerun in this audit. Prior reports record local Admin and Parent smoke passes. No cloud Preview exists. |

The default build failure remains unresolved and affects the prepared GitHub workflow, which invokes npm run build. A successful Webpack build does not establish that the configured Linux/Vercel Turbopack build will succeed. Diagnose or reproduce that build path before enabling the first Git deployment. The existing parent Desktop lockfile warning also remains.

## Proposed execution sequence and explicit approvals

1. **Publication checkpoint A.** Review the exact CSV, media scope, business contact/coach details and README correction. Approve a revised, coherent inventory with expected blobs. Stage only individually named approved paths after that decision. Current staging remains empty.
2. **Infrastructure checkpoint B.** Approve creating swimming-academy-studio-preview in the named team. Record its new ID and confirm it differs from production. Enable Vercel Authentication for generated Preview URLs, intended reviewers only, with no public bypass. Keep Git disconnected while setting the project-level Preview/branch build gate and system environment exposure. Recheck production identity, domain and disabled Git integration.
3. **Database checkpoint C.** Approve a development recovery plan and the seven exact migration versions. Recheck the cloud catalog. In a separate CLI directory containing only the reviewed configuration/migrations, inspect the pinned CLI's target and run the read-only migration listing and dry run below. Present that output for explicit apply approval. After approval apply and verify all seven versions, RLS, grants, invoker projections and controlled RPCs.
4. **Configuration and provisioning checkpoints D/E.** Approve the four branch-scoped Preview variables and verified synthetic identities/academy relationships. Set values securely on the new project only. Provision synthetic Admin, Parents and isolation fixtures through the authorized operations. Prepare published/unpublished, blank/unknown, attendance and revocation cases. Validate the configured academy ID and account scope before use.
5. **Source checkpoint F.** After resolving publication and build findings, approve the final staged diff and blob list, then commit and push only preview/academy-dev. Keep the new project's deployment trigger disabled until the deployment decision. The exact push is git push origin HEAD:refs/heads/preview/academy-dev.
6. **Deployment checkpoint G.** Explicitly approve connecting/enabling Git on the new project and triggering its first standard Preview. Verify its project ID, branch, SHA, Preview environment, authentication protection and absence of production-domain changes.
7. **Acceptance H/I/J.** Test a fresh unauthorized browser, then an approved reviewer with and without application login. Verify public homepage, fictional demo, Admin and Parent, correct/wrong roles, cross-academy/family denial, invitation expiry/replay/recipient, publication visibility, HTTPS cookies, logout and expiration. Return the verified protected Preview URL with results and recheck production isolation.

Pinned Supabase CLI 3.1.0 help confirms --remote=<ref> for explicit targeting. The older rollout document's --linked flags should be replaced at execution with the confirmed v3 flags below. These are proposed commands only, and have not been run against the remote database in this audit.

```powershell
supabase migration list --remote=dzepxtynubzhwmcezvvp
supabase db push --remote=dzepxtynubzhwmcezvvp --skip-vault --dry-run
# Present the exact seven versions and wait for apply approval.
supabase db push --remote=dzepxtynubzhwmcezvvp --skip-vault
supabase migration list --remote=dzepxtynubzhwmcezvvp
```

The four application variable names are SHARK_PREVIEW_ENABLED, SHARK_PREVIEW_SUPABASE_URL, SHARK_PREVIEW_SUPABASE_PUBLISHABLE_KEY and SHARK_PREVIEW_ACADEMY_ID. Supply approved development values securely, without logging or committing them. The application needs a publishable key and server-checked user sessions. Operator credentials belong only to approved provisioning/migration operations.

Stop at publication checkpoint A. Resolve the rights/publication scope and README review, and investigate the default build failure before authorizing the remote rollout. This audit created only this local report and an ignored media contact sheet. No application, migration, production project, remote account, commit, push or deployment was changed.

Current references include the [Supabase CLI v3 changes](https://supabase.com/changelog/supabase-cli-v3) and [Vercel deployment protection](https://vercel.com/docs/deployment-protection).
