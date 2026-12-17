# Phase 10 — Parent progress and notifications

Prepared 12 December 2026. Status: **complete** (option A for all four decisions; built and verified 12 December 2026).

Goal: a parent opens `/parent` and immediately sees their child's attendance, the latest coach note and their progress. A new **Progrès** tab shows best times, improvements in plain French and achieved skills. The Notifications tab replaces its "not available yet" message with an in-app feed that has read/unread state per parent. Published data only, for the parent's own verified children only.

## What already exists

- **Times:** row security returns only **published** times, and only from the date the guardian's history becomes visible (Phase 8). `academy_best_times` works for a verified parent and computes points only from data they can read.
- **Skills:** a parent reads only **achieved** skills.
- **Notes:** a parent reads only **published** notes, from their visible-history date onwards. Coach-published notes arrived in Phase 9.
- **Attendance:** already on the home page and the Présences tab (own children, history date onwards).
- **Documents:** `academy_parent_document_statuses` returns only document records the Admin published, with expiry dates (Phase 6.8).
- **Not readable by parents today:** the academy's alert thresholds (Phase 7 radar settings are Admin-only), and anything about read/unread.

## Home ("Accueil"): what the parent sees first

The order is changed so the three things in the "done when" goal sit above the fold on a phone:

1. **Présence:** this month's rate plus the last 3 sessions with their marks (existing data, moved up).
2. **Dernière note du coach:** the most recent published note, with date and an "unread" dot if it hasn't been seen. Link: "Toutes les notifications".
3. **Progrès:** the best improvement as one plain sentence, the number of achieved skills, and the strongest stroke if known. Link: "Voir les progrès".

The rest of the current home (next sessions, month status, documents) stays below. A small badge on "Notifications" in the navigation shows the unread count.

## New tab: Progrès (per child)

- **Meilleurs temps:** one row per event and pool length: time, date, context (Entraînement / Chrono / Compétition) and World Aquatics points if the academy has set them.
- **Améliorations:** plain sentences, best first, for example:
  - "−1,2 s sur le 50 m nage libre (25 m) depuis octobre"
  - "Premier temps enregistré sur le 50 m dos : 44,80 s"

  Rule: for each event and pool length, compare the current best to the **first published time** (see decision 3). An improvement smaller than 0.1 s isn't shown. Slower times never produce a sentence.
- **Nage forte:** the Phase 8 rule (needs points on two strokes), or nothing.
- **Compétences acquises:** achieved skills with their date, grouped by level. Nothing about skills "en cours".
- Everything is derived from published rows only. If nothing is published yet: "Les temps et compétences apparaîtront ici dès que l'entraîneur les aura partagés."

## Notifications: in-app feed

One feed per parent, covering all their verified children (each item names the child). Newest first.

| Kind | Source | Appears when | Text (example) |
|---|---|---|---|
| Coach note | published `swimmer_notes` | published, from the visible-history date onwards | "Nouvelle note pour Lina · Bonne coulée…" |
| Absence alert | the child's own attendance marks | same rules as the Phase 7 radar: N absences in a row (an excused session breaks the streak) or this month's rate under the threshold with at least 3 marks | "Lina a été absente aux 2 dernières séances (5 et 7 décembre)." |
| Document reminder | published document statuses | a published certificate or insurance expired or expiring within 30 days, or a published document marked missing or refused | "Le certificat médical de Lina expire le 3 janvier." |

- **Read/unread:** each parent account has its own read state; two guardians of the same child each have theirs. Opening the feed doesn't mark everything read. Each item has "Marquer comme lu", and there is "Tout marquer comme lu". The unread count drives the badge.
- **Item keys** are stable, so an item stays read: `note:<id>`, `absence:<child>:streak:<first absence session>` or `absence:<child>:rate:<yyyy-mm>`, `document:<child>:<type>:<status>:<expiry date>`. A new expiry date or a new streak is a new, unread item.
- Items disappear on their own when the cause goes away (streak broken, document renewed). Read marks for gone items are kept and simply never shown.

## Database change (one additive migration + pgTAP)

`20261212180000_parent_progress.sql`
- Table `public.parent_notification_reads`: academy, parent membership, item key (pattern-checked), read time. Primary key (academy, parent membership, item key). Row security: a parent reads only their own rows; no direct writes.
- `academy_mark_notifications_read(academy, keys[])`: verified active parent only, writes their own read marks; repeating it is harmless; at most 200 keys per call.
- `academy_parent_alert_settings(academy)`: returns only the two thresholds (consecutive absences, minimum rate) to a parent with at least one verified child. Defaults (2 absences and 60 %, the same as the Admin radar) apply if the academy hasn't saved any. Admin settings are unchanged.
- pgTAP:
  - a parent reads only their own read marks, never another parent's (same child included);
  - another academy is refused; anonymous callers are refused; malformed keys are rejected;
  - parents see only published times and notes and achieved skills for their own verified children (re-checked here end to end with a coach-published note);
  - a revoked guardian link hides everything again;
  - the thresholds function refuses non-parents and parents without a verified child.

## App code

- `src/features/academy/parent/progress.ts` (pure): improvement sentences, French number and month formatting (`−1,2 s`, "depuis octobre"), grouping of achieved skills, the home progress summary.
- `src/features/academy/parent/notifications.ts` (pure): builds the feed from notes, attendance (reusing the radar `familyAlerts` logic) and document statuses; stable keys; unread count; sorting.
- `parentRepository`: published times, best times, achieved skills, alert thresholds, read marks, mark-read.
- `parentWorkspace` loads the extra data only for the selected child (feed: all verified children).
- Screens: Accueil reordered, new **Progrès** section in the existing parent navigation, Notifications feed with "Marquer comme lu" / "Tout marquer comme lu" (server actions), and the unread badge.
- Tests (`tests/parent-progress.test.ts`): improvement rules and wording, feed building and keys, unread counts, the per-child filter, and a repository test that every parent read goes through the parent role and the pinned academy. The authoritative "only published, only own verified children" proof is in pgTAP.
- Fixture: publishes a coach note and a few more times for Lina, adds a mark history that triggers one absence alert for Adam, and sets an expiring certificate for Lina.

## Email or WhatsApp later (not built in this phase)

Both would reuse this feed as their source: the same items and keys, so a message is never sent twice for one item.

**What both need:**
- **Opt-in per parent and per channel**, recorded with date and source, with a one-click way out. It must be off by default.
- **Preferences:** which kinds (notes, absences, documents) and a quiet-hours window.
- **A sending log:** item key, channel, time and result, to prevent duplicates and to answer "did we tell them?".
- **French templates** approved by the academy, with no health or payment details in the message itself. The message says "a new note is available" and links to the app.
- **A background job** that runs on the server. Nothing is sent from the browser.

**Email:** the simplest to start with. It needs a transactional provider (Resend, Postmark or similar), a verified sender domain for the academy (SPF/DKIM), an unsubscribe link, and a bounce/complaint webhook. Cost is low.

**WhatsApp:** the most-read channel for families in Tunisia and Algeria, but stricter. It needs:
- a **WhatsApp Business account** with a verified business and phone number, through Meta's Cloud API or a provider (Twilio, 360dialog…);
- **pre-approved message templates** for anything sent outside a 24-hour customer-initiated window. Every notification here falls in that case;
- **explicit opt-in** to WhatsApp messages and per-conversation pricing.

Phone numbers already exist in guardian contacts (Admin-only today); using them for sending needs the opt-in above.

**Suggested order:** email first (weekly digest plus immediate document reminders), WhatsApp second, once templates are approved.

## Out of scope

Sending anything (email, WhatsApp, push), parent replies, parent-editable preferences, the Swimmer workspace, and any change to what the Admin or Coach can publish.

## Decisions (owner, 12 December 2026: A for all four)

1. **Absence alerts to parents.**
   - **A (recommended):** show them automatically, with the academy's radar thresholds and neutral wording. The parent already sees these marks.
   - **B:** only after the Admin marks the radar follow-up as "contacté".
   - **C:** don't show absence alerts to parents.
2. **Document reminders.**
   - **A (recommended):** only for documents the Admin has published (expired, expiring within 30 days, missing or refused). An unpublished missing document stays silent, as decided in Phase 6.8.
   - **B:** also remind about every required document with no published record.
3. **Improvement baseline.**
   - **A (recommended):** compare the current best with the first published time on that event, worded "depuis <mois>".
   - **B:** compare only within the current season (since 1 September).
4. **What counts as read.**
   - **A (recommended):** items are marked read by the parent ("Marquer comme lu" / "Tout marquer comme lu").
   - **B:** opening the Notifications tab marks everything shown as read.

## Implementation report (12 December 2026)

Built as planned with option A for all four decisions.

Database (`supabase/migrations/20261212180000_parent_progress.sql`):
- `parent_notification_reads`: one read mark per parent account and item key. Row security returns only the caller's own marks; there are no direct writes.
- `academy_mark_notifications_read`: verified, active parent with at least one unrevoked child link; at most 200 well-formed keys; repeat-safe.
- `academy_parent_alert_settings`: only the two thresholds, only for a verified parent; defaults 2 and 60 %.
- `supabase/tests/database/parent_progress.test.sql`: published-only times, notes and skills for the parent's own verified children (coach-published items included); another family and another academy see nothing; the best time ignores an unpublished faster time; read marks are per parent (the second guardian has their own); malformed keys, more than 200 keys, coaches and anonymous callers are refused; a revoked guardian link hides everything again while the other guardian keeps access.

App:
- `src/features/academy/parent/progress.ts` and `notifications.ts` (pure), new data loading in `parent/access.ts` (selected child's progress; feed across all verified children), `markNotificationsRead` server action, `parentRepository.alertSettings / readKeys / markRead`.
- Accueil now opens with three cards: attendance this month with the last 3 marks, the latest coach note (with a "Nouveau" dot), and the progress line. New **Progrès** tab. Notifications feed with "Marquer comme lu" and "Tout marquer comme lu", and an unread badge in the navigation.
- `tests/parent-progress.test.ts` (10 tests); `tests/parent-workspace.test.ts` updated for the new Progrès section; `scripts/phase10-fixtures.mjs`.

Verified in the Linux workspace: typecheck passes for the source; 168 of 168 unit tests pass.

Verified on Windows by the owner: migration applied; pgTAP 483/483 across 9 files (453 existing + 30 new); phase 10 fixture; npm test 168/168; lint, build and typecheck pass.

Browser check at 375 px as the synthetic parent (built-in browser, local dev server) found one bug, now fixed:
- **Bug:** the new `parent_notification_reads` table links both `academy_memberships` and `academies`, so PostgREST saw a second path between them and refused the existing "memberships + academies" read with PGRST201. Every parent page showed "Le portail est temporairement indisponible", and the coach workspace uses the same read. Fixed by naming the relationship (`academies!academy_memberships_academy_id_fkey!inner`) in `parent/access.ts` and `coach/access.ts`. `scripts/phase10-parent-diagnose.mjs` (local only) runs every parent read and was used to find it.
- **Bug:** two notes published the same day could show in the wrong order. The feed now orders notes by their exact publication time.

After the fixes:
- Accueil opens, after the child picker, with this month's attendance (50 %, last 3 marks), the latest coach note with "Nouveau", and the progress line (−0,45 s sur le 50 m nage libre depuis décembre). The October time is older than the guardian's visible-history date, so it is correctly not counted.
- Notifications: 5 unread items across Lina and Adam (2 notes for Lina, 1 for Adam, Adam's December attendance alert, Lina's expiring certificate). "Marquer comme lu" brought it to 4, and that still held after a reload.
- Progrès: improvements, best times with points, achieved skills grouped by level.

Run `npm test`, `npm run lint` and `npm run typecheck` once more to cover the two fixes (both checked in the Linux workspace: typecheck passes, 168/168 tests pass).

Not verified: desktop layout in the browser, "Tout marquer comme lu" in the browser (same action as the single button, covered by unit tests), the coach workspace after the relationship fix (same one-line change as the parent page, which was verified).
