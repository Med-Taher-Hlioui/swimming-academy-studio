# Shark Academy OS — Phase 1A architecture

## Existing application

Next.js 16.4.2, React 19.3, TypeScript and Supabase SSR are configured. The public homepage and /inscription are separate from the workspace layout. The workspace contains /dashboard, /swimmers, /groups, /attendance, /registrations, /settings and /shark-ai. Its AppShell, DemoProvider and academy service use fictional data via the mock repository. The content studio has its own memory repository. The Supabase browser/server helpers and proxy provide configuration and session refresh. The workspace layout has no server-side role gate. No application API route handlers were found. The public trial flow and workspace should be kept distinct from approved enrollment and parent access.

The four migrations define 18 tables. The tables migration covers tenant and identity, swimmers and groups, time-bounded assignments and scheduling, session snapshots and attendance, invitations, guardians, notes and audit. Integrity triggers guard capacity, eligibility, consistent tenant references and immutable history. Security applies RLS for Admin, Coach and verified Parent scopes. Operations expose controlled RPCs for saving swimmers/groups, transfers, scheduling, attendance, invitation lifecycle, guardian revocation and note publication. The pgTAP suite already checks several role boundaries, cross-tenant access and historical attendance. Database runtime results are tracked in the roadmap.

## Proposed extensions

| Entity | Purpose and access |
| --- | --- |
| swimmer_private_details | Birth date and restricted registration details, keyed by academy and swimmer. Add parent-safe DTOs only if approved. |
| registrations | A separate enrollment lifecycle is deferred pending requirements. The workbook start date belongs to the subscription. |
| guardian_contacts, swimmer_guardian_contacts | Academy-scoped contact candidates and associations, admin only. Link to the verified account relationship through the existing invitation workflow after identity checks. |
| subscription_plans, swimmer_subscriptions | Academy plan catalog and dated assignments. Plan code mapping is explicit and versioned. |
| subscription_monthly_statuses | One confirmed status per subscription and month. Actual payment transactions require separate evidence and a distinct entity if needed. |
| registration_document_statuses | Document type, status and review metadata, admin only by default. Store receipt status. Approved status projections are available to linked Parents. |
| import_batches, import_source_links, import_review_items | Approved run metadata and stable source-to-target mappings. Keep raw workbook and private review files outside application storage and Git. |

Use compound tenant foreign keys, scoped uniqueness, RLS on exposed tables, explicit grants and safe controlled mutations with audit events. Do not broaden existing row or column access. Use source-backed nullability or an approved pending-level model. Current swimmer creation requires a level and defaults status to active, so the importer cannot safely call it with inferred values.

## Services

Admin workspace resolves the authenticated account and active academy Admin membership on the server. Reuse existing swimmer, group and attendance RPCs with validated inputs and optimistic versions. Add scoped repositories for contacts, registration, subscriptions and documents. Compute dashboard statistics from approved records. Isolate admin dry-run and apply operations with safe error codes and aggregate logs.

Parent workspace requires confirmed authentication, an active Parent membership and a verified child link. Reuse tokenized invitations with approved historical visibility and revocation. Parent reads use restricted projections for child summary, approved subscriptions, monthly statuses and document receipt, authorized schedules and attendance, and published notes. Pending contacts do not authorize access. Recheck tenant and role in operations and rely on RLS as an independent boundary.

Coach schema and existing role policies remain available for later requirements discovery.

See the [Phase 1A schema and access matrix](SHARK-SCHEMA-EXTENSIONS.md) for keys, visibility and controlled mutations.

## Phase 2 server boundary

The SSR entry point in src/features/academy/backend/server.ts creates a per-request transport from the existing cookie-aware Supabase helper. It verifies the user through Auth, then checks a live membership in the requested academy and role, plus active academy status. Data queries filter the verified tenant and use invoker views/RLS. Controlled mutations call existing SQL RPCs with the verified tenant and no service role. Responses expose stable error codes. Exact monthly prices use decimal strings at the service boundary and PostgreSQL numeric in storage.

Admin repository contracts cover dashboard counts, swimmer and private details, contact candidates and verified links, subscription plans/terms, monthly observations, document receipts, import review, groups, sessions and attendance operations. Parent DTOs use a verified guardian membership filter and the existing published-read projections. No workspace calls these services yet; the demo providers remain in place. The workbook dry run is separate, runs without Supabase, and uses the confirmed 2026 billing periods.