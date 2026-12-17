# Academy OS Supabase development setup

## Repository audit

Audit completed on 12 November 2026 before editing, on `codex/public-workspace-separation`. The working tree contained earlier uncommitted public-site and workspace work.

| Area | Audit finding |
| --- | --- |
| Framework | Next.js 16.4.2, React 19.3.0 and strict TypeScript, with Cache Components enabled |
| Public routes | `/` and `/inscription` in the public route group |
| Workspace routes | `/dashboard`, `/swimmers`, `/groups`, `/attendance`, `/registrations`, `/shark-ai`, `/settings` |
| Supabase configuration | No existing SDK, client helpers, CLI configuration or migrations |
| Authentication | No login, signup, callback, session verification or route proxy |
| Environment files | One ignored `.env.local`, containing the Vercel OIDC variable. Only its variable name was emitted during the audit. |
| Persistence | Academy mock repository and Content Studio memory repository, composed through their existing demo providers |
| Deployment | Existing Vercel project link and environment-file upload exclusions |

## Designated development project

The authenticated Supabase connector verified `academy-os-dev`, project reference `dzepxtynubzhwmcezvvp`, as healthy in `eu-west-1`. Its PostgreSQL version is 17.11.0.018. The API URL is `https://dzepxtynubzhwmcezvvp.supabase.co`.

Read-only inspections found an empty public schema and an empty migration history. The existing modern publishable key was obtained through the authenticated project management connector and saved only to ignored `.env.local`. A read-only Auth settings request returned HTTP 200. Credential values were excluded from tool output and documentation.

## Local configuration and SSR

The two environment variables are `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The `.env.example` template contains placeholders and is permitted by Git ignore rules. Existing entries in `.env.local` were preserved.

Dependencies are pinned to `@supabase/ssr@0.12.7`, `@supabase/supabase-js@2.119.0` and `server-only@0.0.1`. The config helper accepts the designated development URL and a modern publishable key. This guard makes an accidental switch to another project fail explicitly. A deployment without either environment variable continues to serve the demo. A partial or incorrect configuration produces a configuration error.

The browser helper uses `createBrowserClient`. The server helper is protected by `server-only`, awaits Next.js `cookies()`, and uses `getAll`/`setAll`. The proxy verifies claims through `auth.getClaims()`, propagates refreshed cookies to the current request and browser response, preserves SDK cache headers, and returns private, non-cacheable workspace responses.

Cookies use SameSite Lax and Secure in production. Supabase's SSR cookie handling permits browser access to session cookies so its browser client can refresh sessions. Production session tests therefore require HTTPS. Use `npm run dev` for HTTP localhost authentication development. Future privileged operations need a separately reviewed server-only credential path.

The proxy matcher lists only the seven workspace routes. Existing demo providers still supply their fictional records while the schema and access model are being designed. The public pages use their existing public configuration and media. The SSR helpers prepare future authenticated features. A sign-in interface and role-based authorization are later work.

Current guidance was checked against [Supabase's SSR guide](https://supabase.com/docs/guides/auth/server-side/creating-a-client?queryGroups=framework&framework=nextjs) and [package-selection guide](https://supabase.com/docs/guides/auth/choosing-a-server-package). CLI v3 changed local/remote targeting and confirmation behavior. [CLI v3 changelog](https://supabase.com/changelog/supabase-cli-v3)

## Exact CLI linking steps

Run these from the repository root in PowerShell when ready to initialize local CLI state and link the checkout.

```powershell
npx --yes supabase@3.1.0 --version
npx --yes supabase@3.1.0 init
npx --yes supabase@3.1.0 login
npx --yes supabase@3.1.0 link dzepxtynubzhwmcezvvp
```

The installed CLI help was checked for `link`, `init`, `db reset` and `test db`. The positional reference above is supported by v3.1.0. Login uses the CLI's authentication flow. Supply any database password through its secure prompt. The publishable application key and management credentials have separate purposes.

The link command records the development project association. It has not been run in this task. CLI schema application is subject to the user's explicit schema and RLS review.

## Local migrations and review sequence

Docker Desktop's executable is installed, but the Linux engine was unavailable during this task. Its named pipe could not be reached. Local PostgreSQL migration tests require starting that engine first.

1. Initialize the local CLI configuration using the steps above and check that `supabase/config.toml` specifies PostgreSQL major version 17.
2. Start the local stack with `npx --yes supabase@3.1.0 start`.
3. Agree the Academy OS entities and access model. Map the typed academy models and repository interface to the proposed schema, with academy membership, staff permissions and ownership predicates reviewed explicitly.
4. Generate a local migration with `npx --yes supabase@3.1.0 migration new academy_os_initial` once a schema proposal exists.
5. Iterate on the local database, enable RLS for exposed tables, define table grants, and add pgTAP tests covering anonymous access, authorized staff, cross-academy denial and rejected writes.
6. Replay the migration on the disposable local database with `npx --yes supabase@3.1.0 db reset --no-seed`, then run `npx --yes supabase@3.1.0 test db`. In CLI v3 these target the local stack by default.
7. Submit the schema, grants, policies and local test results for explicit approval before applying them to `academy-os-dev`.

There is currently no proposed migration to execute. Real child or guardian records are outside the current demo. The next schema review must also define retention, document handling and the scope of any future guardian access.

## Verification and limitations

Configuration tests cover absent/partial variables, the designated-project guard and rejection of privileged key types. Read-only project, migration, public-schema and Auth endpoint checks succeeded. Login, authenticated token refresh and authorization with real sessions require a later authentication flow and test accounts.

All 48 unit tests, ESLint, TypeScript and the local production build passed. HTTP checks verified that the two public routes keep their static caching and set no session cookies for anonymous requests. The workspace dashboard returned `Cache-Control: private, no-store`. The full local production browser regression suite passed public interactions, registrations, media, map behavior and the fictional Academy OS workflows across eight widths.

The dependency audit reported seven moderate findings in `minimatch` and the ESLint/TypeScript tooling dependency tree. It reported no high or critical findings. The production build retains the existing parent Desktop lockfile warning. The application dependencies were installed with exact versions.

Changed files include the package manifest and lockfile, the environment template, the ignore exception for that template, four `src/lib/supabase` helpers, `src/proxy.ts`, configuration unit tests, this setup report and the architecture note. The ignored local credential file was updated. A local production review server is available at `http://127.0.0.1:3103/`.

Remote schema application, Vercel configuration, deployment and Git publication were outside this task's execution. The other named Supabase projects were outside the audit target.
