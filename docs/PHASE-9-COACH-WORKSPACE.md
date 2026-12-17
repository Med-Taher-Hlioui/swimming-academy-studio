# Phase 9 — Coach workspace

Prepared 12 December 2026. Status: **complete** (option A for all four decisions; built and verified 12 December 2026).

Goal: a coach signs in on a phone at `/coach`, takes attendance, records times and publishes a note, and cannot see any swimmer outside the groups assigned to them on that date. All screens are in French, designed for 375 px first, then desktop.

## What already exists (and what's missing)

The database already gives coaches most of what they need. Everything below is enforced by row security and database functions, not by the app.

| Need | Today | Gap |
|---|---|---|
| See own swimmers | `swimmer_read` uses `coach_swimmer`: swimmer is in a group assigned to the coach **today**, or on the roster of an upcoming session the coach runs | none |
| See own sessions and rosters | `coach_session` (coach linked to the session, access not revoked) | none |
| Mark attendance | `academy_mark_attendance`: coach allowed when the session is **open** and is theirs; past/today only | none |
| Open / close a session | `academy_session_status` is **Admin-only** | coach cannot open today's session, so cannot take attendance alone → **new function** |
| Times, best times, skills | Phase 8 functions accept a coach for their own swimmers | none |
| Write a note | `academy_save_note`: coach allowed for own swimmers; edits limited to own notes | none |
| Publish a note | `academy_publish_note` is **Admin-only** | coach cannot publish → **new function** |
| Sign-in | Parent invitation flow (token, 72 h, bound to the verified e-mail). The issue function already accepts the `coach` role | no Coach pages, no Admin form for coach invitations, no way to link the accepted account to the coach card in the UI |
| "Late" mark | Attendance allows only `present`, `absent`, `excused` | see decision 1 |

## Navigation

Mobile: a fixed bottom bar with four tabs; desktop: the same four as a left sidebar.

1. **Aujourd'hui** (`/coach`)
2. **Mes nageurs** (`/coach/swimmers`)
3. **Chronos** (`/coach/times`)
4. **Notes** (`/coach/notes`)

Drill-down screens (no tab): **Appel** (`/coach/sessions/[id]`) and **Fiche nageur** (`/coach/swimmers/[id]`). Header: academy name, coach name, "Se déconnecter".

## Screens and their one main action

### Aujourd'hui
Today's sessions where I am a coach (group, time, number of swimmers, status: à venir / ouverte / clôturée), plus a short "Séances non renseignées" list for my past sessions this week that still have unmarked swimmers.
**Main action:** "Faire l'appel" on a session card. One tap opens the session if it is still scheduled, then goes straight to the Appel screen.

### Appel
The session roster, one row per swimmer with a large three-button control: **Présent / Absent / Excusé**. Each tap saves immediately (repeat-safe request id, version check); a small tick confirms the save, and an error puts the row back with a French message. A **"Tous présents"** button marks every still-unmarked swimmer present, so a normal session takes one tap plus corrections: well under 30 seconds. Counter at the top ("12 / 14 renseignés").
**Main action:** marking. A secondary "Clôturer la séance" button appears once everyone is marked.

### Mes nageurs
All swimmers across my groups today: name, group, level. Search by name and a level filter (Débutant / Intermédiaire / Avancé), both kept in the URL.
**Main action:** open a swimmer's profile.

### Fiche nageur
- **Meilleurs temps:** per event and pool, with the context label (Entraînement / Chrono / Compétition), date, points when the competition sex is set, and whether it is published to the family.
- **Progression:** pick an event; a small line chart (hand-drawn SVG, no chart library) of that event's times over time, with faster times higher and the best time marked.
- **Nage forte:** from the Phase 8 rule, or "Pas encore assez de temps".
- **Compétences:** the checklist for the swimmer's level, with the three statuses; "Acquis" asks for a date (today by default).
- **Assiduité:** attendance rate over my sessions this season (present ÷ marked), same rule as the radar.
- **Notes:** the swimmer's notes, newest first, with "Interne" or "Publiée" labels.

**Main action:** "Ajouter un chrono" (opens Chronos with this swimmer pre-selected). Publishing a time to the family is a separate button on each time.

### Chronos
Two modes, picked at the top: **Séance** (context: entraînement) or **Chrono** (context: time trial). Pick the event, pool (25 m / 50 m) and date (today by default), then tick swimmers from my groups. Each ticked swimmer gets a time field that accepts `1:05.32`, `65.32` or `65,32` and shows the parsed value as you type. Moving to the next field goes straight to the next swimmer.
**Main action:** "Enregistrer les temps". Rows are saved one by one; a failed row stays on screen with its error and the others are kept. Times are saved **internal**; publishing is a separate, explicit step.

### Notes
My recent notes (filter: toutes / internes / publiées), and a form: swimmer, text, then two clearly different buttons:
- **"Enregistrer (interne)"**: staff only.
- **"Publier aux parents"**: saves, then publishes after a confirmation step that names the swimmer ("Cette note sera visible par la famille de Lina.").

An internal note can be published later with the same confirmed action. Published notes show who published them and when.
**Main action:** write a note.

## Access rules

- Every page calls a server-side coach check: signed-in, verified e-mail, active **coach** membership in the academy, active academy. If the account is linked to no coach card, the page says so and shows nothing else.
- What a coach can read and write is decided by the database (row security plus the functions above), never by hiding things in the page. A swimmer or session id typed into the URL for someone outside my groups gives the usual "introuvable" page.
- "My groups" is **date-effective**: a group counts only while my assignment covers today. The day after an assignment ends, its swimmers disappear; an assignment starting tomorrow shows nothing yet. Swimmers on the roster of an upcoming session I run are also visible (existing rule, e.g. a substitute coach).
- Coaches never see: subscriptions and payments, documents, guardian contacts, birth dates, competition sex, other coaches' groups, the radar.
- Coach cookies are separate from Admin and Parent cookies (`shark-local-coach`, path `/coach`), local-only for now (`SHARK_LOCAL_COACH=1`, same loopback rules as the Parent workspace). No Vercel Preview wiring in this phase.

## Sign-in (reusing the Parent invitation flow)

1. **Admin**, on the coach's card in `/admin/coaches`: "Inviter ce coach par e-mail" issues a one-time token through the existing `academy_issue_invitation` with role `coach`, shown once to copy.
2. **Coach**: `/coach/login` (e-mail + password, same as Parent), then `/coach/invite` to paste the token. A new coach-only accept function, the coach twin of `academy_accept_parent_invitation`, refuses tokens issued for other roles.
3. **Link:** see decision 2.

## Database change (one additive migration + pgTAP)

`20261212160000_coach_workspace.sql`
- `academy_coach_session_status(academy, session, status, expected)`: coach of that session only, session dated **today**; scheduled → open, open → closed. The Admin function is unchanged.
- `academy_coach_publish_note(academy, note, expected)`: the coach must have authored the note, the swimmer must still be theirs, and the note must not be deleted. Sets the same publication fields as the Admin function.
- `academy_accept_coach_invitation(token)`: coach-only twin of the Parent accept function (plus linking, if decision 2 is A).
- Everything revoked from public/anon/service_role and granted to authenticated, so `rpc_hardening` stays green.

pgTAP (`coach_workspace.test.sql`):
- A coach opens and closes only their own session, today only.
- A coach publishes only their own notes for their own swimmers; a parent sees the note only once it is published.
- Coach visibility follows dates: assignment ended yesterday → no swimmer; starting tomorrow → no swimmer; current → visible.
- Another group's swimmers, sessions and notes stay invisible, and another academy is refused.
- A coach invitation can't be accepted on the Parent route, and a Parent invitation can't be accepted on the Coach route.

## App code

- `AcademyRole` gains `coach`; a `coachRepository` reuses the Phase 8 write set (times, skills, best times) and adds today's sessions, roster, attendance marks, session open/close, notes and own-swimmer reads.
- Pure rules in `src/features/academy/coach/rules.ts`: today and unmarked-session selection, "tous présents" plan, progression chart points, season attendance rate, batch time-entry parsing, note publication guard.
- Reuse: radar `tallyOf` and season period; Phase 8 `parseSwimTime`, `formatSwimTime`, `strongestStroke`, labels; Parent sign-in form pattern; Admin `SaveButton` and form patterns.
- Unit tests for every action, including "a coach sees only swimmers assigned on that date" at the repository and rules level. The authoritative check is in pgTAP.
- Fixture script: links the synthetic coach account to "Coach radar" (or a new coach card), creates today's session for its group, adds a few times.

## Out of scope

Creating or generating sessions (Admin), substitutions, editing other coaches' notes, unpublishing, the Parent display of times and skills (Phase 10), push notifications, offline mode.

## Decisions (owner, 12 December 2026: A for all four)

1. **"En retard" mark.** The database knows only Présent / Absent / Excusé, and the radar and Parent screens use those three.
   - **A (recommended):** keep the three marks; the button set is Présent / Absent / Excusé.
   - **B:** add "En retard", counted as present in rates. This touches the attendance check, the mark function, radar rules, Parent labels and their tests.
2. **Linking the coach account to the coach card.**
   - **A (recommended):** the invitation is issued from a specific coach card and accepting it links the account to that card automatically. This adds a nullable `coach_id` to invitations, used by the coach accept function only.
   - **B:** generic coach invitation, then the Admin links the account manually on the coach card ("Associer le compte").
3. **Who can publish a note.**
   - **A (recommended):** a coach publishes only notes they wrote, for their own swimmers. Admin can still publish any note.
   - **B:** a coach can publish any colleague's note for their own swimmers.
4. **Times recorded from Chronos.**
   - **A (recommended):** always saved internal; publish per time from the swimmer profile.
   - **B:** add an optional "Publier aux parents" checkbox on the batch, off by default.

## Implementation report (12 December 2026)

Built as planned with option A for all four decisions.

Database (`supabase/migrations/20261212160000_coach_workspace.sql`):
- `academy_coach_session_status`: the coach of a session opens it (scheduled → open) or closes it (open → closed), today only.
- `academy_coach_publish_note`: the authoring coach publishes their own note for a swimmer currently theirs. For this, the note-publisher foreign key no longer requires an Admin membership, and the `guard_note` trigger now also accepts the authoring coach (Admins unchanged; editing a published note still makes it internal again).
- `academy_issue_coach_invitation` (Admin, from a coach card not yet linked) and `academy_accept_coach_invitation` (coach-only twin of the Parent accept). Accepting links the account to the card in the same transaction; any failure rolls the acceptance back. New nullable `coach_id` on invitations, coach role only.
- `supabase/tests/database/coach_workspace.test.sql`: date-effective visibility (ended yesterday, starting tomorrow, current), another group, another academy, session open/close rules, attendance only once open, note publication rules (author only, family sees it once published, trigger refuses another publisher), invitation route separation, single use, card linking.

App:
- `/coach` (Aujourd'hui), `/coach/sessions/[id]` (Appel), `/coach/swimmers`, `/coach/swimmers/[id]`, `/coach/times`, `/coach/notes`, `/coach/login`, `/coach/invite`. French, mobile bottom bar, sidebar from 900 px. Classes use a `cw-` prefix to avoid clashing with Admin's `coach-*` styles.
- `src/features/academy/coach/`: `rules.ts` (pure), `access.ts` (server-only reads behind the coach check), `actions.ts` (server actions), `ui.tsx`, `attendance-board.tsx` (one-tap marks, "Tous présents"), `time-entry.tsx`, `note-forms.tsx` (separate internal and publish buttons, confirmation naming the swimmer), `progress-chart.tsx` (SVG), `coach.css`.
- `coachRepository` in `backend/repositories.ts` (role `coach`), reusing the Phase 8 write set.
- Local coach config: `SHARK_LOCAL_COACH=1`, cookie `shark-local-coach` on `/coach`, loopback only, no Vercel path. Proxy matcher includes `/coach`.
- Admin: "Inviter ce coach par e-mail" on the coach card in `/admin/coaches` while the card has no linked account.
- `tests/coach.test.ts` (15 tests) including "a coach sees only swimmers assigned that day to a group assigned to them that day"; `scripts/phase9-fixtures.mjs`.

Verified in the Linux workspace: typecheck passes for the source; 158 of 158 unit tests pass.

Verified on Windows by the owner: migration applied; pgTAP 453/453 across 8 files (413 existing + 40 new; one fixture fix in the new test file before the passing run); phase 9 fixture; npm test 158/158; lint, build and typecheck pass.

Browser check at 375 px with the synthetic coach account (built-in browser, local dev server):
- Aujourd'hui shows today's session; "Faire l'appel" opened it and went to the roster.
- Nour marked Absent, then "Tous présents" marked Ines and Youssef present without overwriting Nour; the marks survived a reload.
- Mes nageurs lists only Ines, Nour and Youssef; Lina's profile URL returns "Page not found".
- Chronos with Ines preselected: 36,20 saved as 36.20, shown as the new best time and in the progress chart.
- A note written on Ines's profile was published only after ticking the confirmation naming her; it shows as "Publiée".

Fixed after the browser check: the note form now closes its publish confirmation after a successful save, and the header no longer overlaps on a phone. Rerun `npm run lint` and `npm run typecheck` to cover these two small edits.

Not verified: desktop layout in the browser, the Admin "Inviter ce coach" form in the browser (the invitation flow itself is covered by pgTAP and used by the fixture), and the Parent view of the published note (covered by pgTAP; the Parent screens are Phase 10).
