# Shark Academy OS — Phase 2 implementation report

Phase 2 implements server-side Admin and Parent contracts, validation and a local dry-run workbook importer. The six migrations, existing pgTAP suites, demo adapters and workspace pages are unchanged. The approved workbook billing periods are June through November **2026**.

| Files | Implementation |
| --- | --- |
| `src/features/academy/backend/server.ts`, `access.ts` | Per-request server-only entry point built on the existing Supabase SSR helper. Verified actor, active membership for the requested role, active academy, scoped transport and sanitized failures. |
| `src/features/academy/backend/repositories.ts`, `contracts.ts` | Typed Admin reads and controlled mutations for swimmers, private details, guardian contacts and links, subscription plans/terms, monthly statuses, documents, import review, groups, sessions and attendance. Parent reads expose verified children and the published subscription, month and document projections. |
| `src/features/academy/backend/validation.ts` | UUIDs, versions, strict dates, date ranges, names and emails, optional birth date and level, explicit phone normalization, status enums and billing period bounds. Prices use validated decimal strings with three fractional digits, and PostgreSQL stores exact snapshots. |
| `scripts/import/xlsx_reader.py`, `shark_import.py` | Bounded XLSX template validation, private typed source values, codebook and date normalization, duplicate candidates and quarantine, deterministic fingerprints and aggregate report. No database connection or apply flag. |
| `tests/academy-backend.test.ts`, `scripts/import/test_shark_import.py`, `check_local_provenance.py` | Backend unit tests, synthetic XLSX and redaction tests, and a two-connection PostgreSQL concurrency/rollback probe. |

An unrecognized or missing skill level is never filled in. The existing swimmer RPC requires an approved level, so the server returns `level_review_required` for a missing level and the preview quarantines these rows. Contacts are candidate records. Only the existing verified guardian relationship grants Parent access. Parent projections exclude private birth dates, raw markers, and import metadata. Admin summaries count recorded statuses, including SQL NULL separately from unknown; they do not report inferred revenue, balances or collections.

The reader preserves workbook cell values privately, including original status marker spelling and whitespace. Plan values 60, 70, 80, and 90 map to exact TND monthly prices. P, A, NP, dash and blank remain distinct. An X marks receipt; a blank document cell is unknown. Date début maps to the subscription start date. Invalid or ambiguous source values are held for review. The whole-workbook fingerprint, mapping version and preview digest identify a snapshot. Existing SQL enforces scoped idempotent provenance links. See the [import plan](SHARK-IMPORT-PLAN.md) for the transaction design and guarded recovery procedure.

## Local results

| Check | Result |
| --- | --- |
| Fresh isolated Supabase database | All six migrations replayed; stack stopped after validation. |
| Existing pgTAP | 117 passed: 60 baseline and 57 extension assertions. |
| SQL concurrency and rollback | Two sessions competed for the same approved source link and received one receipt. A conflicting fingerprint later aborted a transaction and removed the earlier write and its audit event. |
| Application and TypeScript backend tests | 59 passed: 48 existing and 11 new. |
| Python synthetic importer tests | 5 passed. |
| TypeScript and lint | Passed. |

The three-row synthetic workbook produced three quarantined rows and zero writes. Its report counted 13 blank monthly observations and one each of paid, pending, unpaid and unknown; one received document and four unknown document observations. Invalid markers were reported as exceptions, excluded from observation counts. Report counts describe source observations, including quarantined rows.

## Remaining work and security boundaries

- No frontend uses the repository yet. The transport was type-checked; role and publication behavior were tested at the repository and database levels, without an SSR session or UI integration test.
- Workbook apply, persistent whole-batch receipts and committed-batch compensation are designed in the import plan. The local SQL tests validate the provenance primitive, not end-to-end workbook application. Keep the apply path disabled until a single transactional operation and audited compensation are implemented and approved.
- Resolve missing skill levels and ambiguous identities, confirm the approved document checklist and private review storage, and rehearse recovery before any real import. A shared name or phone cannot authorize a merge or verify a guardian.
- No real workbook was read for this phase, no real records or accounts were created, no remote service was modified, and no deployment, commit or push was performed.

## Exact Phase 3 Admin integration prompt

> Implement Phase 3 of Shark Aquatics Academy OS in `C:/Users/ASUS/Desktop/swimming-academy-studio` after approval. Read the SHARK architecture, mapping, import plan, roadmap, Phase 1B and Phase 2 reports. Inspect the existing workspace/demo adapters, the server repositories, six migrations and security tests. Preserve existing uncommitted work.
>
> Wire only the Admin workspace to the verified server-side repository. Establish a request-scoped session, validate the selected academy against active Admin membership, and keep demo mode separate from authenticated data. Add a scoped dashboard, swimmer list and details, guardian contact management, subscription plans and terms, monthly status and document receipt management, and an import review interface. Use optimistic versions, meaningful redacted errors, loading and empty states, and explicit publication controls. Keep existing public pages and demo workflows available. Never expose raw workbook values, secrets, or unrestricted records to the client.
>
> Add synthetic end-to-end tests for authorization, cross-tenant rejection, stale writes, publication and dashboard reconciliation. Replay all migrations locally, run pgTAP, application tests, TypeScript and lint, and report the results. No workbook apply, real data or accounts, Parent login/workspace wiring, Coach functionality, remote Supabase changes, deployment, commit or push. Stop after local validation and reporting.
