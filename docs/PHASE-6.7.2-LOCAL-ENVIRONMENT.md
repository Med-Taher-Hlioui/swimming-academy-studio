# Phase 6.7.2 — Local Environment Restoration

## Result

The repository dependencies and production build are usable, but this workstation is not currently able to run the local app or its database through the available execution/browser boundary. Docker Desktop is installed but the Linux engine is unavailable; WSL returns `E_ACCESSDENIED`. The Supabase CLI is not available, and a one-time `npx supabase@3.1.0 --version` attempt produced no output for 60 seconds and was stopped. Next.js printed “Ready” in its command session, but no listener remained on port 3196 and HTTP/browser requests timed out.

No application behavior, migrations, databases, Docker volumes, `.env.local` contents, credentials, accounts or remote services were changed. No project dependencies were installed or updated. A local-only environment template was added to `.env.example`; its parent/admin flags default to disabled and its key is a placeholder.

## Diagnosis

| Area | Finding |
| --- | --- |
| Node.js | `v24.19.0` |
| npm | `11.6.1` |
| Project dependencies | `node_modules` exists; package manifest pins Next 16.4.2, React 19.3.0 and Supabase SSR/JS dependencies. Prior local `npm test`, typecheck, lint and build passed. |
| Docker CLI | Installed at `C:\Users\ASUS\AppData\Local\Programs\DockerDesktop\resources\bin\docker.exe`. |
| Docker Desktop | Installed at `C:\Users\ASUS\AppData\Local\Programs\DockerDesktop\Docker Desktop.exe`; no Docker Desktop/backend process was running initially. A hidden launch was attempted; engine pipe remained absent. `docker info` reports `failed to connect ... dockerDesktopLinuxEngine ... The system cannot find the file specified`. |
| WSL | `wsl --status` returns `Wsl/E_ACCESSDENIED`; access is controlled outside this workspace. No WSL commands that alter distributions were run. |
| Supabase CLI | Not installed/in PATH. `npx --yes supabase@3.1.0 --version` stalled without output for 60 seconds and was interrupted; no project/package files changed. |
| Environment files | `.env.local` and `.env.example` exist. `.env.local` was not read, overwritten or edited. Names/contents of process environment variables were not inspected. `.env.example` now documents disabled local loopback settings with placeholders only. |
| Ports/processes | No listener was present for 3196 or standard Supabase ports during initial inspection. No Node/npm server process was running. |
| Git state | The working tree already contained many unrelated modifications and untracked artifacts before this phase. They were left untouched; only `.env.example` and this report/roadmap were changed for this phase. |

## Startup attempt

Started `npm run dev -- --hostname 127.0.0.1 --port 3196` from the project root. Next.js 16.4.2/Turbopack announced `http://127.0.0.1:3196` and began compiling `/parent/login`, but the process did not leave a persistent listener. `curl` timed out without a response, and the in-app browser showed `ERR_CONNECTION_TIMED_OUT`. Therefore **the application is not confirmed running**. Private startup logs are under ignored `.local-dev/phase672/`; they contain no intentional credentials and were not added to Git.

The warning about a Desktop-level `package-lock.json` outside the repository root remains. It did not prevent the prior production build and is not the confirmed cause of the failed listener.

## Synthetic Parent test preparation

- `.env.example` now lists the local-only switches: `SHARK_LOCAL_PARENT=0`, `SHARK_LOCAL_SUPABASE_URL=http://127.0.0.1:54321`, a publishable-key placeholder, and disabled Admin placeholders. Copying it does not enable Parent access; a real local publishable key from the disposable local Supabase stack is needed.
- Existing `scripts/parent-fixtures.mjs` creates only `@example.test` synthetic accounts and synthetic academy data, but is explicitly hard-coded for the old disposable `supabase_db_shark-p4-<suffix>` container and uses a local-only secret. It was inspected but **not run**. Do not use a hosted endpoint or real credentials with it.
- Existing `scripts/parent-browser-smoke.mjs` is also Phase 4-era: it expects English labels, port 3194, and the old synthetic fixture contract. It is not a valid Phase 6.7 French Parent UI test runner without an approved local test harness update.
- No synthetic account or database record was created. No real swimmer or guardian data was read or used.

## Verification status

- Project source still passed the previously run Phase 6.7 checks: 112 automated tests, TypeScript, lint and production build. No application source files changed in this environment-restoration phase.
- Docker/Supabase database startup, local migrations, pgTAP/RLS tests: **NOT RUN** — Docker engine unavailable and CLI unavailable.
- Local application HTTP startup: **FAIL / NOT RESPONDING** — CLI said ready, but no persistent TCP listener or HTTP response was observed.
- Authenticated Parent login, child switching, tenant isolation, subscription/document publication, attendance/session visibility and refresh: **NOT RUN**.
- Responsive browser checks/screenshots: **NOT RUN** — browser reached the connection-timeout page, not the application.

## Remaining blocker and recovery sequence

1. Start Docker Desktop from the Windows user session and resolve WSL `E_ACCESSDENIED`/engine startup through the authorized Windows account. Do not reset Docker or delete volumes.
2. Verify `docker info` returns a Server section. Install/use the approved Supabase CLI v3.1.0 from the official package source after package network access works; do not link to or use a remote Supabase project.
3. Run `supabase start`, inspect the local stack/project, and apply migrations only to that local disposable database under the existing local-only scope.
4. Update/replace the stale Phase 4 fixture and browser scripts for the current disposable project and French labels before running them. Use only synthetic `example.test` identities.
5. Start Next.js in a persistent local terminal, verify a TCP listener and HTTP response, then run authenticated Parent flows and screenshots at 320, 390, 768, 1024 and 1440px.

No Phase 6.8 work, migration changes, remote operations, deployment, commit or push occurred.
