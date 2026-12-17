# Academy OS Phase 2.1 database architecture

Approved Phase 2.1C foundation dated 12 November 2026. The target development project is `academy-os-dev`, reference `dzepxtynubzhwmcezvvp`, PostgreSQL 17. The 18 tables retain their agreed names.

Versioned local migrations and database security tests implement this design. Docker Desktop's Linux engine is unavailable, so database replay and pgTAP execution remain blocked. Local configuration uses PostgreSQL 17. The implementation report records the actual commands and results.

## Phase 2.1C approved decisions

1. Multiple roles use separate memberships per academy and profile.
2. A swimmer has at most one effective group on a date, enforced by a range exclusion.
3. A group has at most one session per academy-local calendar date.
4. Parent historical access begins at the Admin-approved history_visible_from date.
5. Invitations expire exactly 72 hours after database issuance time.
6. The registration enquiry demo continues in memory. The 18-table foundation contains no enquiry persistence.

Attendance values are present, absent and excused. Unmarked means absence of a current attendance row. Corrections and removals append attendance_history. The existing demo UI still offers Present/Absent, with the third database value available to a later adapter/UI update.

## Repository mapping and scope

The source of current behavior is `src/features/academy/models.ts`, `service.ts`, `rules.ts`, `mock-repository.ts` and `tests/academy.test.ts`. The current repository reads and writes an entire `AcademySnapshot`. Service mutations serialize within one JavaScript instance. Database operations must replace that concurrency boundary with transactions.

| Existing model or operation | Proposed representation | Compatibility decision |
| --- | --- | --- |
| Academy configuration | `academies` | Workspace tenant settings are independent of public website editorial settings. |
| Coach `id,name` | `coaches` | Login linkage is optional until verified staff onboarding. Public coach photos and biographies keep their separate public configuration. |
| Swimmer `id,name,level,status` | `swimmers` | Preserve Beginner, Developing, Advanced and Active/Trial through adapter mappings. |
| Swimmer `groupId` | Current effective `group_swimmers` row | Empty string maps to no effective assignment. Preserve one group per swimmer at a time in V1. |
| Group `id,name,level,capacity` | `groups` | Case-insensitive unique name and integer capacity 1–50. |
| Group `coachId` | Effective `group_coaches` rows | Support multiple coaches. Mark exactly one as primary for the existing UI. |
| Group `schedule` | `groups.schedule_label` and new `schedule_rules` | Preserve the legacy label. Structured recurrence requires explicit entry or review. |
| Session `id,groupId,date` | `sessions` | Preserve one group session per local calendar date. Actual times can be unknown for imported demo history. |
| Session `swimmerIds` | Immutable `session_roster` | Later transfers leave historical membership intact. |
| Attendance `sessionId,swimmerId,status` | `attendance` | At most one current present/absent/excused mark per roster member. |
| Attendance removal and corrections | `attendance_history` | Unmark removes the current mark and appends history. |
| Guardian accounts and roles | `profiles`, `academy_memberships`, `academy_invitations`, `guardian_swimmers` | New authenticated concepts. Guardian access requires verification. |
| Coaching notes | `swimmer_notes` | New feature, internal by default. Parent publication is an Admin operation. |
| Security events | `audit_logs` | Tenant-scoped, structured and append-only. |
| Mock `Registration` enquiries | No destination among the agreed 18 tables | Proposed adjustment is to retain the current simulated enquiry flow until a separate persistence decision. An audit log is not an enquiry store. |
| SHARK AI drafts and calendar | Separate Content Studio repository | Database persistence for that module needs a later table decision. |

The 18 tables cover Academy OS identity, scheduling, rosters, attendance and notes. Online enrollment, medical documents, payments, image-consent collection and public-site forms are outside this schema proposal. The private pricing in the existing registration review is excluded from these tables and examples.

## Type and column conventions

All types below are PostgreSQL 17 types. `?` means nullable. All other columns are NOT NULL. Text values are trimmed before validation. IDs use `uuid`, generated with `gen_random_uuid()`, except `profiles.id`, which is an existing Auth user ID.

- Mutable tenant tables inherit **T** columns `id uuid PK`, `academy_id uuid`, `created_at timestamptz DEFAULT transaction_timestamp()`, `updated_at timestamptz DEFAULT transaction_timestamp()`, `row_version bigint DEFAULT 1 CHECK > 0`.
- Append-only tenant tables inherit **E** columns `id uuid PK`, `academy_id uuid`, `created_at timestamptz DEFAULT transaction_timestamp()`.
- Every tenant table has `UNIQUE(academy_id,id)` and an academy FK with `ON DELETE RESTRICT`. Domain references use composite tenant FKs. Additional composite unique keys below support references with multiple domain columns.
- Every referencing FK receives a B-tree index in its declared referencing-column order unless an existing index already has that exact leading column sequence. Nullable audit targets use a non-null partial index. This convention supplies the secondary FK indexes as well as the table-specific query indexes below.
- A database trigger owns `created_at`, `updated_at` and version increments. Tenant, identity and historical snapshot columns are immutable after creation. Caller-supplied actor IDs are rejected.
- Statuses are finite text CHECK constraints, not arbitrary strings. Application roles are `admin`, `coach`, `parent`. Swimming levels use stable database codes `beginner`, `developing`, `advanced`.
- Business ranges use `valid_from date`, `valid_until date?` and generated `valid_during daterange = [valid_from,valid_until)`. A finite end must be greater than the start. The exclusive end permits transfer from one group to another on the same date.
- Academy timezone is an IANA name, initially proposed as `Africa/Tunis` for Shark Aquatics. The academy local date is derived inside database routines. Future sessions keep their date and timezone snapshots.
- Cross-row checks use transaction routines and triggers. CHECK constraints cover values in the row. This distinguishes value constraints from relationships that need locking. [PostgreSQL constraints](https://www.postgresql.org/docs/17/ddl-constraints.html)

The future implementation will need `btree_gist` for range exclusions. A GiST exclusion index enforces interval overlap rules in addition to RLS. [PostgreSQL range types](https://www.postgresql.org/docs/17/rangetypes.html)

## The 18 tables

### 1. academies

Columns are `id uuid PK`, `slug varchar(80)`, `name varchar(160)`, `timezone text`, `status text DEFAULT 'active'`, `created_at timestamptz DEFAULT transaction_timestamp()`, `updated_at timestamptz DEFAULT transaction_timestamp()`, `row_version bigint DEFAULT 1`.

Require a nonempty name, a lowercase slug matching letters/digits/hyphens, a valid timezone and status in active/archived. A unique slug index identifies a tenant. Changes to timezone after session creation require a reviewed rescheduling operation. Archiving disables tenant access through all role predicates. Academy creation and initial Admin provisioning use an operator-only bootstrap operation.

### 2. profiles

Columns are `id uuid PK REFERENCES auth.users(id) ON DELETE CASCADE`, `display_name varchar(160)`, `created_at timestamptz DEFAULT transaction_timestamp()`, `updated_at timestamptz DEFAULT transaction_timestamp()`, `row_version bigint DEFAULT 1`.

This global identity table is the exception to tenant columns. Its PK is its lookup index. A user can read their own profile and update only their own display name. Auth owns email and account verification. Names do not authorize access. A profile is created only from a verified Auth identity through controlled onboarding, rather than a public trigger that creates a tenant role.

### 3. academy_memberships

Inherits T. Columns are `profile_id uuid? REFERENCES profiles(id) ON DELETE SET NULL`, `role text`, `status text DEFAULT 'active'`, `revoked_at timestamptz?`.

Require an allowed role and active/revoked status. Active rows require a profile and no revocation timestamp. Revoked rows require a revocation timestamp. A profile-delete trigger revokes its memberships before or while nulling their references. Preserve the membership ID for historical actors. A unique `(academy_id,profile_id,role)` index for non-null profiles prevents duplicate role rows.

A person can hold several role rows in the same academy, such as Coach and Parent, and have different roles in other academies. This additive role model is approved. Add `UNIQUE(academy_id,id,role)` for role-specific FKs and an index `(profile_id,academy_id,status,role)` for authorization. Do not permit users to create, reactivate or promote their own memberships.

### 4. academy_invitations

Inherits T. Columns are `recipient_email_normalized text`, `invited_role text`, `swimmer_id uuid?`, `relationship text?`, `relationship_verified_at timestamptz?`, `verified_by_membership_id uuid?`, `invited_by_membership_id uuid`, `token_hash bytea`, `expires_at timestamptz`, `status text DEFAULT 'pending'`, `accepted_by_membership_id uuid?`, `accepted_at timestamptz?`, `revoked_at timestamptz?`.

Allowed states are pending/accepted/revoked/expired. Store the email in lowercase trimmed form, bound its length to 254 characters and validate it through the same Auth-compatible normalization used at acceptance. The token digest is exactly 32 bytes and globally unique. Expiry must follow creation. Expiry is exactly issued_at plus 72 hours, using the database clock. Accepted state requires acceptance actor/time, and other states must not carry those fields. Revoked state requires a revocation time. Accepted invitations are terminal; later access withdrawal acts on the guardian link or membership.

Parent invitations require a same-tenant swimmer, relationship and an Admin's prior offline verification record. Staff invitations have no swimmer or relationship fields. Relationship starts with parent/legal_guardian; adult self-service is a review question. The verified and inviting actor FKs include the fixed Admin role. Accepted membership must match the stored invitation role through a role-qualified composite FK. Token hash, recipient email and verification details have no direct client SELECT grant.

Indexes are unique token hash, `(academy_id,status,expires_at)`, each actor/swimmer FK, and two partial unique indexes for pending staff invitations per academy/email/role and pending Parent invitations per academy/email/swimmer. Resending revokes the previous pending invite transactionally, including expired-but-unmarked rows.

### 5. coaches

Inherits T. Columns are `display_name varchar(160)`, `membership_id uuid?`, `membership_role text DEFAULT 'coach'`, `archived_at timestamptz?`.

Require nonempty name and fixed membership_role=coach. A role-qualified FK to `academy_memberships(academy_id,id,role)` links the verified account. The membership reference is unique within an academy when present. Name is an academy display label, separate from the person's private global profile. An offline coach record may remain unlinked and grants no account access. Linking is permitted once from NULL to a verified membership. A different person needs a new coach record so they cannot inherit old session access. Index `(academy_id,archived_at,display_name)`.

### 6. swimmers

Inherits T. Columns are `display_name varchar(160)`, `level text`, `status text DEFAULT 'active'`, `archived_at timestamptz?`.

Require a nonempty name, allowed level, and active/trial status. Current group is derived from assignments. Avoid adding date of birth, identity numbers or medical information to this base table. Index `(academy_id,archived_at,level,status)`. Name search can start with an academy-filtered name index; add trigram indexing only after query measurements justify it.

### 7. guardian_swimmers

Inherits T. Columns are `parent_membership_id uuid`, `membership_role text DEFAULT 'parent'`, `swimmer_id uuid`, `relationship text`, `verified_at timestamptz`, `verified_by_membership_id uuid`, `accepted_invitation_id uuid?`, `history_visible_from date`, `revoked_at timestamptz?`, `revoked_by_membership_id uuid?`.

The Parent membership, swimmer, invitation and Admin actor references all carry academy_id. Membership role is fixed to parent. Require an approved relationship code and consistent revocation actor/time. A partial unique `(academy_id,parent_membership_id,swimmer_id)` index for unrevoked links prevents duplicate access grants. Multiple verified guardians may access the same child. Email matches alone create no relationship.

For an invitation-based grant, use a composite FK `(academy_id,accepted_invitation_id,swimmer_id,parent_membership_id)` against a matching unique key on the accepted invitation's academy/id/swimmer/accepted_by_membership tuple. A partial unique academy/invitation key prevents using one invite for several relationship rows. A controlled transaction sets the accepted invitation fields before creating the relationship. This binds the exact accepted recipient and child at the database level. A future operator data-import path with no invitation needs separate explicit verification and audit.

Index `(academy_id,parent_membership_id,swimmer_id)` for parent predicates and `(academy_id,swimmer_id)` for staff review. Access ends immediately on revocation or role revocation. Historical visibility starts at history_visible_from, set by the Admin during verification. A link grants no ability to alter enrollment, contacts or consent.

### 8. groups

Inherits T. Columns are `name varchar(60)`, `level text`, `schedule_label varchar(100)?`, `capacity smallint`, `archived_at timestamptz?`.

Require trimmed nonempty name, allowed level and capacity between 1 and 50. A unique `(academy_id,lower(btrim(name)))` index reserves names, including archived groups, until an Admin explicitly renames one. Index `(academy_id,archived_at,level)`. The legacy schedule label describes the group and creates no dated session.

### 9. group_coaches

Inherits T. Columns are `group_id uuid`, `coach_id uuid`, `valid_from date`, `valid_until date?`, generated `valid_during daterange`, `is_primary boolean DEFAULT false`, `cancelled_at timestamptz?`.

Use same-tenant group and coach FKs and `UNIQUE(academy_id,id,group_id,coach_id)`. Exclude overlapping ranges for the same academy/group/coach where uncancelled. A second exclusion permits at most one primary coach per group on any date. Several different coaches can overlap in the group. A group with swimmers must have exactly one effective primary coach on dates used to generate sessions, checked by the session transaction.

GiST indexes support those exclusions. Add `(academy_id,coach_id,group_id)` and group lookup indexes. Ending a role assignment preserves its dates. Cancellation is a reviewed correction with an audit event.

### 10. group_swimmers

Inherits T. Columns are `group_id uuid`, `swimmer_id uuid`, `valid_from date`, `valid_until date?`, generated `valid_during daterange`, `cancelled_at timestamptz?`.

Use same-tenant group and swimmer FKs and `UNIQUE(academy_id,id,group_id,swimmer_id)`. An exclusion on academy/swimmer/overlapping range for uncancelled rows preserves the current single-group allocation rule. Group capacity and level consistency need the transaction rules below. Add `(academy_id,group_id,valid_from)` and `(academy_id,swimmer_id,valid_from)`, plus the exclusion GiST index.

### 11. schedule_rules

Inherits T. Columns are `group_id uuid`, `weekday smallint`, `starts_local time`, `ends_local time`, `timezone text`, `valid_from date`, `valid_until date?`, generated `valid_during daterange`, `cancelled_at timestamptz?`.

Weekday is ISO 1–7, end time follows start time, and timezone must be valid. Initially sessions do not span local midnight. Exclude overlapping effective rules for the same academy/group/weekday to preserve one session per group/date. The group FK is tenant-scoped. Provide `UNIQUE(academy_id,id,group_id)` and `(academy_id,group_id,weekday)` indexes in addition to the exclusion.

Rules are versioned by ending an old range and inserting a new one. They describe recurrence; `sessions` records each actual occurrence, change and cancellation. Editing a rule does not rewrite existing sessions. Legacy schedule strings need explicit conversion approval.

Generation verifies that the rule is effective on session_date, its weekday matches and its captured local times/timezone produce the occurrence. Reject ambiguous or nonexistent local times during daylight-saving transitions until an Admin supplies an explicit reviewed occurrence. This matters for future tenants in other timezones.

### 12. sessions

Inherits T. Columns are `group_id uuid`, `schedule_rule_id uuid?`, `session_date date`, `starts_at timestamptz?`, `ends_at timestamptz?`, `timezone text`, `group_name_snapshot varchar(60)`, `level_snapshot text`, `capacity_snapshot smallint`, `status text DEFAULT 'scheduled'`, `roster_frozen_at timestamptz`, `opened_at timestamptz?`, `closed_at timestamptz?`, `cancelled_at timestamptz?`.

Allowed states are scheduled/open/closed/cancelled. Times are both null or both present with end after start. If present, start must fall on session_date in the captured timezone. Validate state/timestamp consistency in row checks and transition routines. The immutable date/group key has `UNIQUE(academy_id,group_id,session_date)` and `UNIQUE(academy_id,id,group_id)`. A rule FK includes group_id, preventing another group's rule from being selected.

Indexes cover `(academy_id,session_date,status)`, `(academy_id,group_id,session_date)` and the rule FK. Capacity snapshot records the constraint used when creating the roster. It is an integer 1–50. Rescheduling is cancellation plus a new session to preserve attendance attribution. Historical imports with unknown times stay date-only.

### 13. session_coaches

Inherits T. Columns are `session_id uuid`, `group_id uuid`, `coach_id uuid`, `group_coach_id uuid?`, `coach_name_snapshot varchar(160)`, `is_primary boolean DEFAULT false`, `assignment_source text`, `substitution_reason varchar(500)?`, `access_revoked_at timestamptz?`.

Composite FKs tie the session to its group and any source group_coaches row to the same group and coach. A same-tenant coach FK also applies. Require source=group or substitute. Group source requires a source assignment covering the session date. Substitute source requires an Admin-approved reason and no source group assignment. A session must have a primary coach before it opens.

Use `UNIQUE(academy_id,session_id,coach_id)` and a partial unique primary-coach index per session where is_primary and access_revoked_at is NULL. Index `(academy_id,coach_id,session_id)` and the source assignment FK. Snapshots preserve who was assigned. Replacing a coach revokes the prior row's access and appends/activates the replacement. Historical identity stays available to Admins. The effective primary count is enforced at session transitions.

### 14. session_roster

Inherits T. Columns are `session_id uuid`, `group_id uuid`, `swimmer_id uuid`, `group_swimmer_id uuid?`, `swimmer_name_snapshot varchar(160)`, `level_snapshot text`, `roster_source text`, `added_reason varchar(500)?`, `attendance_version bigint DEFAULT 0`, `withdrawn_at timestamptz?`, `withdrawal_reason varchar(500)?`.

Require source=group/manual/import. Source group requires a non-null source assignment covering the session date. A manual or import row has no source assignment and has a reviewed reason. Composite FKs enforce matching session/group and source group/swimmer. Also reference the same-tenant swimmer. Attendance version must be nonnegative. Add `UNIQUE(academy_id,session_id,swimmer_id)` and `UNIQUE(academy_id,id,session_id,swimmer_id)`.

Index `(academy_id,swimmer_id,session_id)` and the assignment FK. The initial roster is created and frozen in the session transaction. Ordinary group changes leave it intact. Admin amendments preserve the original row, record a withdrawal/addition reason and append an audit event. Exclude withdrawn entries from future marking and ordinary summaries, but preserve existing marks and history. A withdrawn row is never recycled as a different swimmer.

### 15. attendance

Inherits T. Columns are `session_id uuid`, `swimmer_id uuid`, `roster_id uuid`, `status text`, `marked_at timestamptz`.

Allowed status is present/absent/excused. The FK `(academy_id,roster_id,session_id,swimmer_id)` references the roster tuple. Unique `(academy_id,session_id,swimmer_id)` and unique `(academy_id,roster_id)` permit only one current mark. Index `(academy_id,session_id,status)` and `(academy_id,swimmer_id,session_id)`. This table holds the current projection; actor and correction details are in attendance_history.

Unmarked means no attendance row. Removing a current mark leaves the immutable history and increments the roster attendance_version. Same-value retries produce no extra attendance revision. An attendance-request audit receipt records the request fingerprint and result even when the request changes no value, so a delayed retry cannot become a new edit.

### 16. swimmer_notes

Inherits T. Columns are `swimmer_id uuid`, `author_membership_id uuid`, `session_id uuid?`, `body text`, `visibility text DEFAULT 'internal'`, `published_at timestamptz?`, `published_by_membership_id uuid?`, `deleted_at timestamptz?`.

Require trimmed body of 1–4,000 characters and internal/parent_visible visibility. Tenant FKs cover swimmer, author, publisher and session. If session is present, a trigger verifies that the swimmer has a roster row in that session. Parent-visible notes require Admin publisher and publication time. Every Coach edit reverts visibility to internal and clears publication fields. Only an Admin can approve the edited content for parents again.

Indexes cover `(academy_id,swimmer_id,created_at)`, a partial `(academy_id,swimmer_id,published_at)` index for undeleted parent-visible rows, and author/session FKs. Notes are plain coaching text. File uploads and medical-record storage require a later design. Parent reads exclude internal and deleted notes.

### 17. attendance_history

Inherits E. Columns are `session_id uuid`, `swimmer_id uuid`, `roster_id uuid`, `revision bigint`, `previous_status text?`, `new_status text?`, `actor_membership_id uuid`, `request_id uuid`, `request_fingerprint bytea`, `reason varchar(500)?`.

Tenant-qualified roster and actor FKs apply. Each status is null/present/absent/excused, with previous and new values distinct. Revision is positive and the request fingerprint is exactly 32 bytes. Unique `(academy_id,roster_id,revision)` orders corrections. Unique `(academy_id,request_id)` prevents duplicate changed-state history for a retried request. The corresponding audit receipt also covers no-op requests. A repeat request must have the same actor and normalized operation fingerprint; a different payload fails.

The row is appended atomically with the attendance projection and roster version update. Index `(academy_id,session_id,swimmer_id,revision)`, `(academy_id,actor_membership_id)` and each non-covered FK. No FK to the deletable attendance row is used. No client can edit or delete history.

### 18. audit_logs

Inherits E. Columns are `actor_membership_id uuid?`, `action text`, `request_id uuid`, `details jsonb DEFAULT '{}'` and nullable target IDs for membership, invitation, coach, swimmer, guardian_swimmer, group, group_coach, group_swimmer, schedule_rule, session, session_coach, roster and note.

Each target ID has a composite same-academy FK to its named table. This deliberately avoids an unconstrained polymorphic object_id. Action codes and allowed target combinations are checked by a controlled trigger. Actor is required for user operations; operator bootstrap is a distinct event type with an operator reference in allowlisted details.

Details admit bounded, event-specific keys such as changed field names, old/new versions and counts. Exclude token material, emails, note bodies, identity/medical records and arbitrary user JSON. The attendance_request action additionally permits a server-generated operation fingerprint and its result status/version. A partial unique `(academy_id,request_id)` key for that action is the immutable idempotency receipt for both edits and no-ops. Other audit events may share that request ID. Index `(academy_id,created_at DESC)`, `(academy_id,action,created_at DESC)`, actor, request ID and each nullable target FK with a partial index.

Audit events record successful role changes, invitation creation/acceptance/revocation, verified guardian grants/revocations, assignments, roster amendments, attendance corrections and note publication. Access denials that abort a database transaction need separate trusted request logging, because a rollback also removes an in-transaction audit insert.

## Entity relationships

The diagrams group the same 18-table model for readability. Tenant keys are present in the actual FK designs even where the visual connector is shortened.

```mermaid
erDiagram
  academies ||--o{ academy_memberships : scopes
  profiles ||--o{ academy_memberships : joins
  academy_memberships ||--o| coaches : coach_account
  academies ||--o{ swimmers : owns
  academy_memberships ||--o{ academy_invitations : issues
  academy_invitations ||--o| guardian_swimmers : accepts
  academy_memberships ||--o{ guardian_swimmers : parent_account
  swimmers ||--o{ guardian_swimmers : verified_child
  academy_memberships ||--o{ audit_logs : actor
```

```mermaid
erDiagram
  academies ||--o{ groups : owns
  groups ||--o{ group_coaches : effective_assignment
  coaches ||--o{ group_coaches : assigned
  groups ||--o{ group_swimmers : effective_assignment
  swimmers ||--o{ group_swimmers : assigned
  groups ||--o{ schedule_rules : recurrence
  groups ||--o{ sessions : dated_occurrence
  schedule_rules o|--o{ sessions : generated_from
  sessions ||--o{ session_coaches : coach_snapshot
  group_coaches o|--o{ session_coaches : source
  coaches ||--o{ session_coaches : assigned
  sessions ||--o{ session_roster : swimmer_snapshot
  group_swimmers o|--o{ session_roster : source
  swimmers ||--o{ session_roster : participant
```

```mermaid
erDiagram
  session_roster ||--o| attendance : current_mark
  session_roster ||--o{ attendance_history : revisions
  academy_memberships ||--o{ attendance_history : actor
  swimmers ||--o{ swimmer_notes : has
  sessions o|--o{ swimmer_notes : context
  academy_memberships ||--o{ swimmer_notes : authors
  academies ||--o{ audit_logs : security_history
```

## Tenant isolation

Every domain edge carries academy_id, including source assignments, actors, notes, history and audit targets. A UUID alone is never sufficient to create a reference. For example, session_roster's session FK includes group_id and its assignment FK includes group_id and swimmer_id. Attendance's FK includes the full roster identity. A row cannot point at a different academy even when inserted by privileged server code.

Profiles and auth.users are intentional global identity exceptions. A user gets access through that academy's active membership, rather than by owning an arbitrary profile UUID. Tenant keys and immutable reference columns cannot be changed to transfer data. Archive rows instead of cascading domain deletion. Account deletion detaches and revokes membership while retaining tenant history. Retention and anonymization remain an owner decision.

The database role `authenticated` is only an API authentication role. The three application roles come from database memberships. No current-academy cookie, route parameter, JWT user_metadata or client role field grants access. RLS is enabled on all 18 tables. Grants, row predicates, safe mutation routines and constraints act together. [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security)

## Transactions and historical correctness

### Assignment changes and capacity

Use an Admin-only transaction to create/close assignments. It locks the academy membership authorization rows, affected swimmers and groups in a documented order. All assignment, capacity, session-generation and role-revocation operations use that order.

For each affected group, calculate occupancy at every boundary date formed by assignment starts/ends in the changed interval. Count only uncancelled ranges containing that boundary. An open-ended tail is included. Reject any date that exceeds the group's capacity. Thus two non-overlapping swimmers can share one place over time. Capacity edits validate all current/future commitments, preserving the highest historical capacity in prior session snapshots.

A transfer closes the old range and opens the new range atomically. It fails as a unit if the destination is full or the levels do not match. Range exclusions prevent overlapping assignments even with concurrent transactions. Changing a swimmer's level or a group's level requires a corresponding allocation review in the same transaction.

Assignment correction triggers also inspect existing source references. A backdated range change cannot invalidate coverage for a past session_coaches or session_roster snapshot. Future source references must be explicitly reconciled before closing/cancelling the source assignment. These are database cross-row checks, in addition to the composite identity FKs.

Use short transactions and consistent row-lock ordering. Acquire an academy coordination lock first, then authorization rows, swimmer rows, groups by UUID, sessions and roster rows. Initial implementation can serialize mutations per academy for correctness; measured contention can motivate finer locking later. All state-changing routines take that lock, including membership revocations. [PostgreSQL locking](https://www.postgresql.org/docs/17/explicit-locking.html)

### Dated sessions

Session creation validates academy/group status, the local date, rule ownership and effective assignments. It snapshots group name, level, capacity, all effective coaches and swimmers, and the primary coach. Empty swimmer groups fail as in the current service. Insert the session and snapshots in one transaction. Unique group/date makes repeat generation safe. A repeat with different inputs reports the existing occurrence rather than overwriting it.

Future-dated session snapshots reserve their roster. An Admin assignment change must review affected future sessions. It either rejects with the affected IDs or explicitly amends those future snapshots with reasons in the same transaction. Past rosters remain stable. Lowering capacity must fit both future assignment commitments and existing uncancelled future session rosters.

Open a session only when its required snapshots exist and its date has arrived. Coaches mark open sessions; Admins explicitly close/cancel sessions and make reviewed historical corrections. The current implementation allows opening once the academy-local session date arrives and requires an Admin to close the session. A narrower opening/closure window remains an owner decision.

### Attendance

The marking operation takes the academy coordination lock and verifies the actor, tenant, session access and roster membership. Check the attendance_request audit receipt before comparing an expected version. A matching request returns its original result only to the same actor with the same operation fingerprint who remains authorized. For a new request, lock the roster row, compare expected attendance_version, and reject stale competing writes. Every successful new request writes a receipt, including a no-op. Changed values also append a revision, update/delete current attendance and increment the roster version atomically. Admin changes after closure require a reason. Coaches cannot mark withdrawn rows, cancelled sessions or swimmers outside their roster.

Dashboard attendance uses current marks on non-withdrawn rosters in non-cancelled sessions. Unmarked swimmers remain outside the denominator; zero marks produce NULL. Historical corrections affect the current dashboard, while attendance_history preserves prior states. Available places use effective assignments at the academy's current local date, not roster snapshots.

## Invitation acceptance

1. An active Admin verifies the guardian relationship offline and issues an invitation for one swimmer. Staff invitations use the same table with a fixed stored staff role. A Parent never chooses the role or swimmer from the acceptance request.
2. Generate 32 cryptographically random bytes in the privileged database issuance function. Deliver a base64url token once. Store only its SHA-256 digest. Revoke old pending invitations when resending. The database issues tokens and sets expiry exactly 72 hours after issuance.
3. The landing page exchanges a token through a same-origin POST after authentication. Keep it out of analytics, logs, query strings used by third parties and stored browser state. A URL fragment can carry it until exchange. Use no-referrer and validate Origin/CSRF context.
4. The database acceptance routine derives auth.uid(), reads the verified current Auth email from auth.users, and rejects anonymous or unverified accounts. Compare against the stored normalized email. Ignore caller-provided email, role, academy and relationship claims.
5. Lock the academy coordination row, then the invite. Check its digest, status, expiry and that its issuer still has an active Admin membership. Reject archived academies and swimmers and stale verification.
6. Get or create the matching role membership. Adding Parent preserves existing roles. A revoked membership cannot be silently reactivated by an invite created before its revocation. Get or create the verified guardian link from the stored invitation target and verification evidence.
7. Consume the invite, set acceptance actor/time, create the relationship and append the audit event in the same transaction. A failure rolls back every grant. Parallel accepts permit one state transition. A replay is rejected and creates no extra row.

Generic failure messages limit account and invitation enumeration. Rate-limit attempts at the application boundary. Token possession without verified matching identity and prior relationship verification grants no access.

## First Shark Aquatics administrator

After schema and RLS approval, a trusted operator verifies the owner's Auth identity out of band. Use the actual verified Auth UUID selected by that operator. An operator-only bootstrap transaction creates the Shark Aquatics academy, the profile if needed, its first active Admin membership and an audit event. It locks a stable bootstrap key and enforces the academy slug uniqueness.

Only an operator database connection or narrowly scoped server process can invoke bootstrap. Revoke execution from PUBLIC, anon and authenticated. The browser cannot choose to become the first Admin, and a first signup never creates an academy. A retry succeeds only for the exact already-approved mapping. A different proposed owner for an existing academy requires a separate reviewed handover.

Subsequent Admin additions/removals use active Admin authorization. Lock the academy before counting active Admins so concurrent demotions cannot remove the last one. Account/profile deletion must check every affected active academy and refuse deletion of a last Admin until ownership transfer. Lock those academy rows in UUID order before revoking memberships. Treat academy archival and account deletion as reviewed transitions. The migrations contain no Auth users, academy rows or memberships. The transactional local test suite defines synthetic fixtures that roll back.

## Table-by-table implementation plan

| Order | Table | Implementation and verification scope | Required gate |
| --- | --- | --- | --- |
| 1 | academies | Tenant identity, timezone checks and coordination locking | Bootstrap and archival tests |
| 2 | profiles | Auth identity linkage and self-only profile access | Profile field and account deletion tests |
| 3 | academy_memberships | Scoped roles, revocation and last-Admin guard | Cross-tenant, role escalation and race tests |
| 4 | coaches | Scoped display record and optional Coach membership | Role-qualified FK tests |
| 5 | swimmers | Safe operational identity and enum mappings | Tenant and validation tests |
| 6 | groups | Name uniqueness, levels and capacity | Range-aware capacity tests |
| 7 | group_coaches | Effective coaching and primary assignment | Range and role tests |
| 8 | group_swimmers | Historical allocations and transfers | Exclusion, level, capacity and race tests |
| 9 | schedule_rules | Recurrence versions and timezone handling | Date-boundary and duplicate-generation tests |
| 10 | sessions | Actual dates, lifecycle and group snapshots | Atomic snapshot and idempotency tests |
| 11 | session_coaches | Coach snapshots and substitutions | Revocation and historical access tests |
| 12 | session_roster | Frozen participants and reviewed amendments | Cross-group and stale-snapshot tests |
| 13 | attendance | Current marks keyed to roster | Unauthorized write and unique-mark tests |
| 14 | attendance_history | Revision stream and idempotent operations | Atomicity, stale version and replay tests |
| 15 | academy_invitations | Hashed token lifecycle and role binding | Expiry, identity and acceptance race tests |
| 16 | guardian_swimmers | Verified grants and revocations | Child isolation and sibling tests |
| 17 | swimmer_notes | Internal defaults and Admin publication | Parent visibility and edit-reset tests |
| 18 | audit_logs | Typed tenant targets and restricted event writes | Immutable history and redaction tests |

This is a dependency-oriented plan, not a generated migration sequence. Actor FKs can be added after their base tables exist. Complete grants, RLS and security tests in the same reviewed implementation before any API exposure. Use a local migration replay on PostgreSQL 17 and database-backed tests before seeking remote application approval. The full test catalogue and command-level RLS matrix are in [PHASE-2.1-RLS-MATRIX.md](PHASE-2.1-RLS-MATRIX.md).

## Remaining operational questions

1. Additive Coach and Parent memberships are approved.
2. One effective group per swimmer and one dated session per group/day are approved.
3. Confirm that a still-active Coach may read historical session snapshots they coached, until session access is explicitly revoked. Their current swimmer records and notes still require a current assignment.
4. Admin-set Parent history_visible_from is approved. Adult self-service remains a future decision.
5. Set the attendance opening/closure window, permitted backdated changes and roster correction process.
6. Enquiry persistence is deferred by approval. The registration demo stays in memory.
7. The invitation lifetime is exactly 72 hours. Confirm offline verification procedures and retention/anonymization rules before real use.
8. Identify the first Admin through a verified Auth UUID when implementation reaches provisioning.

Local implementation is authorized. Remote application and real administrator provisioning remain approval boundaries. Database execution results are recorded in PHASE-2.1-IMPLEMENTATION-REPORT.md.
