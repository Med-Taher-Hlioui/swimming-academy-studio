# Phase 2.1C implementation report

## Status

The local PostgreSQL 17 foundation is authored. Database replay and security execution are blocked by the unavailable Docker Desktop Linux engine. SQL syntax parsing passed. Catalog resolution, trigger behavior, RLS correctness and transactional concurrency remain unverified until the local stack runs.

## Approved decisions implemented

- Separate scoped membership rows support Coach and Parent roles together.
- Swimmers have one effective group at a time, enforced by date-range exclusion constraints. Historical allocations remain stored.
- Sessions are unique per academy, group and academy-local calendar date.
- Verified guardian access starts at the Admin-approved history_visible_from date.
- Database-issued invitations expire exactly 72 hours after issuance and store SHA-256 hashes. Acceptance requires a matching verified Auth identity and consumes the invitation atomically.
- Registration enquiries keep their existing demo persistence. The schema contains exactly 18 application tables.
- Current attendance supports present, absent and excused. Unmarking deletes the current row and preserves a history transition with a NULL endpoint.

## Files created or updated in this phase

| File | Scope |
| --- | --- |
| supabase/config.toml | CLI-generated local stack configuration, PostgreSQL 17, automatic seeding disabled |
| supabase/.gitignore | CLI-generated ignores for temporary linking state and local environment files |
| supabase/migrations/20261112001125_academy_tables.sql | All 18 tables, tenant and role-qualified foreign keys, uniqueness, checks and range exclusions |
| supabase/migrations/20261112001131_academy_integrity.sql | Locks, capacity checks, immutable snapshots, versions, lifecycle guards and FK/query indexes |
| supabase/migrations/20261112001137_academy_security.sql | Membership helpers, 19 policies, client grants and RLS on all tables |
| supabase/migrations/20261112001143_academy_operations.sql | Typed mutation functions, invitation processing, attendance history and append-only audit events |
| supabase/tests/database/academy_security.test.sql | 60 pgTAP assertions with synthetic Auth users, authenticated/anonymous roles and two isolated academies |
| docs/PHASE-2.1-ARCHITECTURE.md | Approved decisions, existing ER diagram and table plan, local implementation boundaries |
| docs/PHASE-2.1-RLS-MATRIX.md | Three attendance statuses, actual direct-write restrictions and broader verification catalogue |
| docs/PHASE-2.1-IMPLEMENTATION-REPORT.md | This report |

Existing uncommitted application work was preserved. An ignored .local-dev/sql-parser directory holds pglast 7.22 used for syntax validation. Application dependencies were preserved.

## Mutation surface

Every exposed mutation derives the current actor from Auth and active database memberships. Functions use a fixed empty search_path and schema-qualified application objects. Academy coordination locks serialize related capacity, invitation and attendance operations. Clients receive execution privileges on typed operations. Bootstrap is restricted to the operator/service role. Private write helpers have execution revoked from browser roles.

- `academy_bootstrap`
- `academy_set_membership`
- `academy_save_coach`
- `academy_save_swimmer`
- `academy_save_group`
- `academy_assign_coach`
- `academy_transfer_swimmer`
- `academy_end_assignment`
- `academy_schedule_rule`
- `academy_end_schedule_rule`
- `academy_create_session`
- `academy_generate_sessions`
- `academy_session_status`
- `academy_amend_roster`
- `academy_substitute_coach`
- `academy_revoke_session_coach`
- `academy_issue_invitation`
- `academy_revoke_invitation`
- `academy_list_invitations`
- `academy_accept_invitation`
- `academy_revoke_guardian`
- `academy_mark_attendance`
- `academy_save_note`
- `academy_publish_note`
- `academy_delete_note`

Read helpers cover current identity, scoped roles, Coach assignments, verified Parent links and historical session eligibility. Their private schema is outside the configured Data API schemas.

## Security behavior

All 18 tables enable RLS. Seventeen tables have scoped SELECT policies. Invitation storage has an explicit denial policy and no client SELECT grant. A redacted Admin-only listing function exposes invitation metadata. Profiles have self-read and display-name-only update access. All operational writes use the typed functions and receive no direct browser DML grants.

Composite tenant foreign keys prevent cross-academy references. Fixed-role composite keys bind coaches, guardians and verification actors to the required membership role. Effective assignments preserve historical snapshots. Primary coach and nonempty bounded rosters are checked with deferred constraints. Current attendance is unique per roster and swimmer/session.

Attendance requests carry an actor-bound fingerprint, expected roster attendance version and request UUID. Receipts persist successful no-ops as well as changes. Matching authorized retries return their original result. Changed marks append immutable history in the same transaction. Closed-session Admin corrections require a reason.

Notes default to internal. Only Admin publication makes them parent-visible. Editing content resets publication. A still-active Coach can read their unrevoked historical session snapshots. Current swimmer and note access requires a current assignment or current/future operational roster.

Audit logs are append-only, use typed same-tenant targets and restrict action/detail keys. Credentials, invitation tokens, recipient emails and note bodies are excluded from audit details. Trusted owner fixture writes require operator accountability. End-user writes are audited by the controlled functions and triggers.

The first real Shark Aquatics Admin requires separate authorization, a verified owner Auth UUID and an operator invocation of academy_bootstrap. The migrations create no users or tenant records.

## Commands and results

| Command | Outcome |
| --- | --- |
| docker info --format '{{.ServerVersion}}' | Failed, Linux engine named pipe unavailable |
| supabase --version, cached CLI binary | 3.1.0 |
| supabase init | Completed earlier in this phase, local configuration generated |
| supabase migration new with each of the four migration names | Completed earlier in this phase, versioned filenames generated by CLI |
| supabase start | Failed with DockerLifecycleInspectError |
| supabase db reset --no-seed | Failed with LocalDbRunningError, target explicitly local 127.0.0.1:54322 |
| supabase test db | Failed with DbConnectError, ECONNREFUSED 127.0.0.1:54322, no assertions executed |
| npm test | Passed, 48 tests |
| npm run lint | Passed |
| npm run typecheck | Passed |
| npm run build | Failed with Turbopack CSS worker process exit, including retry outside sandbox |
| npm run build -- --webpack | Passed outside sandbox, all 12 static pages generated |
| Production browser smoke | Passed using SMOKE_ORIGIN=http://127.0.0.1:3105 and node scripts/browser-smoke.mjs, all route/workflow and 320–1440px checks |
| pglast parse_sql for four migrations and pgTAP script, parse_plpgsql for procedural functions | Passed, syntax validation only |

The cached CLI binary was C:/Users/ASUS/AppData/Local/npm-cache/_npx/a2642d082f752488/node_modules/@supabase/cli-windows-x64/bin/supabase.exe. The pinned npx invocation could not resolve registry.npmjs.org in the sandbox, so the cached 3.1.0 binary was used. Its initial sandbox run was blocked by writing CLI telemetry state. Local-only checks outside the sandbox reached the Docker errors listed above.

The exact Docker failure was `failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine`, followed by `open //./pipe/dockerDesktopLinuxEngine: Le fichier spécifié est introuvable.`

The initial Webpack run encountered an output-folder permission error in the sandbox. The successful retry used the same application source and the existing Webpack flag. The build also warned about an unrelated package-lock.json in the parent Desktop directory.

## Test coverage and remaining validation

The authored 60-assertion pgTAP suite covers RLS flags, anonymous access, cross-tenant reads/mutations and foreign keys, role-qualified links, privilege escalation, Coach scoping, Parent history cutoffs and notes, additive memberships, overlapping allocations, duplicate dated sessions, all three attendance marks, unmarking, correction history, uniqueness, idempotency, stale versions, closed-session reasons, immutable audit/history, exact invitation lifetime, expiry, wrong recipients, replay and last-Admin protection. Fixtures use fictional .invalid identities and execute inside a rollback transaction.

The RLS document retains a larger target catalogue. Multi-connection race tests, query plans at representative volumes, DST edge cases and complete destructive/account-deletion coverage remain pending. The static parser cannot establish database object resolution or runtime permissions. Database-backed assertions have no pass result yet.

## Next steps

1. Start Docker Desktop with its Linux engine and confirm docker info succeeds.
2. From this repository run the pinned CLI locally with supabase start, supabase db reset --no-seed and supabase test db. Inspect and fix every migration or test failure before requesting remote approval.
3. Run additional concurrent transaction and query-plan tests from the RLS catalogue. Review the privileged function surface and generated schema together.
4. Confirm operational attendance windows, offline guardian verification and retention/anonymization procedures.
5. Obtain explicit approval before applying any schema to academy-os-dev or provisioning a real administrator.
6. Implement the database-backed application adapter in a later approved phase. Current workspace UI still uses mock services and its existing Present/Absent controls. SQL excused support is ready for that future adapter.

All database commands targeted the disposable local stack. Remote migrations, real account provisioning, application deployment, commits and pushes are outside this completed local stage.
