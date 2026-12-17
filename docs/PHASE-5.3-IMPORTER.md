# Phase 5.3 — Local review and atomic importer

The incremental implementation and fresh replay results in `PHASE-5.4-READINESS.md` supersede the initial create-only restriction and pending-replay notes below.

Prepared on 14 November 2026. All database execution in this phase uses synthetic fixtures in the disposable local Docker database. Real workbook values remain in the ignored `.local-dev/phase53` review package.

## Owner review package

Open `.local-dev/phase53/OWNER-REVIEW.html` in a desktop browser. This self-contained French interface has no network dependencies, forms submitted to servers, telemetry or browser-local persistence. Save decisions with its JSON download button and load that JSON to resume. Closing the page without saving loses edits.

The initial package contains 31 held rows. Each row shows its original Excel coordinates, raw values and cell types separately from proposed fields. It covers levels, identity, guardians, primary phone selection, birth dates, subscription starts and possible duplicates. Original source cells remain immutable. The compiler independently compares them with the workbook bytes and checks the source SHA-256.

The interface counters describe review decisions. Final reconciliation and validation occur in `review_manifest.py`. This local interface is a review tool containing sensitive data and must remain in the private directory.

### Required owner decisions

- Assess all 31 swimming levels and confirm enrollment status. The existing schema requires `beginner`, `developing` or `advanced`. `unassigned` remains a visible review value and blocks compilation. Supporting null levels later requires a separately reviewed schema change plus coordinated repository, UI and assignment-validation changes.
- Confirm one incomplete identity and two approximate identity pairs. Birth dates and guardian candidates differ within those pairs. No automatic merge is proposed.
- Confirm retention or omission of guardian contacts. Seven source rows lack both guardian name and phone, including four with source ages indicating minors. Omission does not establish a verified Parent relationship.
- Confirm Tunisia as the country assumption for local phone numbers. Choose one primary number for each of three compound phone cells. Both original numbers remain in source evidence. The current contact model has one phone field.
- Resolve one ambiguous birth-date cell or explicitly retain an unknown date. Four further dates are absent. Preserve source ages, whose original reference date is unknown, without inferring birth dates from them.
- Confirm 23 unknown subscription starts or explicitly retain unknown starts. Do not infer starts from the first paid month.
- Payment handling is owner-approved. Exclude the 12 pre-start dash cells from operational monthly rows and preserve all 186 original markers in restricted evidence. The private package records the exact cells and workbook digest. Individual row decisions remain pending.

## Implementation

New source files are `scripts/import/review_manifest.py`, `build_owner_review.py`, `owner_review.html`, `test_review_manifest.py`, `check_atomic_workbook.py` and the candidate migration `supabase/migrations/20261114012211_atomic_workbook_import.sql`.

Existing workbook reader, mapping version 2.0, typed provenance and Academy OS mutation RPCs are reused. The compiler has no database connection. It outputs a candidate manifest only to `.local-dev` after all included and excluded rows have an explicit reviewed decision. Unrecognized markers require a mapping review.

The new migration adds three RLS-protected private tables for import receipts, immutable payment evidence and immutable import events. Authenticated academy Admins can read their academy's records. Browser callers cannot write these tables directly. Public apply and rollback wrappers invoke fixed-search-path functions that enforce verified Admin authorization, academy locking and tenant-scoped references. Internal snapshot helpers have no browser execution grant.

An approved import batch binds the exact manifest bytes by SHA-256 alongside the workbook digest, preview digest, mapping version and billing year. Apply is one PostgreSQL transaction. Entity creation, documents, monthly observations, raw payment evidence, provenance, audit events and receipt either commit together or roll back together. Exact retries reuse the applied receipt. Concurrent calls serialize through the academy lock.

The first release supports a create-only import into an empty destination academy. It does not merge swimmers or modify existing operational records. It creates unverified administrative guardian contacts. It creates no Auth users, verified guardian relationships, invitations, group assignments or published Parent information.

### Committed-batch rollback

Rollback is a separate compensating transaction. It verifies a digest of owned records and downstream references before making changes. Subsequent record edits, group assignments and other dependencies cause refusal with a reconciliation error. A failed compensation changes nothing.

Successful compensation removes batch-owned private operational facts, subscriptions, contacts, plans and source links. Imported public swimmers are archived because existing immutable audit references require their identities to remain. Import receipts, all raw payment evidence, import events and existing audit history remain. A rollback retry is idempotent. Reapplying a compensated receipt is refused. This compensation is an operational recovery mechanism and does not erase retained personal information or provide a general privacy-deletion process.

## Reconciliation

Current approved real-data count is zero. Conditional on all 31 rows being retained, 24 contacts retained, four distinct source prices preserved, no identity merges and the approved exclusion of the 12 pre-start dashes, expected counts are as follows.

| Record | Count |
| --- | ---: |
| Swimmers and private detail rows | 31 each |
| Guardian contacts and unverified contact links | 24 each |
| Subscription plans | 4 |
| Subscriptions | 31 |
| Operational monthly observations | 174 |
| Immutable original payment observations | 186 |
| Document observations | 62 |
| Typed source links | 86 |
| Review batches, import receipts and applied events | 1 each |
| Auth accounts, verified Parent links, groups and attendance | 0 |

Original monthly observations comprise 77 paid, 17 pending, 3 unpaid, 70 unknown dashes and 19 blank values. The proposed operational subset contains 58 unknown dashes, with every other count unchanged. Blank remains SQL NULL and retains its separate meaning. Documents comprise 10 received and 52 unknown observations. Corrected owner decisions may change these counts, requiring regeneration and approval of the exact manifest.

## Validation and remaining gates

See the private package README for actual executed test results and logs. Tests cover atomic late failure, authorization, tenant isolation, idempotency, concurrent requests, all payment states, immutable evidence and committed compensation. The existing pgTAP suites continue to run against the local database.

The candidate migration was applied incrementally to a local stack containing the original seven migrations. A fresh eight-migration replay in an isolated stack remains a deployment gate. This phase has not performed a remote migration, data import, account creation, Preview change, commit, push or deployment.

## Separate private schema-deployment plan

The sole proposed remote target is `shark-academy-private`, reference `ldiewpzbyroqqvmtguub`, in the existing authorized organization and EU region. Keep the development project `dzepxtynubzhwmcezvvp`, protected Preview, Shark production and ESS Digital outside this operation.

1. Review and approve the eighth migration and exact checksummed eight-file inventory. Complete a fresh local replay, baseline pgTAP and importer tests against that replay.
2. Obtain separate explicit approval for schema deployment only. Owner review and real-data import remain separate checkpoints.
3. Reverify project reference, organization, region, database identity, current migration history, absence of application tables and absence of real records. Stop on any mismatch. Verify disabled public sign-up and enforced SSL.
4. Before schema changes, create an encrypted restricted backup or baseline export and rehearse recovery locally. The Free project has no managed backup guarantee. Resolve the recorded owner MFA gap and approve an operational backup schedule before real personal data enters the project.
5. Link only a separate local CLI working directory to the private project. Use the installed CLI's documented migration-history and dry-run commands. Use official Session Pooler details if IPv4 connectivity requires them. Keep connection credentials outside logs, manifests and Git. Inspect the dry run and verify exactly the reviewed eight migrations.
6. After the approved schema-only application, verify migration history, RLS, grants, secure function search paths and security tests using synthetic isolated fixtures with a cleanup/recovery plan. Do not seed real swimmers or provision real Parent users.
7. Separately approve the completed 31-row decisions and exact manifest digest, destination academy, expected counts, retention and recovery procedures before any real-data import. Resolve the secure operator identity and membership bootstrap separately. No real administrator or Parent account is created in Phase 5.3.

The existing assigned-swimmer archive UI issue remains deferred. The database correctly refuses archive while an active assignment exists. The Admin interface still needs actionable feedback directing the operator to end the assignment first.

## Approved payment decision follow-up

The owner explicitly approved the 12 pre-start exclusions after the initial review package. `PAYMENT-DECISION.private.json` records that approval and its restricted scope. `PAYMENT-SELECTION.private.json` preserves all 186 raw observations and identifies 174 proposed operational selections. Those selections remain conditional on individual row approval and confer no execution authorization.

The offline interface displays the approved policy and preserves it when resuming older review JSON. The compiler rejects a policy conflicting with the recorded approval. Relevant follow-up checks pass with 16 Python unit tests and 23 local synthetic database scenarios. The full-size synthetic batch confirms 12 excluded unknown observations, zero operational rows for those pre-start months and zero conversions to unpaid. The current schema has no payment-transaction or monetary-balance tables. Future monetary features must derive billing from operational records and respect these exclusions.

## Completed owner review workflow

The private HTML now provides a 31-row directory, All/Ready/Needs Review/Blocked filters, inline level and enrollment editing, detailed forms, side-by-side duplicate comparisons, per-row validation and reviewed/unresolved progress. It uses the same pure assessment functions as the private readiness report generator. Raw A–Q values remain separate from corrections. Resume validates source metadata, original cells and decision field types. Approved payment exclusions survive loading an older saved JSON. A page-close prompt reminds the owner about unsaved edits.

Required items include an assessed level, an enrollment status and a usable swimmer name. Confirmation items include incomplete identities, possible duplicates, an ambiguous birth date, accepting an unknown subscription start, and the decision to retain or omit a contact. Birth dates and guardian contacts may remain missing. A named contact may be retained with a NULL phone, matching the existing database constraints. Invalid provided phone values still require correction or removal.

Current readiness is zero ready, 31 blocked and zero reviewed. Every row needs a level and enrollment status. `IMPORT-READINESS.private.json` records every blocker by Excel row, optional items, confirmation requirements, current ready-subset counts and the conditional complete-source projection. That projection is 31 swimmers, 24 retained named contacts, 31 subscriptions, 62 document observations and 174 operational months, with all 186 raw payment markers retained. Contact omissions and row exclusions change operational totals.

A partial initial batch is technically supported. Every other source row must receive an explicit reviewed exclusion before compilation. The database retains original payment evidence for excluded rows, and retries and compensation remain consistent. The create-only importer cannot later append the deferred swimmers to the same populated academy. Planning a subset therefore requires an owner decision about this limitation before any import approval.

The compiler now checks corrected subscription starts against the exact approved cell set. It refuses silently reintroducing an approved exclusion or adding new excluded cells. New optional-contact and exact-exclusion Python regressions pass. Local validation now covers 18 Python tests, 10 JavaScript assessment tests, 25 synthetic database scenarios and a 31-row browser workflow with filters, editing, optional contacts, duplicate comparison, save/resume, policy preservation, readiness export and mobile layout.
