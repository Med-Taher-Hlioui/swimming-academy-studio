# Phase 6.8 — Admin Documents (plan, awaiting approval)

Prepared 12 December 2026. Status: **complete 12 December 2026**. Approved plan below, implementation report at the end.

Scope from `PHASE-6-UI-REDESIGN-PLAN.md` (item 8): receipt/status and publication management using current records. File upload and storage stay a separate future capability.

## Summary

An Admin gets one `/admin/documents` list showing, per swimmer, which documents are received, missing, rejected, expired or expiring within 30 days. A Parent sees the same status for their own child, only for documents the Admin has published. The existing `private.registration_document_statuses` table is reused. One nullable column (`valid_until`) and three functions are added in a single additive migration.

## What exists today

| Piece | Current behaviour |
| --- | --- |
| `private.registration_document_statuses` | One row per academy × swimmer × `document_type` (free code, `^[a-z][a-z0-9_]{0,39}$`). `status` in `received`, `unknown`, `missing`, `rejected`. `parent_visible` flag. `row_version`. Optional import source. |
| `academy_save_document_status` | Admin only. Creates or updates a status. **Any change resets `parent_visible` to false.** |
| `academy_publish_subscription_record(...,'document',...)` | Admin only. Publishes or hides one document status to Parents. |
| `academy_parent_documents` | Parent only. Returns `document_type, status` for published rows of a verified child, within the relationship's history cutoff. |
| `public.academy_admin_registration_document_statuses` | Admin read view (`security_invoker`). |
| App | Only two types are wired: `certificate` ("Certificat") and `extract` ("Extrait"), from the workbook import. Shown on the Admin swimmer page and as counts on the Overview. Parent child page shows a "Statut des documents communiqué" card. |
| Public `/inscription` page | Asks families for: ID copy or birth extract, ID photo, medical certificate, legal guardian authorisation (minors). |

## Document catalogue (proposal)

Codes stay in the existing free-text column, so no data migration is needed. The catalogue lives in application code (one list, French labels), validated by the existing database pattern.

| Code | French label | Required | Expires | Source |
| --- | --- | --- | --- | --- |
| `registration_form` | Fiche d'inscription | Yes | No | Requested for this phase |
| `certificate` | Certificat médical de non-contre-indication | Yes | Yes | Existing code (workbook "Certificat") |
| `photo_consent` | Autorisation de droit à l'image | Yes | No | Requested for this phase |
| `insurance` | Attestation d'assurance | Yes | Yes | Requested for this phase |
| `extract` | Pièce d'identité ou extrait de naissance | Proposed: yes | No | Existing code (workbook "Extrait"), public list |
| `photo` | Photo d'identité | Proposed: optional | No | Public list |
| `guardian_authorization` | Autorisation du responsable légal | Proposed: yes for minors only | No | Public list |

## Statuses

Stored values stay as they are. The **displayed** status is derived in one pure function, so it is the same for Admin and Parent and is unit-tested.

| Displayed status | Rule | Counts as "à régulariser" |
| --- | --- | --- |
| Reçu | `received`, and `valid_until` empty or more than 30 days away | No |
| Expire bientôt | `received` and `valid_until` between today and today + 30 days (inclusive) | Yes |
| Expiré | `received` and `valid_until` before today | Yes |
| Manquant | `missing`, **or** a required type with no row at all | Yes |
| Refusé | `rejected` | Yes |
| À vérifier | `unknown` (blank cells from the workbook import) | No, separate filter |

- "Today" is the academy's local date (`Africa/Tunis`), the same as the Overview.
- A document is valid through its `valid_until` day and expired from the next day.
- "Expiré" is never stored, so nothing has to run at midnight and nothing drifts.

## Who sees what

| Role | Sees | Can change |
| --- | --- | --- |
| Admin | Every status of every swimmer in their own academy, published or not, with expiry dates | Status, expiry date, publication |
| Coach | Nothing in this phase | Nothing |
| Parent | Only published statuses of their own verified children, within the relationship's history cutoff. Displayed status and expiry date. | Nothing (read-only) |
| Anonymous or another academy | Nothing | Nothing |

- A required document with no row is shown to the Admin as "Manquant", but **not** to the Parent, because an absent record is not a published fact (same rule as monthly statuses today).
- Changing a status **or** an expiry date unpublishes the record, as status changes already do. The Admin republishes on purpose.

## Database change (one additive migration)

File: `supabase/migrations/<timestamp>_document_expiry.sql`

1. `alter table private.registration_document_statuses add column valid_until date;` (nullable; existing rows keep `null`).
2. `academy_save_document_expiry(p_academy, p_swimmer, p_type, p_expected, p_valid_until)`: private function plus public wrapper, Admin only through `private.require_admin`, optimistic `row_version` check, resets `parent_visible`. Same grant pattern as the hardening migration.
3. `create or replace view public.academy_admin_registration_document_statuses` with `valid_until` appended (existing columns unchanged, still `security_invoker`).
4. `academy_parent_document_statuses(p_academy, p_swimmer)` returning `document_type, status, valid_until`: same filters as `academy_parent_documents`. The old function stays untouched.

pgTAP file: `supabase/tests/database/document_expiry.test.sql`
- Admin sets and clears an expiry date; stale `row_version` is rejected.
- Parent, coach and another academy's Admin cannot set an expiry.
- Changing the expiry unpublishes the record.
- Parent function returns only published rows of their own verified child, with `valid_until`; another family's child and unpublished rows return nothing.
- Existing 307 assertions still pass.

## Screens

| Screen | Change |
| --- | --- |
| Admin navigation | New "Documents" link (`/admin/documents`), added to the allowed-section map |
| `/admin/documents` (new) | Counters per status. Filters: état (Tous, **À régulariser** = manquant + refusé + expiré + expire sous 30 jours, À vérifier), type de document, groupe, recherche nageur. One row per swimmer with a column per required type (status + expiry date). On 375 px, one card per swimmer listing its documents. Each swimmer opens an edit panel: status, expiry date, publish to parent. 25 rows per page like the other directories. |
| Admin swimmer page (`/admin/swimmers?swimmer=`) | Documents block covers the whole catalogue and adds the expiry date field |
| Admin Overview | Documents card shows the "À régulariser" count with a link to the filtered list. The two old type counts become catalogue counts. |
| Parent child page | "Documents" card: French label, displayed status, expiry date. Unpublished and unrecorded types stay hidden. Also fixes the raw level ("beginner" → "Débutant") on that page. |

## Tests

Unit (`tests/admin-documents.test.ts`):
- Status derivation, including the boundaries: expiry today = valid, yesterday = expired, today + 30 = expiring, today + 31 = received.
- A required type without a row shows as "Manquant" for Admin and is absent for Parent.
- The "À régulariser" filter returns exactly missing, rejected, expired and expiring.
- Parent projection exposes only published fields; unknown types and unpublished rows are dropped.
- Repository calls use the expected RPC names with the academy pinned, and reject unknown document codes.
- French labels exist for every catalogue code and status.

Browser (local, synthetic data via an updated `scripts/phase673-fixtures.mjs` or a new `phase68` fixture): the list, the filter, editing status and expiry, publishing, and the Parent card at 375 px and 1280 px.

## Out of scope

File upload or storage, automatic reminders or notifications (Phase 10), Coach access, academy-configurable catalogue.

## Approved decisions

1. **Catalogue:** all 7 types. Required for everyone: registration form, medical certificate, photo consent, insurance, ID or birth extract. Optional: ID photo. Guardian authorisation is required for minors, and for swimmers with no recorded birth date.
2. **Expiring types:** medical certificate and insurance only.
3. **Parent visibility:** Parents see only statuses the Admin has published. Unrecorded or unpublished items stay hidden.
4. **Republishing:** any change of status or expiry date unpublishes the record.
5. **Codes:** `certificate` and `extract` are reused, so imported data keeps working.

## Implementation report (12 December 2026)

### Delivered

| Area | Files |
| --- | --- |
| Migration | `supabase/migrations/20261212103000_document_expiry.sql`: `valid_until` column, `academy_save_document_expiry` (Admin only, certificate and insurance only, unpublishes on change), Admin view with `valid_until` appended, `academy_parent_document_statuses` (published rows of a verified child) |
| pgTAP | `supabase/tests/database/document_expiry.test.sql` (21 assertions) |
| Rules | `src/features/academy/documents/rules.ts`: catalogue of 7 documents, displayed status, minors rule, "À régulariser" filter, Parent projection, academy summary |
| Backend | `backend/repositories.ts`: `listAllDocuments`, `listPrivateDetails`, `saveDocumentExpiry`; Parent reads `academy_parent_document_statuses`. `backend/contracts.ts`: `valid_until` types |
| Admin | New `/admin/documents` (`admin/documents/documents.tsx`, `model.ts`): counters, filters (state, document, group, search), one card per swimmer, editor for status, expiry date and publication. Navigation link. Overview documents card shows the "À régulariser" counts. Swimmer page shows a read-only checklist linking to the editor. `admin/actions.ts`: `documentExpiry` operation, return to the Documents list with filters kept |
| Parent | Child page "Documents d'inscription" card: published documents only, French labels, expiry date. Level shown in French ("Débutant") |
| Tests | `tests/admin-documents.test.ts` (11 tests) |

Change from the plan: the swimmer page shows a read-only checklist with a "Gérer les documents" link instead of its own edit forms, so documents are edited in one place.

### Verification

| Check | Result |
| --- | --- |
| `npx supabase migration up` (local) | Applied `20261212103000_document_expiry.sql` |
| `npx supabase test db` | **328/328 pass** in 5 files (307 existing + 21 new) |
| `npm test` | **123/123 pass** (112 existing + 11 new) |
| `npm run lint`, `npm run typecheck`, `npm run build` | Pass |
| Browser (Admin list and filter, status and expiry edit, publication, Parent card) | Checked by the owner on the local app with the synthetic accounts; reported working |

Not verified by an automated browser run in this phase: the 375 px and 1280 px layout checks were done by the owner, not recorded with screenshots.

### Open items

- File upload and storage, reminders and Coach access stay out of scope (Phase 10 covers notifications).
- Originals of modified files are in `.phase-6.8-backup/`; delete the folder when no longer needed.
