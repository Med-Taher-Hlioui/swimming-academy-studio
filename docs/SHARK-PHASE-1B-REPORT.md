# Shark Academy OS — Phase 1B implementation report

Phase 1B adds the Admin and Parent database foundation. The four original migrations were left intact. No real records or accounts were created, and no remote service was changed.

| Migration | Purpose |
| --- | --- |
| `20261112001200_shark_extension_tables.sql` | Tenant-scoped tables, keys, checks, indexes, audit storage, RLS and read grants. |
| `20261112001201_shark_extension_operations.sql` | Codebook and integrity triggers, optimistic versioning, audit capture, Admin views and controlled RPCs. |

| Data | Implemented fields and behavior |
| --- | --- |
| `guardian_contacts`, `swimmer_guardian_contacts` | Name, optional normalized phone/email, archival, candidate links to swimmers. Contact links cannot confer Parent access. |
| `swimmer_private_details` | Restricted nullable birth date keyed by academy and swimmer. |
| `subscription_plans`, `swimmer_subscriptions` | Tenant plan code, label, active flag and exact TND price. Terms carry an immutable price snapshot, nullable start and exclusive end, review/confirmed/ended lifecycle, and explicit publication. |
| `subscription_monthly_statuses` | Subscription ID, explicit year/month, nullable source batch/code and effective status, publication, correction reason and version. Unique per academy, subscription and period. |
| `registration_document_statuses` | Swimmer and document type, nullable source batch/code, receipt status, publication and version. No files. |
| `import_batches`, `import_review_items`, `import_source_links` | Source, preview and approval digests; mapping version; optional billing year; approval actor/time; opaque review keys, reasons and resolution; idempotent typed source links. |
| `academy_extension_audit` | Append-only actor, entity and target IDs, operation, version, status/visibility changes, and controlled correction reason. No contact details, birth dates or workbook contents. |

The codebook recognizes monthly Formule prices 60, 70, 80 and 90 TND. A monthly source marker of P, A, NP or ASCII dash maps to paid, pending, unpaid or unknown. The original nonblank token is retained; a blank observation remains SQL NULL, and an absent observation has no row. A document source marker of X means received; a blank means unknown. A correction preserves the original source, records the old and new effective status, and withdraws publication. No transactions, actual collection totals, balances, methods or payment dates are represented.

| Access | Admin | Parent | Coach / anonymous |
| --- | --- | --- | --- |
| Contacts and birth date | Own academy through read views and write RPCs | Excluded | Excluded |
| Plans, terms and monthly statuses | Own academy; corrections and publication through RPCs | Published terms and published monthly rows under published terms for verified linked children; no raw codes | Excluded |
| Documents | Own academy; receipt updates and publication through RPCs | Published receipt status for verified linked children | Excluded |
| Import and audit | Own academy only | Excluded | Excluded |

Admin RPCs (`academy_` prefix): `save_guardian_contact`, `link_guardian_contact`, `save_swimmer_birth_date`, `save_subscription_plan`, `open_subscription`, `update_subscription_term`, `record_monthly_status`, `correct_monthly_status`, `save_document_status`, `publish_subscription_record`, `create_import_review`, `quarantine_import_row`, `resolve_import_exception`, `approve_import_review`, and `link_import_source`. Parent RPCs are `academy_parent_subscriptions`, `academy_parent_months` and `academy_parent_documents`. Public wrappers are invokers; internal definer operations use an empty search path and validate active role, tenant and, for Parent reads, the existing verified relationship. The Admin read views are invokers backed by base table RLS. Authenticated roles have no direct table writes. Existing guardian invitation and revocation operations remain the authority for Parent access.

## Validation

- Isolated local Supabase CLI 3.1.0 database: all six migrations applied from scratch on loopback. Both pgTAP files passed: 60 baseline plus 57 extension assertions (117 total). The local stack was stopped afterward.
- Extension pgTAP covers the four plan mappings, monthly and document codebooks, price snapshot immutability, period validation, uniqueness, composite tenant keys, scoped Admin reads and writes, revoked and unrelated Parent access, publication, anonymous and Coach denial, source replay, review approval, corrections and structured auditing.
- Application tests: 48 passed using a temporary compilation directory. TypeScript (`tsc --noEmit --incremental false`) and lint (`npm run lint`) passed.

## Compatibility and remaining decisions

The existing frontend and its demo adapters are unchanged. The new read views and RPCs are additive; the frontend does not yet call them. The import migration records approval and provenance but does not apply workbook rows or provide rollback execution. It does not seed live plans or create Auth identities. June–November's billing year was pending at Phase 1B. The owner confirmed 2026 in Phase 2; Phase 1B fixture years were synthetic only. Unclear identity matches, conflicting terms, uncertain subscription ownership and unmapped values stay in review. Confirm the production document checklist, the secure storage and retention of review artifacts, and any additional financial history cutoff before production use. Financial reports can count recorded statuses and describe catalog/snapshot prices; collections and balances require independently confirmed transaction data.

## Exact recommended Phase 2 implementation prompt

> Implement Phase 2 of Shark Academy OS in `C:/Users/ASUS/Desktop/swimming-academy-studio`. Read the SHARK mapping, architecture, import plan, roadmap, schema extensions and Phase 1B report first. Inspect the six migrations and both pgTAP suites. Preserve all uncommitted work.
>
> Build typed, server-only Admin and Parent repositories over the Phase 1B views and RPCs, using the authenticated caller's Supabase session. Validate tenant IDs, row versions, authorization and inputs at the server boundary; retain all SQL enforcement. Map SQL errors to safe errors. Parent readers must return only the approved projections. Leave the current frontend and demo behavior intact.
>
> Build a local-only importer and synthetic fixture workbook for a dry run, review, approved apply and guarded rollback. Preserve original source values in a private artifact and distinguish blank, unknown, and absent observations. Quarantine duplicate or ambiguous identities and unconfirmed subscription terms; never match solely by contact details. Derive stable source IDs and fingerprints. Bind apply to the approved workbook, preview, mapping version, selection, academy and actor; require an explicitly confirmed year for selected monthly periods. Use narrow transaction-scoped database operations where needed. Implement replay idempotence, conflict handling, audit, and rollback that refuses to overwrite later edits. Do not generate transactions, accounts, or verified guardian links.
>
> Test synthetic replay, stale approval, tenant isolation, unauthorized writes, quarantine, missing year, atomic apply, concurrent replay, and rollback refusal. Replay all migrations on an isolated local Supabase database; run all pgTAP and application tests, TypeScript and lint. Document filenames, runbook, test results and remaining decisions. No real workbook import, real accounts, remote Supabase changes, deployment, Coach implementation, commit or push. Stop after Phase 2 local validation and reporting.
