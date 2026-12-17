# Phase 5.4 — Incremental import readiness

## Result

Local incremental importing is validated. The existing, unpublished eighth migration was revised. The first seven migrations remain intact. A separate disposable Supabase CLI v3.1.0 stack at local port 59322 was reset with `db reset --no-seed`, applying all eight migrations from scratch. The existing Preview stack was preserved.

The source workbook and saved owner decisions remain intact. Current owner readiness is zero ready and 31 blocked, with all levels and enrollment statuses still requiring confirmation. Real academy data has stayed in the local private review package.

## Incremental behavior

- The compiler selects only explicitly included, reviewed rows. Held, excluded and unreviewed rows remain outside the selected batch without being marked approved.
- A selection-specific preview digest permits multiple independently approved batches for the same workbook through the existing review/approval RPCs. Each receipt binds the exact manifest bytes, source digest, mapping and billing year.
- A permanent private source-row ledger reserves the academy, workbook SHA-256 and Excel row. Persistent swimmer/subscription source UUIDs and the reviewed row digest provide additional identity checks. Regenerating a UUID cannot recreate an existing source row.
- Repeating an identical applied batch returns its receipt. An overlapping new selection reuses unchanged source rows and creates only deferred rows. Changes to reviewed input or current operational records require reconciliation and abort the transaction.
- Existing plans are reused only at the reviewed price and active state. Named guardian contacts with an exact normalized-name and nonempty-phone match can be reused as unverified administrative contacts. Ambiguous matches and conflicting identities fail closed. Name-only contacts are never automatically merged.
- Original payment markers and source coverage must match earlier batches for the same workbook. Operational monthly rows retain their existing unique subscription/year/month constraint. Reused rows generate no new monthly rows or document observations.
- Apply remains one PostgreSQL transaction, including provenance, private records, immutable source identities, run-row ownership, payment evidence, receipt and audit events. The academy lock serializes concurrent selections.

The eighth migration adds two private ledger tables alongside its three existing receipt/evidence/event tables. All five have academy-scoped Admin SELECT policies, RLS and revoked direct write privileges. Source identities and run-row links are append-only. The public apply and rollback entry points retain verified Admin authorization and fixed search paths.

## Cross-batch rollback

Each run records created versus reused source rows. A run can compensate only records it created. An active later run reusing those source rows blocks owner rollback until the dependent run is compensated. A reuse-only run cannot delete another run's operational records.

For independent deferred swimmers sharing a contact or plan, rollback preserves those shared records while another swimmer still references them. Provenance deletion is scoped to the owning batch. Snapshot guards still refuse compensation after edits, group assignments or new dependencies. Swimmers are archived, and immutable audit, source identities and evidence remain.

Shared contacts or plans retained during an earlier rollback may remain after the last borrowing run is subsequently rolled back. They are deliberately retained for explicit operational reconciliation. Compensation is not a personal-data erasure mechanism. Compensated source identities cannot be automatically reimported as new swimmers.

## Payment reconciliation

The approved policy remains 12 pre-start dashes excluded and 186 original markers preserved. The compiler checks corrected starts against the exact approved exclusion cells. Missing information is never resolved by inventing a start date.

For the complete 31-row source, the conditional operational projection is 174 monthly observations, comprising 77 paid, 17 pending, 3 unpaid, 58 unknown and 19 blank. The original evidence contains 70 unknown dashes and every other count unchanged. Partial selections produce only their selected rows' operational months.

Evidence is stored per run to preserve the selection history. Two batch snapshots therefore contain 372 evidence records representing the same 186 distinct workbook cells. These snapshots do not duplicate operational monthly observations. Exact retry of the same receipt creates no additional evidence snapshot.

The full-size synthetic incremental test imports 15 swimmers and then 16 deferred swimmers. Final totals are 31 swimmers, 24 distinct contacts, 4 plans, 31 subscriptions, 62 document observations, 86 provenance links and 174 operational months. There are 186 distinct source payment cells across the two immutable snapshots.

## Executed local validation

| Check | Result |
| --- | --- |
| Clean replay of all eight migrations | Passed |
| Complete existing pgTAP suite | 140 assertions passed |
| Synthetic database integration suite | 45 scenarios passed |
| Python importer/review unit tests | 19 passed |
| JavaScript readiness tests | 10 passed |
| Synthetic 31-row review browser workflow | Passed |
| Application tests | 74 passed |
| Lint and TypeScript checks | Passed |

Integration scenarios cover initial partial import, appending deferred swimmers, repeated and overlapping selections, regenerated source IDs, name/date duplicates, guardian conflicts, shared ownership, committed rollback, edits after import, concurrent different selections, changed source markers/coverage, cross-academy targets and Parent privacy. Raw SQL failures in the test fixture were corrected to call the existing swimmer-save RPC. Security assertions were preserved.

Exact migration checksums, the local target, replay logs and test results are in the ignored `.local-dev/phase54` package. The reviewed eighth migration must match this new inventory before any schema deployment.

## Remaining blockers

1. Complete the actual owner decisions. All 31 levels and enrollment statuses remain unresolved. Additional identity, duplicate, date and contact decisions are listed privately by Excel row. Missing contacts and birth dates may remain absent under the existing rules.
2. Review the revised eighth migration and approve a schema-only operation against the private project. The local technical replay gate has passed.
3. Reverify private-project identity, migration history and baseline recovery readiness after schema approval. Previous provisioning records are not a substitute for current target verification.
4. Review exact selected rows, manifest digest, expected new/reused counts and backup/recovery procedure before a separate real-data import approval.

Changed workbook versions, conflicting operational edits, ambiguous existing identities and reimport of compensated rows require explicit reconciliation. Automatic merging or overwriting is outside this importer.

## Proposed private schema-deployment sequence

1. Obtain explicit schema-only approval for `shark-academy-private`, reference `ldiewpzbyroqqvmtguub`, using the checksummed eight-file inventory. Real-data import is a subsequent approval checkpoint.
2. Use a separate CLI working directory. Verify project reference, organization, EU region, SSL/access settings, application-table state and migration history. Keep credentials in restricted local configuration. Use official Session Pooler details if IPv4 requires them. Stop on an unexpected target, existing migration or schema conflict.
3. Verify an encrypted baseline backup/export and a locally rehearsed recovery procedure. Review the previously recorded owner MFA and backup provisions before operational personal data is introduced.
4. Run the documented migration-history and dry-run commands against this exact private target. Verify precisely the approved pending eight migrations and their hashes.
5. Apply the approved schema sequence, then verify history, constraints, RLS, grants and secure functions. If a migration fails, stop and assess the recorded partial migration state against the approved recovery plan. Import transactions and schema deployment are separate operations.
6. Return schema verification for review. Complete the owner review, prepare the exact incremental candidate and request separate approval for academy provisioning and real-data import.

Phase 5.4 stops at local validation. The private project, protected Preview, production and ESS Digital receive no changes in this stage.
