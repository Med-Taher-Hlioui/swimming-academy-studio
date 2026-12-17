# Phase 7 — Attendance radar and family follow-up (plan, awaiting approval)

Prepared 12 December 2026. Status: **complete 12 December 2026**. Implementation report at the end.

## Summary

A new Admin section, **Radar de présence** (`/admin/radar`), answers three questions on one screen: which swimmers are slipping, under which coach and group, and which families still need a call. Rates and alerts are computed from the existing `sessions`, `session_roster`, `session_coaches` and `attendance` tables, with the same rules as the Attendance register. One additive migration adds only what doesn't exist yet: the academy's alert thresholds and the follow-up status of each alert (to contact, contacted, resolved), with a history of who changed it and when. Nothing is sent automatically, and Parents see nothing new in this phase.

## Rates

Same definition as the existing Attendance register (`admin/attendance/model.ts`), so the numbers match across screens:

- **Rate = present ÷ marked**, where marked = present + absent + excused. Unmarked roster entries are counted separately and excluded from the rate. Withdrawn roster entries and cancelled sessions are excluded.
- **No marks → no rate** ("—"), never 0 %.
- Only sessions that already took place count: `session_date` on or before today (Tunis), status `open` or `closed`.

| View | Grouping | Source |
| --- | --- | --- |
| Per coach | Every session where the coach appears in `session_coaches` (primary or substitute), using the snapshot taken at the session | `sessions` + `session_coaches` |
| Per group | `sessions.group_id` | `sessions` |
| Per swimmer | The swimmer's roster entries | `session_roster` + `attendance` |

**Periods** (academy local dates):

| Period | Range |
| --- | --- |
| Semaine | Monday to Sunday containing the chosen day |
| Mois | Calendar month |
| Saison | 1 September to 31 August |

## Alert rules

| Alert | Rule | Default | Who acts |
| --- | --- | --- | --- |
| **Absences consécutives** | The swimmer's last N marked sessions are all `absent` | N = 2 | Contact the family |
| **Assiduité faible** | Swimmer's rate in the current month is below X %, once at least 3 sessions are marked (so one absence in the first week doesn't trigger it) | X = 60 % | Contact the family |
| **Séance non renseignée** | A session that took place (open or closed, date ≤ today) has roster entries with no mark | — | Follow up with the session's coach; not a family call |

- An excused absence (`excused`) is not an absence and **breaks the streak**: the count starts again after it (decision 2).
- Thresholds are **per academy**: N between 2 and 10, X between 10 and 100. Editable by the Admin on the radar page.
- Alerts are **computed on the fly**, never stored. Only the follow-up of a family alert is stored.

## "À contacter" list (families)

One row per open family alert:

| Column | Content |
| --- | --- |
| Nageur | Name, group(s), coach(es) of the current group |
| Responsable | Guardian contacts linked to the swimmer (name, phone, e-mail), Admin-only data that already exists |
| Motif | "2 absences consécutives" or "Assiduité 45 % en décembre" |
| Dernière présence | Date of the last `present` mark, or "Aucune présence enregistrée" |
| Suivi | À contacter (default), Contacté, Résolu, with who changed it and when |
| Message | Ready-to-copy French message, plus a `tel:` link when a phone number exists. No SMS, WhatsApp or e-mail is sent by the app. |

Message template (example):
> Bonjour, nous avons remarqué que Lina n'a pas pu venir aux 2 dernières séances du Groupe synthétique (2 et 9 décembre). Tout va bien ? N'hésitez pas à nous dire si vous avez besoin d'adapter son planning. L'équipe Shark Aquatics

**Follow-up lifecycle**

- An alert has a stable key, so a status survives page reloads: absences streak → the last absent session; low rate → the month (`YYYY-MM`).
- A new streak or a new month creates a new alert, back at "À contacter".
- "Résolu" alerts disappear from the default list. A filter shows them.
- When the alert no longer applies (the swimmer came back), it leaves the list on its own; its follow-up history stays.

## Who sees what

| Role | Radar and follow-ups | Thresholds |
| --- | --- | --- |
| Admin | Own academy only | Read and change |
| Coach | Nothing in this phase (Coach workspace is Phase 9) | — |
| Parent | Nothing in this phase (proposed for Phase 10, decision 3) | — |
| Anonymous, other academy | Nothing | — |

## Database change (one additive migration)

File: `supabase/migrations/<timestamp>_attendance_radar.sql`

1. `private.attendance_alert_settings`: `academy_id` (primary key), `consecutive_absences smallint` (2–10, default 2), `minimum_rate smallint` (10–100, default 60), `row_version`, `updated_by_membership_id`, `updated_at`. Missing row = defaults.
2. `private.attendance_followups`: `id`, `academy_id`, `swimmer_id`, `alert_kind` (`consecutive_absences` | `low_rate`), `alert_key` (session id or `YYYY-MM`), `status` (`to_contact` | `contacted` | `resolved`), `note` (optional, max 500), `row_version`, `updated_by_membership_id`, `updated_at`. Unique on academy + swimmer + kind + key.
3. `private.attendance_followup_events`: append-only history (`followup_id`, previous and new status, note, actor membership, timestamp). No update or delete.
4. RLS: Admin read only, same pattern as the existing `private` extension tables. All writes through RPCs.
5. RPCs (private function + public wrapper, Admin only, optimistic `row_version`):
   - `academy_save_attendance_alert_settings(p_academy, p_expected, p_consecutive, p_minimum_rate)`
   - `academy_set_attendance_followup(p_academy, p_swimmer, p_kind, p_key, p_expected, p_status, p_note)`: creates the follow-up on first change, appends an event every time.
6. Admin views with `security_invoker`, the same pattern as the other `academy_admin_*` views.

pgTAP file `supabase/tests/database/attendance_radar.test.sql`:
- defaults when no settings row; Admin saves settings; bounds rejected; stale version rejected;
- Admin sets a follow-up to Contacté then Résolu; each change adds exactly one event with actor and time; events cannot be updated or deleted;
- Parent, Coach, another academy's Admin and anonymous callers can't read or write settings or follow-ups;
- a follow-up for a swimmer of another academy is rejected;
- the existing 328 assertions still pass.

## Screens

| Screen | Change |
| --- | --- |
| Admin navigation | New "Radar" link (`/admin/radar`) after Présences |
| `/admin/radar` (new) | Period switch (Semaine, Mois, Saison) and date. Counters: families to contact, sessions without marks, academy rate. **À contacter** list (above). **Par entraîneur** and **Par groupe** tables (rate, present/absent/excused/unmarked, swimmers on alert); a coach or group opens its swimmers sorted by rate. **Séances non renseignées** list with coach and link to the register. **Seuils d'alerte** small form. Mobile: one card per row. |
| Admin Overview | New card "Radar de présence": families to contact, sessions without marks, link to the radar |
| Attendance register | Unchanged |

## Tests

Unit (`tests/admin-radar.test.ts`): period ranges (week Monday–Sunday, month, season across the year boundary); rates match the register's rule (excused in the denominator, unmarked excluded, no marks → null); streak detection where an excused session resets the count, exactly N, unmarked sessions ignored; low-rate rule including the 3-mark minimum; unmarked-session detection excludes future, scheduled and cancelled sessions; per-coach grouping includes substitutes; alert keys are stable; follow-up status merging and "Résolu" hiding; French message text; repository calls pin the academy and validate thresholds and statuses.

Browser (local, synthetic fixtures): extend `scripts/phase673-fixtures.mjs` data, or add a Phase 7 fixture, with one swimmer on a 2-absence streak, one under 60 %, and one session left unmarked. Check the radar, the follow-up changes and the Overview card at 375 px and 1280 px.

## Out of scope

Automatic SMS, WhatsApp or e-mail sending; Parent notifications (Phase 10); Coach access (Phase 9); predictions or scoring beyond the two rules.

## Decisions (owner, 12 December 2026)

1. **Season:** 1 September to 31 August.
2. **Excused absences:** not an absence; an excused session breaks the streak.
3. **Parents:** alerts stay Admin-only; Parent notifications come in Phase 10.
4. **Low-rate alert:** needs at least 3 marked sessions in the month.

## Implementation report (12 December 2026)

### Delivered

| Area | Files |
| --- | --- |
| Migrations | `20261212120000_attendance_radar.sql`: thresholds, follow-ups, append-only history (trigger), Admin-only RLS, two Admin RPCs, three Admin views; the author's display name is stored with each change because profiles are private. `20261212121000_radar_trigger_privileges.sql`: removes the default PUBLIC execute grant from the trigger function (caught by the existing `rpc_hardening` test) |
| pgTAP | `supabase/tests/database/attendance_radar.test.sql` |
| Rules | `src/features/academy/radar/rules.ts`: periods, rates (same rule as the register), streak and low-rate alerts, unmarked sessions, per-coach and per-group breakdowns, follow-up merge, French message |
| Backend | `backend/repositories.ts`: thresholds, follow-ups, all guardian links. `admin/actions.ts`: `radarSettings` and `followup` operations |
| Admin | New `/admin/radar` (`admin/radar/radar.tsx`, `load.ts`, `copy-button.tsx`): period switch, counters, "Familles à contacter" with guardian contact, call link, copyable message and follow-up form, per-coach and per-group breakdowns, unmarked sessions with a link to the register, threshold form. Navigation link. Overview card "Radar de présence" |
| Tests | `tests/admin-radar.test.ts` (10 tests) |
| Fixture | `scripts/phase7-fixtures.mjs`: adds fictional radar data to the local synthetic academy only (slug `p673-…`) |

### Verification

| Check | Result |
| --- | --- |
| `npx supabase migration up` (local) | Both migrations applied |
| `npx supabase test db` | **360/360 pass** in 6 files (first run failed `rpc_hardening` test 3 on the trigger function's PUBLIC grant; fixed by the second migration) |
| `npm test` | **133/133 pass** (123 existing + 10 new) |
| `npm run lint`, `npm run typecheck`, `npm run build` | Pass |
| Fixture | Added "Groupe radar" with Yasmine (streak + low rate), Omar (low rate only), one unmarked session |
| Browser (`/admin/radar`, follow-up changes, Overview card, 375 and 1280 px) | Checked by the owner on the local app with the synthetic accounts; reported working |

### Not in this phase

Parent alerts (Phase 10), Coach access (Phase 9), any automatic SMS, WhatsApp or e-mail.
