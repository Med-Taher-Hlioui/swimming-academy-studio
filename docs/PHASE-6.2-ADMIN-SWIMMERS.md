# Phase 6.2 — Admin Swimmers

## Implementation

The Swimmers directory and profile use the existing server-rendered Admin workspace and authorized repository. They do not create a client-side or in-memory swimmer store. Listing requests are scoped by the configured academy and Admin membership, use exact row counts, and fetch bounded 25-row pages. Search, level, status and page state are query parameters. Stale pages are clamped after a filter reduces the result set.

The profile reads the swimmer and private birth date through Admin repository operations. It also displays group assignment history, derives coaches through current group assignments, shows guardian contacts separately from verified Parent relationships, and presents subscription, monthly observation, document, attendance and note/history information through existing repositories. Existing optimistic row versions, server actions, database authorization and RLS remain the mutation boundary.

Admin can create and edit swimmers, set their level and enrollment status, edit birth date, archive and restore records, create/link/unlink guardian contacts, revoke an existing verified Parent relationship, assign an existing contact, update document receipt and Parent visibility, and navigate to the existing group assignment and subscription workflows. Creating a guardian contact from a swimmer profile now links it to that swimmer after the authorized contact-save operation. Archive/restore returns to the corresponding archived/current filter so the result remains visible.

The interface has French labels, labelled controls, keyboard-readable table structure, visible save feedback, loading fallback, empty states, and mobile single-column layouts. The table remains horizontally scrollable on narrow screens and hides lower-priority columns at phone widths.

## Backend and security audit

- `swimmers` are academy-owned records with name, required level, active/trial status, `archived_at` and `row_version`. The existing save RPC enforces Admin authorization and version checks; no migration was changed.
- Guardian contacts and contact-to-swimmer links are distinct from `guardian_swimmers`. A contact link alone does not grant Parent access. Verified relationships are created through the existing invitation acceptance flow; this page only reads or revokes them.
- Swimmer-to-group assignments are dated records. Coaches are derived through dated coach-to-group assignments; this UI does not add a direct swimmer-coach relationship.
- Subscription and document records continue to use their existing authorized Admin operations. Monthly statuses remain observations (`paid`, `pending`, `unpaid`, `unknown`, and recorded blank), not cash or balances. Document status editing does not upload files.
- Parent visibility controls and published Parent projections remain separate from internal data. Existing Parent repository/RLS tests are unchanged and pass.
- The application contract currently implements Admin and Parent workspaces. Although the database schema has a `coach` membership role and Admin can manage coach/group assignments, there is no Coach workspace or Coach login in this app. This milestone does not claim Coach access was verified.
- The database has no unique constraint on swimmer display names. Names are not safe identifiers and may legitimately repeat; no duplicate-name block was invented in the UI. Database uniqueness/idempotency constraints continue to govern linked records.

## Validation

`tests/admin-swimmers.test.ts` covers supported query filters, rejection of repeated/invalid query values, search length bounding and page clamping. Existing backend tests cover swimmer validation, Admin/Parent authorization, tenant scoping, group assignment and Parent projections.

`scripts/admin-swimmers-smoke.mjs` is a local Edge DevTools Protocol smoke workflow. It requires the local synthetic Admin and Parent fixtures through `SHARK_MANAGEMENT_FIXTURES` and a local build/server. It exercises swimmer create/read/edit/reload, required-field validation, search/filter/empty state, guardian contact creation and association, group creation/assignment, archive prerequisites and archive/restore reload persistence, Admin denial for a Parent session, linked Parent visibility after a swimmer name update (then restores the original synthetic name), and responsive widths from 320px to 1440px. The script writes screenshots only to ignored `.local-dev/phase62/`.

Run the private local preview and its synthetic browser workflow with `node .local-dev/phase62-run-all.mjs`; it reads only the local `.local-dev` fixtures and does not contact a hosted Supabase project. Open `/admin/swimmers` after signing in to the local development Admin workspace. Screenshots are `swimmers-1440.png` and `swimmers-390.png` in `.local-dev/phase62/`.

## Limitations and next steps

- The smoke workflow uses synthetic records only. Do not enter real children's information in the local demo.
- A guardian contact can be linked or unlinked and a verified relationship can be revoked; this screen does not provision accounts or directly create verified Parent relationships.
- Group membership and subscriptions are managed on their existing Admin pages and linked from the profile rather than duplicated as separate mutation forms here.
- Document metadata is supported; document file upload and storage are not.
- Coach and Parent browser workflow checks remain separate from the Swimmers smoke script; existing automated role/isolation tests cover the current repository boundary, but no Coach portal exists.
- No schema deployment, remote write, commit, push or deployment was performed. Migration 9 was not modified.
