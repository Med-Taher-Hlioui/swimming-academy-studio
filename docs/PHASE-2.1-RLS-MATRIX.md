# Academy OS Phase 2.1 RLS matrix

Phase 2.1C authorization design for the 18 tables in [PHASE-2.1-ARCHITECTURE.md](PHASE-2.1-ARCHITECTURE.md). This is a review document. The local migrations and test suite implement the foundation. Database execution awaits the local Linux Docker engine.

## Identity and role model

All caller authorization begins with a non-null auth.uid(), a current Auth identity and an active academy. Roles are active rows in academy_memberships joined through profiles.id=auth.uid(). A person can have separate role rows in several academies and, under the approved additive model, several roles in one academy. Permissions combine only inside the requested academy.

An anonymous Auth account is excluded from onboarding and operational access even though Supabase can give it the authenticated database role. User-editable JWT metadata and an academy ID supplied by a browser carry no authorization weight. Memberships and relationship revocations are checked from the database on every statement or mutation.

| Predicate | Meaning |
| --- | --- |
| Member(a) | Caller has an active membership in active academy a. |
| Admin(a) | Caller has an active Admin membership in academy a. |
| OwnMembership(m) | Membership belongs to the caller's profile in an academy they can currently access. |
| OwnCoach(c) | Coach c is bound to the caller's active Coach membership in the same academy. |
| CoachGroup(g) | OwnCoach has an uncancelled group_coaches range containing the academy's current local date. |
| CoachSession(s) | Caller has an active Coach membership and an unrevoked session_coaches row for that coach and session. |
| CoachSwimmer(w) | Swimmer w is effectively in a CoachGroup today, or is on a non-withdrawn roster for an upcoming/open CoachSession. |
| ParentChild(w) | Caller has an active Parent membership and an unrevoked, explicitly verified guardian_swimmers relationship to w in the same academy. |
| ParentSession(s,w) | ParentChild(w), w belongs to s's roster, session date is at least the relationship's history_visible_from, and the session is not cancelled. |
| CanMark(s,w) | Admin or CoachSession, session date has arrived, session is not cancelled, roster belongs to s and w, and roster is not withdrawn. Coach additionally requires session status=open. |

CoachSession preserves historical access to a Coach's own session snapshots while that Coach membership is active, until access is explicitly revoked. CoachSwimmer is narrower, so a past session alone cannot expose the child's current profile, group or new notes. Admins control assignment and access revocation. Ending a group assignment reconciles future session assignments explicitly.

Parent visibility of session history and notes is constrained by the relationship's history_visible_from. Compare note publication dates after converting published_at to the academy timezone. A future schedule rule can describe planned recurrence, but only dated session records represent actual sessions.

## Table read policies

SELECT policies are permissive role alternatives, with each alternative including its own academy and status conditions. Avoid adding an unrestricted authenticated policy alongside them, because permissive policies combine with OR.

| Table | Admin SELECT | Coach SELECT | Parent SELECT |
| --- | --- | --- | --- |
| academies | Their active academy | Their active academy | Their active academy |
| profiles | Own profile | Own profile | Own profile |
| academy_memberships | All membership rows in their academy | Own membership rows | Own membership rows |
| academy_invitations | Redacted Admin RPC only | None | Acceptance result only |
| coaches | All records in their academy | Own record and coaches sharing their authorized sessions | Coaches in sessions satisfying ParentSession for a linked child |
| swimmers | All records in their academy | CoachSwimmer only | Linked active/archived child record while ParentChild remains valid |
| guardian_swimmers | Relationships in their academy | None | Own verified, unrevoked relationship rows |
| groups | Groups in their academy | CoachGroup or a group belonging to CoachSession | Current effective group of a linked child, or group belonging to ParentSession |
| group_coaches | Assignment history in their academy | Own assignments and assignments backing CoachSession | None |
| group_swimmers | Assignment history in their academy | Currently assigned group rows, or own authorized session source rows | Only linked child's rows overlapping their permitted history window |
| schedule_rules | Rules in their academy | Rules for CoachGroup | Effective rules for a linked child's current group |
| sessions | Sessions in their academy | CoachSession | At least one ParentSession exists |
| session_coaches | Rows in their academy | CoachSession | At least one ParentSession exists for that session |
| session_roster | Rows in their academy | CoachSession, including frozen historical names and levels | Only linked child's roster rows satisfying ParentSession |
| attendance | Rows in their academy | CoachSession and a matching roster row | Only linked child's current marks satisfying ParentSession |
| swimmer_notes | All notes in their academy, including soft-deleted records for review | Undeleted notes about CoachSwimmer | Undeleted parent_visible notes for ParentChild, published at/after history_visible_from, with any session context also satisfying ParentSession |
| attendance_history | Revisions in their academy | Revisions for CoachSession | None |
| audit_logs | Structured security history in their academy | None | None |

Profiles have only self access. Staff-facing names come from the academy's coach or swimmer records. This avoids granting an academy Admin access to another tenant's global profile details.

Session and roster base tables contain operational data and snapshots, with no hidden medical fields, contact details or private session notes. Parent row access therefore cannot reveal internal notes through an otherwise readable record. Parent-visible notes are whole published rows, rather than internal/public text columns on the same row. RLS filters rows, so adding a sensitive column to a readable table requires a fresh column-exposure review. [Supabase RLS guide](https://supabase.com/docs/guides/database/postgres/row-level-security)

## Grants and write-policy design

Enable RLS on every table before API grants. Revoke implicit table/function privileges from PUBLIC and anon. Authenticated users receive explicit SELECT grants only for the tables governed by the read matrix. academy_invitations has no direct SELECT grant. Audit SELECT applies only to the Admin policy.

All tenant mutations go through named database transactions. Direct table INSERT/UPDATE/DELETE grants stay revoked from authenticated, including users with an Admin application role. This prevents clients from bypassing capacity, revision, snapshot, publication and audit invariants through generic REST writes.

The following matrix specifies write eligibility enforced by typed mutation functions. Operational tables have no permissive client write policies or DML grants. Only profile display-name updates use a direct UPDATE grant and matching self policy.

| Table | INSERT eligibility | UPDATE USING and WITH CHECK eligibility | DELETE eligibility |
| --- | --- | --- | --- |
| academies | Operator bootstrap only | Admin for approved settings; stable academy ID | None through user API |
| profiles | Own verified identity through controlled onboarding | Own profile; display_name only, ID fixed | Reviewed account-deletion process |
| academy_memberships | Admin or validated invitation acceptance | Admin, same tenant, role/profile fixed; last-Admin guard | None; revoke instead |
| academy_invitations | Admin issuer with fixed target/role | Admin revoke or validated acceptance transaction; target/email/role/hash fixed | None |
| coaches | Admin | Admin, same tenant; first verified account linkage only | None; archive instead |
| swimmers | Admin | Admin, same tenant; level changes validate assignments | None; archive instead |
| guardian_swimmers | Validated Parent invite acceptance; Admin verification required | Admin revoke; target and owner immutable | None |
| groups | Admin | Admin with capacity and level checks | None; archive instead |
| group_coaches | Admin | Admin closes/cancels ranges; identity immutable | None |
| group_swimmers | Admin | Admin closes/cancels ranges; identity immutable | None |
| schedule_rules | Admin | Admin ends/cancels a version; group/timezone identity fixed | None |
| sessions | Admin or Admin-requested generation | Admin lifecycle transitions and reviewed amendments | None; cancel instead |
| session_coaches | Admin session creation or reviewed substitute | Admin access revocation/reinstatement; stable coach identity | None |
| session_roster | Admin session creation or reviewed amendment | Admin withdrawal/correction metadata; internal attendance_version update | None |
| attendance | CanMark, expected version and fixed roster tuple | CanMark on old and new row, fixed tuple; Admin reason after closure | CanMark through unmark operation, reason after closure |
| swimmer_notes | Admin or CoachSwimmer author, internal default | Admin or currently authorized Coach author; publication rules apply to new row | None; reviewed soft deletion |
| attendance_history | Matching authorized attendance transaction only | None | None |
| audit_logs | Matching trusted transaction only | None | None |

The profile display-name update can use a direct column grant if implemented with its self-only policy. Identity, timestamps and row_version remain database-managed. Every other write is a controlled operation.

The future policy implementation must supply both USING and WITH CHECK for UPDATE, and the corresponding SELECT policy. Check old-row permission and new-row scope independently. A moved tenant or roster key must fail even if both old and new academies are ones the actor administers.

## Controlled database functions

Expose a small set of API wrappers and keep authorization helpers in a non-exposed private schema. Read helpers such as private.has_role(academy,role), private.can_coach_session(session) and private.parent_has_child(swimmer) derive the caller from auth.uid(). They accept no arbitrary acting-user parameter.

Membership and guardian checks can otherwise recurse through their own RLS policies. The narrowly scoped private helpers may use SECURITY DEFINER with an empty search_path and fully qualified names. Revoke default EXECUTE from PUBLIC and anon, grant only intended callers and keep the schema outside Data API exposure. Helpers return booleans, not contact details or tokens.

Atomic mutators need elevated table access because raw DML grants are revoked. Their private implementation can also use SECURITY DEFINER under a reviewed migration owner. Such functions can bypass table-owner RLS, so they must repeat the actor and tenant checks before touching any row, validate all targets from the database and use the same private authorization predicates as RLS. This elevated execution is a specific review boundary, not a substitute for authorization.

Never place a privileged generic query function, arbitrary table selector or caller-controlled SQL under definer privileges. Use a fixed empty search_path, explicit object references, bounded typed arguments and no dynamic SQL. Bootstrap has a separate operator-only execution grant. Any read view uses security_invoker=true. [PostgreSQL RLS behavior](https://www.postgresql.org/docs/17/ddl-rowsecurity.html), [Supabase view security](https://supabase.com/docs/guides/database/views)

| Operation | Authorized actor | Transaction checks and result |
| --- | --- | --- |
| bootstrap_academy | Trusted operator | Verified Auth UUID, slug lock, exact retry mapping and first Admin audit |
| manage_membership | Admin | Same academy, fixed identity/role, last-Admin and stale invitation checks |
| issue_invitation / revoke_invitation | Admin | Role/target validation, verification evidence for Parent, token lifecycle and audit |
| accept_invitation | Verified signed-in intended recipient | Token digest, current verified email, expiry, issuer, role binding and atomic relationship grant |
| save_coach / save_swimmer | Admin | Same-tenant references, safe field allowlist, assignment compatibility |
| save_group / transfer_swimmer | Admin | Effective ranges, current/future capacity, level, primary coach, optimistic versions |
| set_group_coaches / set_schedule_rule | Admin | Non-overlap, role linkage, date bounds and future-session reconciliation |
| create_session / generate_sessions | Admin | Date/rule ownership, exactly one primary, atomic coach and roster snapshots |
| open_session / close_session / cancel_session | Admin | Allowed transitions, local date, audit and correction rules |
| amend_session_roster / substitute_coach | Admin | Same tenant/group, reason, preserved history and explicit access change |
| mark_attendance / unmark_attendance | Admin or assigned Coach | CanMark, roster lock/version, idempotency, history and audit |
| save_note | Admin or currently assigned Coach | Same swimmer scope, author lock, internal default and edit demotion |
| publish_note / delete_note | Admin; Coach author can soft-delete their own currently scoped note | Publication is Admin-only; any change/deletion audited |
| revoke_guardian_access | Admin | Same academy, immediate removal of child access and audit |

Read list endpoints must apply the same filters to counts, pagination, search and exports. An Admin dashboard derives academy-wide statistics. Coach dashboards use only their authorized data. Parent screens use child-specific queries. Passing a broad client-filtered AcademySnapshot to Parent or Coach screens would leak data.

## Concurrency and revocation

Every state-changing routine takes the academy coordination lock before authorization and target locks. Role revocation and guardian revocation take the same lock, so the transaction order decides whether an operation completes before revocation or is denied after it. The current proposal favors correctness over write parallelism.

RLS SELECT predicates use active database relationships, so a new statement after a revocation sees the new permissions. Already returned data cannot be recalled from a client. A statement or transaction using an earlier database snapshot can complete according to that snapshot; use short request transactions and revalidate mutations under the coordination lock.

Cached JWT claims are insufficient for immediate membership revocation. The database membership check is required even after a valid getClaims result. Delete/revoke flows also follow the existing Supabase session-security design.

## Database-backed security test plan

These acceptance criteria guide the local implementation and pgTAP suite. Use a disposable local Supabase stack with PostgreSQL 17, pgTAP for deterministic assertions, separate connections for races and authenticated Data API tests for grants/RLS behavior.

Create only synthetic identities and records inside local tests. Use two academies A/B, an Admin for each, two Coaches with different groups, two Parents with different children, an unverified identity and an authenticated user with no membership. Include a single identity with different roles in A and B and a separate Coach+Parent combination within A.

Testing with a superuser or service credential alone is insufficient. Set the actual database role to anon/authenticated with realistic request claims, and independently test the browser publishable-key path. Reserve owner access for arranging/asserting fixture state and verifying constraints.

| ID | Test | Required result |
| --- | --- | --- |
| SEC-01 | Introspect all 18 tables, RLS flags, policies, grants and function execution privileges | Complete coverage, no accidental PUBLIC/anon exposure |
| SEC-02 | Read each table as anon, unverified Auth user and verified user with no membership | No operational data or mutation access |
| SEC-03 | Admin A queries B by ID, joins, search, count, pagination and export | No B data |
| SEC-04 | One identity Admin in A and Parent in B performs each role operation | A's Admin rights never apply to B |
| SEC-05 | Mutate profile display name, profile ID, JWT user_metadata and client academy/role fields | Only allowed self display-name update succeeds |
| SEC-06 | Attempt direct membership INSERT/role change and generic REST writes as Parent/Coach | Denied by grants and authorization |
| SEC-07 | Revoke membership while retaining a valid JWT, then issue a new read/write | Immediate loss of that academy's permissions |
| SEC-08 | Delete an account or detach a profile | Membership revoked, history retained, stale token denied |
| SEC-09 | Concurrently demote/revoke two remaining Admins | At least one active Admin remains |
| SEC-10 | For every composite FK, try an A child pointing to a B parent using owner fixture access | FK violation even with RLS bypassed |
| SEC-11 | Use the right academy but wrong group/source assignment/session/swimmer tuple | FK/trigger failure |
| SEC-12 | Update academy_id, actor, snapshot identity or historical FK columns | Rejected |
| SEC-13 | Compare role list results with equivalent aggregates and parent child endpoints | Counts and joins reveal no additional rows |
| SEC-14 | Compare API errors for an unknown ID and an ID in another academy | Same safe response shape with no foreign row details |
| GRP-01 | Test range start, exclusive end, cancelled rows, finite/open-ended intervals | Exact effective-date semantics |
| GRP-02 | Allocate one swimmer concurrently to two groups with overlapping dates | One succeeds, one fails |
| GRP-03 | Allocate capacity+1 swimmers simultaneously, including two distinct future intervals | No date exceeds capacity |
| GRP-04 | Allocate non-overlapping swimmers to the same last place | Both valid non-overlapping assignments succeed |
| GRP-05 | Reduce capacity below future commitments or existing future roster size | Rejected atomically |
| GRP-06 | Transfer swimmer to full group or mismatched level | Original assignment remains intact |
| GRP-07 | Add multiple group coaches and two overlapping primaries | Multiple coaches succeed, duplicate primary fails |
| GRP-08 | Change a swimmer/group level while effective assignments exist | Reject unless all affected assignments are reconciled atomically |
| SCH-01 | Generate the same dated occurrence twice or concurrently | One session and one set of snapshots |
| SCH-02 | Recurrence start/end, weekday mismatch, timezone/day boundaries and invalid times | Valid local occurrence or explicit rejection |
| SCH-03 | Edit recurrence after session generation | Existing session identity/history unchanged |
| SCH-04 | Create empty-group session or session without required primary coach | Transaction rejected without partial snapshots |
| SCH-05 | Change assignment after past and future sessions exist | Past snapshot remains; future reconciliation is required |
| SCH-06 | Substitute/revoke a session coach | Old access ends, replacement gets only authorized scope |
| SCH-07 | Backdate or cancel an assignment referenced by past snapshots | Historical coverage is preserved or the correction is rejected |
| ATT-01 | Mark a swimmer outside roster, another group/academy, or a withdrawn roster row | Rejected without projection/history change |
| ATT-02 | Coach edits unassigned, future, closed or cancelled session | Denied |
| ATT-03 | Admin corrects closed attendance without reason, then with reason | First rejected; second appends history |
| ATT-04 | Mark present, repeat, change to absent, then excused, then unmark | One current row maximum and correct revision stream |
| ATT-05 | Repeat a request_id with same payload, different payload, different actor; include a no-op followed by another edit and a delayed retry | Authorized identical retry returns its stored receipt; other attempts rejected and delayed no-op stays a no-op |
| ATT-06 | Two writes use the same expected attendance_version | One succeeds and one reports conflict |
| ATT-07 | Fail history/audit insert deliberately | Whole attendance transaction rolls back |
| ATT-08 | Transfer swimmer, then correct an old session | Original roster identity preserved |
| ATT-09 | Zero marks, partially marked roster, cancelled session and withdrawn member | Correct denominator and NULL when empty |
| INV-01 | Wrong token, expiry, revoked token, unverified email, wrong verified email | No role or relationship granted |
| INV-02 | Caller overrides role, swimmer, academy or recipient email | Stored invitation fields remain authoritative |
| INV-03 | Accept without prior Admin guardian verification or after issuer revocation | Denied |
| INV-04 | Two accept requests race with each other or with revoke | One state transition, no duplicate memberships/links |
| INV-05 | Existing Coach accepts Parent invitation | Existing role preserved and only intended Parent scope added |
| INV-06 | A revoked role tries accepting an old invitation to regain access | Denied |
| INV-07 | Resend after expiry or while previous invite is pending | Old token invalid, one live pending target |
| INV-08 | Read invitation table/hash or echo token into logs/errors/audit | Raw read denied and response/log fields redacted |
| PAR-01 | Parent reads linked child versus unrelated sibling in same academy | Only verified linked children visible |
| PAR-02 | Parent reads a session containing their child and other children | Session header and own child rows only |
| PAR-03 | Guardian link revoked or history_visible_from advanced | Subsequent history access follows revised scope |
| PAR-04 | Parent tries creating a relationship, editing notes/attendance or inviting themselves | Denied |
| PAR-05 | Two verified Parents share a child; one relationship revoked | Other verified relationship remains valid |
| NOTE-01 | Create note without visibility, as Coach | Internal and invisible to Parent |
| NOTE-02 | Coach tries setting parent_visible or spoofing author/publisher | Rejected |
| NOTE-03 | Admin publishes, Coach edits, Admin republishes | Parent access only to the currently approved text |
| NOTE-04 | Internal/deleted/wrong-child/before-history-window note read as Parent | Hidden |
| NOTE-05 | Coach loses current swimmer assignment but retains old session access | Frozen roster available; current profile/new notes hidden |
| AUD-01 | Direct INSERT/UPDATE/DELETE of audit/history, including Admin client | Denied |
| AUD-02 | Security-changing operation commits | Correct tenant/actor/targets and atomic audit event |
| AUD-03 | Cross-tenant typed audit target or unapproved detail key | Rejected |
| AUD-04 | Malicious caller controls a schema object name or search_path | No privilege escalation through definer functions |
| BOOT-01 | First signup or browser invocation attempts bootstrap | Denied |
| BOOT-02 | Operator retries exact bootstrap, then attempts another owner | Exact mapping idempotent; conflicting ownership rejected |
| BOOT-03 | Account deletion would remove last Admin of any academy | Rejected until reviewed ownership transfer |

Also inspect query plans on representative synthetic volumes. Verify indexes cover RLS membership, coach assignment, guardian link and roster lookups and that per-row helper execution does not cause avoidable full scans. The migration review must inspect all FK indexes, not just the main query indexes. Tests should reset/replay migrations locally and inspect the resulting schema, rather than depending on application validation.

## Review boundary

Docker's Linux engine was unavailable during the design audit. The SQL security suite above has therefore not run. No database-backed assertion is claimed as passing. Existing mock tests were read as compatibility requirements.

Local implementation is approved and authored in four migrations. Raw table mutation grants are withheld, and typed functions enforce write eligibility. The catalogue above remains the broader security verification plan. The executable pgTAP subset and actual command results are recorded in PHASE-2.1-IMPLEMENTATION-REPORT.md. Remote application requires separate approval after successful local replay and security tests.
