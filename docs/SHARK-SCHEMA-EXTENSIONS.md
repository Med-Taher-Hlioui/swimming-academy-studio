# Shark Academy OS — schema extensions

Phase 1B implements the approved design through two additive migrations. See the [implementation report](SHARK-PHASE-1B-REPORT.md) for the exact operation names, validation and remaining decisions.

| Table | Keys and behavior |
| --- | --- |
| guardian_contacts | UUID and academy_id, display name, optional validated phone/email, archive timestamp, row version. Contact matches are suggestions and a phone number can belong to multiple contacts. |
| swimmer_guardian_contacts | Composite primary key (academy_id, swimmer_id, contact_id). Composite foreign keys to swimmers and contacts. Supports siblings and multiple contacts. Existing guardian_swimmers continues to hold verified Parent access. |
| swimmer_private_details | Primary key (academy_id, swimmer_id), optional birth_date, row version. Admin-only. |
| subscription_plans | UUID, academy_id, unique tenant plan code, display label, nonnegative monthly_price_tnd numeric(12,3), active flag, row version. Initial approved codebook has four monthly prices. |
| swimmer_subscriptions | UUID, academy_id, swimmer_id, plan_id, immutable monthly_price_tnd snapshot, nullable starts_on and ends_before, lifecycle/review state, parent_visible flag default false, row version. Composite foreign keys to swimmer and plan. Validate dates when present. Keep historical terms when plan prices change. Hold conflicting terms or uncertain ownership for review. |
| subscription_monthly_statuses | UUID, academy_id, subscription_id, billing_year, billing_month, nullable source_code, nullable normalized_status, parent_visible default false, row version. Unique (academy_id, subscription_id, billing_year, billing_month). Composite foreign key to subscription. Require an explicit valid year and month 1–12. |
| registration_document_statuses | UUID, academy_id, swimmer_id, document_type, nullable source_code, status, parent_visible default false, row version. Unique (academy_id, swimmer_id, document_type). Composite foreign key to swimmer. Stores receipt status only. |
| import_batches | UUID, academy_id, source digest, mapping version, approved billing year when present, state, actor membership, timestamps, preview fingerprint and approved selection digest. Aggregate reporting and apply state are deferred to Phase 2. |
| import_source_links | Academy-scoped stable source entity UUID and typed composite target references, with an exactly-one-target constraint and uniqueness for each mapped source entity. Map only entities that need persistent source identity. Same-target and same-fingerprint replay is idempotent. Changed fingerprints or targets require review. |
| import_review_items | UUID, academy_id, batch_id, opaque source row key, reason codes, resolution and reviewer membership. Composite foreign keys to batch and reviewer. Actual workbook values and decisions containing personal data stay in the private review artifact. |

All UUID targets referenced across rows expose a matching unique tenant key. Foreign keys include academy_id even where IDs are globally unique. Index tenant-leading foreign key and lookup columns, including swimmer subscription and active verified guardian lookups. Reuse the existing academy, verified guardian and membership tables. A separate append-only audit companion keeps the original audit allowlist intact. A separate registration lifecycle can wait for confirmed requirements.

## Monthly source and effective state

An imported cell records its original source token in source_code. Normalize trimmed/case-folded P/A/NP and the confirmed ASCII dash for matching while preserving original spelling and whitespace. Unsupported tokens go to review. P maps to paid, A to pending, NP to unpaid, dash to unknown, and a truly blank cell to SQL NULL for both fields. A row with NULL means a reviewed source blank for an approved period. An absent row means no observation was created. A null value and the explicit unknown state must remain distinct in query results and parent projections.

On import, validate source/normalized pairs transactionally. Admin corrections update the effective normalized status and record actor, version, reason and old/new status. They preserve the original token and its provenance. A source-less manual entry can have a NULL source_code and a non-NULL effective status. Design constraints around origin and correction metadata so these states are distinguishable. Use the append-only companion audit with structured values and the existing immutability guard. Never copy names, contact details or raw workbook rows into audit events.

Parent visibility is explicit on the subscription and each monthly or document row. Changing an approved row requires renewed publication review. A parent status projection returns approved effective values and periods. It excludes raw codes, review metadata and finance internals. An absent start date remains NULL. Apply a monthly observation only after confirming the year, selected subscription and applicable period. Flag a mismatch with known subscription dates for review.

The workbook tracks statuses only. Catalog and historical monthly prices support plan reporting. Paid, pending, unpaid, unknown and blank counts can be reported separately. Amount collected, amount due and balances require independent transaction data. Transaction tables are outside this extension.

## Access and controlled operations

| Data | Active academy Admin | Active verified Parent | Coach and anonymous |
| --- | --- | --- | --- |
| Swimmer and guardian contacts | Scoped management | Linked-child summary via existing verified relationship. Contact candidates excluded. | Existing permissions for existing swimmer fields only. |
| Birth date | Scoped read and correction | Excluded from proposed projection | Excluded |
| Subscriptions/months | Scoped management and publish/revoke | Published rows for own verified children only, with published parent subscription required for months | Excluded |
| Documents | Scoped management and publish/revoke | Published receipt status for own verified child | Excluded |
| Imports, provenance and audit | Scoped preview metadata, approval and history; apply is deferred | Excluded | Excluded |

RLS applies to every exposed table, with explicit grants and default-deny writes. For mixed Admin/Parent fields, prefer private base tables plus narrow authenticated RPC projections. Grant execute only to authenticated callers where required, using invoker wrappers over schema-qualified private definer helpers with fixed empty search_path and explicit tenant/role/ownership checks. Any bypass-capable definer requires review and caller checks inside the operation. Reuse existing role checks and the verified guardian link, including active membership and revocation. Financial history visibility follows publication, with any further cutoff requiring owner approval. An independently granted Admin role retains its own scoped rights.

Proposed operations: save/archive contact, link/unlink contact candidate, update private details, save plan, open or supersede subscription, record/correct monthly status, update document status, publish/revoke parent-visible rows, review/approve import and link source provenance, and read parent projections. Validate identifiers and states on the server and in SQL. Require optimistic versions on updates, lock publication and correction operations against concurrent changes, and write audit events in the same transaction. Use scoped summaries for Admin reporting. [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)

## Security test plan

Use synthetic fixtures across two academies and two families. Test scoped Admin positives and foreign-tenant negatives for reads, RPCs and composite FKs. Test verified, unverified, revoked and unrelated parents with published/unpublished subscriptions, months and documents, and confirm raw/private columns cannot be read via Data API or RPC. Test Coach, anonymous and direct table writes. Test unique billing periods, invalid year/month, explicit unknown vs source blank vs no observation, code preservation through a correction, immutable price snapshots, transactional audit and stale versions. Test repeat apply, approval mismatch, billing-year omission, cross-tenant reference, concurrent apply and guarded rollback. Keep all 60 baseline tests green. [Supabase pgTAP guidance](https://supabase.com/docs/guides/database/postgres/testing-row-level-security)

## Phase 1B implementation notes

The migrations add source-batch foreign keys to monthly and document rows and preserve original source markers across corrections. A monthly import needs an approved batch whose year matches the period and whose selection includes monthly data. Document imports only accept the source receipt marker or an unknown blank. Review metadata uses opaque keys, digests and fixed reason codes. Raw review artifacts stay outside these tables. The typed audit companion records safe metadata for mutations, including old and new monthly status and publication changes. No existing RLS policy or operational RPC was changed.

The application-facing contract is Admin-only invoker views plus controlled mutation RPCs, and three Parent read RPCs. There is no workbook apply, rollback runner, account creation or Coach workflow in Phase 1B. Import application, concurrent replay and guarded rollback tests remain Phase 2 work.
