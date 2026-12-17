# Phase 3.6 publication blocker resolution

Historical preparation. The current media-safe package, completed local validation and single requested approval scope are in SHARK-PREVIEW-READY.md. Its source whitelist supersedes earlier counts and media-clearance checkpoints.

Reviewed locally on 13 November 2026 in C:/Users/ASUS/Desktop/swimming-academy-studio, branch preview/academy-dev, origin https://github.com/Med-Taher-Hlioui/swimming-academy-studio.git. Publication remains on HOLD for owner decisions. This report supersedes the earlier handoff review's build status and publication counts.

## Default build investigation and recovery

The earlier default builds failed while creating the Turbopack CSS loader child process, before application compilation. The panic reported `node process exited before we could connect to it with exit code: 0` for globals.css.css. The existing Tailwind loader configuration was reviewed against the bundled Next.js 16.4.2 Turbopack and CSS guides. The documented default uses child processes over local sockets. Node is 24.19.0.

Preserving the entire existing .next output under ignored .local-dev/turbopack-before-phase36 and rebuilding with the unchanged `npm run build` succeeded. The clean build compiled in 69 seconds. A second build using the fresh cache compiled in approximately two seconds and passed. A final default build after the lint/TypeScript exclusions also passed.

This supports an environment/generated-output failure associated with stale or incompatible local build state. The preceding output had also been used by Webpack. No specific corrupt cached file or underlying framework defect was isolated. The same application, loader, dependencies, Node version and default Turbopack command now build successfully. A clean Linux/Vercel build remains a later deployment acceptance check.

The generated backup exposed another tooling issue. ESLint and the broad TypeScript include patterns could scan ignored local review/build artifacts. eslint.config.mjs now ignores .local-dev/**, and tsconfig.json excludes .local-dev. The running lint scan of the backup was interrupted and rerun after this correction. Final lint and standalone type checking passed.

The build command remains `next build`. next.config.ts, dependencies and package-lock.json were preserved. No experimental worker-thread bypass or Webpack substitution was introduced. The parent Desktop lockfile warning remains. README documents the local recovery procedure, with source/environment files preserved.

## README correction

README now distinguishes the public website and fictional in-memory demo from authenticated Admin and Parent workspaces. It lists routes, scoped Auth and authorization, guardian verification, publication/history limits, local opt-in variables, testing commands and the separate protected Vercel Preview strategy. It identifies the existing production link as a targeting hazard and explains the per-action rollout approvals. Older no-authentication and no-external-service claims were removed. Demo limitations remain explicitly scoped to the fictional demo.

## Media clearance and proposed source strategy

The concise table is in [SHARK-PHASE-3.6-MEDIA-CLEARANCE.md](SHARK-PHASE-3.6-MEDIA-CLEARANCE.md). The exact 34-file list, reference locations, SHA-256 hashes, content classifications and proposed actions are in [SHARK-PHASE-3.6-MEDIA-CLEARANCE.csv](SHARK-PHASE-3.6-MEDIA-CLEARANCE.csv).

All 32 images decoded during review. Each of the six photo families, three portraits, official logo, two decorations and two posters was represented in the visual contact sheet. The two videos completed local browser playback, and start/middle/end samples were reviewed. Children are apparent in the six swimming photo families, both posters and both video samples. Classification does not establish precise ages, identities or consent. All 34 assets have references. No unreferenced binary was identified.

The owner's website-use declaration and file selections remain the existing evidence. Public GitHub redistribution clearance remains unconfirmed for all 34 assets. The contact and named coach configuration also retains its publication decision. The manifest's current approved flag describes the earlier website declaration and is not expanded to GitHub rights.

The proposed safe choices are explicit public-source clearance, an owner-controlled private deployment asset bundle for website-only assets, or cleared replacements. Private delivery must restore files to the same public URLs before build/deployment and requires a separately approved mechanism. Omitting files without that step would break references. Any replacement should preserve dimensions, proportions, focal roles, responsive variants and fallbacks. The official logo must remain original. Existing portrait-pending and video photo fallback presentations can be used if omission is approved.

No media file, manifest URL, public component or visual design was changed. No asset exclusion rule, private storage integration or replacement has been implemented before the owner's decision.

## Fresh validation

| Check | Result |
| --- | --- |
| npm test | 68 passed, zero failures |
| python -B -m unittest discover -s scripts/import | Five passed, synthetic input, zero applied rows |
| npm run lint | Passed after the local-artifact exclusion |
| npm run typecheck | Passed after the local-artifact exclusion |
| npm run build | Passed three consecutive default Turbopack runs, including clean, warm-cache and final configuration runs |
| node scripts/preview-security-check.mjs | Passed against default Turbopack output |
| Public/demo production browser suite | Passed all existing assertions, including 320–1440px layouts, public media delivery, trial requests, coach carousel, guided tour, reset, both video clips/fallbacks and no browser runtime errors |
| Local anonymous protected-route probes | Passed five Admin/Parent deep links and invalid callback denial with private/no-store responses |
| Database migrations/pgTAP | Preserved. No database operation was needed for these documentation/tooling changes. The prior 140 pgTAP passes were not rerun. |

The production server used 127.0.0.1:3106. A temporary ignored copy of scripts/browser-smoke.mjs ran the original assertions and captured private media samples. No browser assertion was weakened. Protected pages returned streaming response status 200 carrying the login redirect, which was checked together with no-store. The invalid Parent callback returned 303 to the fixed login error destination. Authenticated Admin/Parent sessions and cloud behavior were not re-exercised.

## Regenerated publication inventory

SHARK-PHASE-3.6-INVENTORY.json records the current Git base, branch, exact actions and Git blobs for 167 candidate paths. It now includes explicit ready_to_commit, needs_review and exclude lists. The publication CSV records each decision and hash.

- **125 APPROVED** are technically eligible for a reviewed commit, including the corrected README, updated tooling exclusions and nine obsolete route deletions.
- **36 NEEDS REVIEW** comprise the 34 media assets, src/config/public-media-manifest.json and src/config/public-site.ts.
- **Six EXCLUDE** remain local Admin/Parent fixture/browser harnesses, the provenance probe and private-manifest media generator.

APPROVED is an audit classification. It does not authorize staging or publication. The complete current site cannot be committed and deployed coherently by omitting the held media without an approved delivery/replacement plan. All rollout, media-review and audit documents are explicitly held in the regenerated inventory. Private workbooks, .env files, local Vercel metadata, source media, backups and browser artifacts remain outside the commit/deployment source. .env.example contains only placeholders.

Only README.md, eslint.config.mjs and tsconfig.json changed among the 167 candidate source paths in this follow-up. The media clearance Markdown/CSV and this resolution report were added locally. The inventory, publication CSV, execution checklist, rollout and historical handoff review were updated as local audit artifacts. All other source hashes remain as previously reviewed.

## Remaining owner decisions and stop point

1. Confirm which exact assets may be redistributed in public GitHub, including the official logo, named portraits, decorative artwork and swimming photos/videos, and any attribution or licence terms.
2. Confirm the participant/guardian, photographer and portrait permissions for the intended uses. Where rights remain unconfirmed, choose website-only private asset delivery or supply/approve cleared replacements.
3. Confirm publication of the existing business contact and coach biographies in public source. Their website use is already approved.
4. Review the resulting coherent inventory before authorizing a commit or push. After resolving media, approve each remote infrastructure, migration, configuration/account and deployment checkpoint separately.

The next step is the media/source publication decision. No remote operation was performed in this follow-up. No staging, commit, push, deployment, cloud migration or account creation occurred. ESS Digital and Shark production were not opened or modified.
