# Shark Aquatics Academy OS — Phase 3.5 preview deployment plan

Audit date: 13 November 2026. This is a local preparation and read-only cloud audit. No production settings, remote branch, deployment, cloud database migrations or accounts were changed.

| Area | Verified state |
| --- | --- |
| GitHub | Public repository [Med-Taher-Hlioui/swimming-academy-studio](https://github.com/Med-Taher-Hlioui/swimming-academy-studio). The default branch and only remote head is `main` at `187ef5b`. Existing uncommitted work was carried onto local `preview/academy-dev`; nothing was staged, committed or pushed. |
| Existing Vercel project | `mohamed-tahar-hlioui/swimming-academy-studio`, linked locally. Next.js preset, repository root, Node 24.x, default build and output, system environment exposure enabled. CLI and project API show no Git repo link or configured Vercel production branch; Git deployment creation is disabled. No project environment variables were listed. |
| Existing deployments | Five ready CLI deployments, all tagged Production. Four carry metadata for the earlier local branch `codex/public-workspace-separation`; this is not a Vercel production branch setting. The existing [public site](https://swimming-academy-studio.vercel.app) remains the production site. **No existing valid Preview URL was found.** |
| Proposed Preview target | A separate Vercel project, provisionally `swimming-academy-studio-preview`, using standard Preview on `preview/academy-dev`. No production domain or production credentials. The project has not been created. |

The connected Vercel plugin lacked team scope; the authenticated local CLI provided the project and deployment details read-only. The existing project currently reports Vercel Authentication protection for generated URLs outside custom domains. Confirm the new project's protection independently before sending any source or setting credentials.

## Development database readiness

Authenticated read-only checks identified `academy-os-dev` (project ref `dzepxtynubzhwmcezvvp`), healthy in `eu-west-1`, PostgreSQL 17.11. Migration history is empty. Public and private schemas contain no tables or Academy routines, and the Auth user count is zero. `pgcrypto` is already installed in `extensions`, where the SQL expects it. No Academy schema collision was found in the catalog checks. These checks do not authorize applying migrations.

The request references six migrations; the current branch has seven because Phase 4 added the Parent portal migration. The reviewed order is:

1. `20261112001125_academy_tables.sql`
2. `20261112001131_academy_integrity.sql`
3. `20261112001137_academy_security.sql`
4. `20261112001143_academy_operations.sql`
5. `20261112001200_shark_extension_tables.sql`
6. `20261112001201_shark_extension_operations.sql`
7. `20261112230845_parent_portal.sql`

Do not apply only the first six for an Admin-and-Parent preview: the Parent activity and acceptance RPCs need the seventh. After approval, recheck the exact project ref, history, schema and available extensions, take a development snapshot if supported, and inspect the CLI dry run before applying. If history or objects have changed, stop and reconcile; do not blindly repair history or reset the hosted database. Never target production or use the workbook for seeding. Check effective Data API grants, RLS, same-tenant references, and controlled RPC permissions after apply. Run development smoke tests as authenticated synthetic roles, including wrong tenant, expired/replayed invitation, revoked guardian, unpublished/old records, and prohibited Parent writes.

Use a synthetic Admin and two synthetic Parent accounts in separate test families, plus a second synthetic academy or unrelated child for denial tests. Bootstrap Admin via the reviewed privileged development-only operation, then issue the Parent invitation through the Admin workflow. The protected app never needs a privileged key. Confirm the development Auth signup policy and exact HTTPS redirect allowlist; use local-style password sign-in and manual token handoff for the first Preview. Email or SSO delivery is not a prerequisite for the initial smoke test.

## Environment variables — names only

| Scope | Names |
| --- | --- |
| New Vercel project's **Preview** environment, restricted to `preview/academy-dev` | `SHARK_PREVIEW_ENABLED`, `SHARK_PREVIEW_SUPABASE_URL`, `SHARK_PREVIEW_SUPABASE_PUBLISHABLE_KEY`, `SHARK_PREVIEW_ACADEMY_ID` |
| Automatically exposed Vercel system variables | `VERCEL`, `VERCEL_ENV`, `VERCEL_TARGET_ENV`, `VERCEL_GIT_COMMIT_REF` |

Do not copy `SHARK_LOCAL_*`, existing `NEXT_PUBLIC_SUPABASE_*`, a service-role or secret API key, a database password, or a CLI token into the Preview app. The scoped workspace helper accepts only a modern publishable key and the exact dedicated development HTTPS project. Preview cookies use Secure, HttpOnly and separate role paths. Protected reads use runtime authentication and private/no-store responses. Production, other branches and missing settings fail closed for Admin and Parent. The public site and demo keep their existing routes and data adapters.

## Continuous previews and approval gates

The local branch contains a `vercel.json` Git allowlist and a secret-free GitHub Actions validation workflow for pushes to the preview branch and PRs targeting it. The workflow does not deploy. Keep this branch-specific Vercel configuration out of production merges unless separately reviewed. Once the **separate** project is connected and approved, native Vercel Git integration should create a standard Preview for each approved push. The existing project is unlinked; the prepared files alone cannot activate continuous deployment. See [Vercel Git configuration](https://vercel.com/docs/project-configuration/git-configuration), [system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables), and [deployment protection](https://vercel.com/docs/deployment-protection).

1. **Approval: target and remote configuration.** Confirm the separate project, team, access list, and public GitHub source review. Create the new project without attaching the current production domain. Enable Vercel Authentication and system variables before connecting Git. Configure an independent project-level Ignored Build Step to skip every branch/environment except standard Preview on the exact preview branch, including during initial connection. Verify this before enabling Git deployment creation. Do not alter the existing Vercel project or change the GitHub default branch.
2. **Approval: development migrations and synthetic accounts.** Verify the dedicated project again, review all seven files and dry-run output, apply only to development, and provision the approved synthetic identities and academy. No real records. Verify role and publication boundaries before setting Preview credentials.
3. **Approval: exact source and first push.** Review an explicit file list and diff, including prior uncommitted work, before committing anything to the public repository. The workbook is Git-ignored, explicitly excluded by Vercel rules, and must be absent from both Git and public build output. Review ignored local assets separately. Set the four branch-scoped Preview variables; configure reviewer access and required checks. Push only the approved preview branch. Confirm the generated deployment reports Preview, the exact Git SHA and branch, and no production-domain alias. Do not promote it.
4. **Acceptance and ongoing updates.** Check anonymous and unauthorized access, both synthetic workspaces, no cross-family data, secure cookies, no caching, and the existing public and demo routes. Record the generated protected URL and repeat with an approved follow-up commit to verify continuous previews. GitHub checks and Vercel builds can run concurrently; configure required Vercel Deployment Checks if the target plan supports them, and do not distribute an unchecked URL. If the check fails, disable the new Preview activation flag or cancel the new deployment; no production rollback is needed.

Suggested **project-level** ignore command for the new project; Vercel uses exit 0 to skip and exit 1 to continue. This must apply even to old branches that lack the repository config:

```sh
if [ "${VERCEL_ENV:-}" = "preview" ] && [ "${VERCEL_GIT_COMMIT_REF:-}" = "preview/academy-dev" ]; then exit 1; else exit 0; fi
```

## Local validation

- Production build (Next.js 16.4.2 on Node 24), TypeScript and ESLint passed. The build retained the existing parent-directory lockfile warning. Public and demo routes remained static; private workspace content is evaluated at request time.
- 68 application/backend tests passed, including the Preview-only configuration and cookie tests; five synthetic importer tests passed.
- All seven migrations replayed and 140 pgTAP assertions passed on an isolated local stack.
- The source/public artifact audit passed: no candidate workbook, private environment file, local deployment metadata, or privileged key pattern was found in the checked Git source and public build output.
- Loopback HTTP smoke with production system flags and fake Preview configuration confirmed Admin and Parent fail closed with private/no-store responses, while the public site, registration page and demo dashboard still serve.

Hosted Admin and Parent flows, actual Preview environment settings, Git delivery and HTTPS session behavior remain acceptance checks after approval. No valid Preview URL is available today.
