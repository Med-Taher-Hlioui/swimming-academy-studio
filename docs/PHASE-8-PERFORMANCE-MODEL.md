# Phase 8 — Performance model

Prepared 12 December 2026. Status: **complete** (plan approved and built 12 December 2026). Database and backend only; screens come in Phase 9 (Coach) and Phase 10 (Parent).

## Summary

The backend will record swim times, return each swimmer's best times and strongest stroke, and track a skills checklist per level. One additive migration adds two reference tables (events, base times), four academy tables (season categories, results, skills, plus append-only history for results and skills) and the read/write functions. Access reuses the existing rules: a **coach** reaches only swimmers of their current groups or upcoming sessions (`private.coach_swimmer`), an **Admin** the whole academy, a **Parent** only published items of their own verified child (`private.parent_history_from`).

## Events

Codes and French labels match ESS Digital.

| Stroke | Code | Distances (m) |
| --- | --- | --- |
| Nage libre | NL | 25, 50, 100, 200, 400, 800, 1500 |
| Dos | DOS | 25, 50, 100, 200 |
| Brasse | BR | 25, 50, 100, 200 |
| Papillon | PAP | 25, 50, 100, 200 |
| 4 Nages | 4N | 100 (25 m pool only), 200, 400 |

- Event = stroke + distance, stored as a reference table (`public.swim_events`, code such as `NL-50`).
- **Pool length (25 m or 50 m) is stored on each time**, not on the event, because the same event is swum in both pools. Best times are kept separately per pool.
- 25 m events exist for young swimmers. They have no World Aquatics base time, so they never earn points.

## Season categories

- Values: Poussins, Benjamins, Minimes, Cadets, Juniors, Seniors, and **Non déterminée** until an Admin confirms.
- One row per swimmer per season (`2026-2027`, September–August, the same season as the radar).
- **Admin only** sets or confirms a category. No automatic calculation from the birth date in this phase, because the federation's age bands can change; a suggestion can come later once the Tunisian bands are confirmed.
- Coaches read the categories of their swimmers; Parents read their own child's.

## Time results

| Field | Rule |
| --- | --- |
| Swimmer, event, pool | Required; event from the reference table; pool 25 or 50 |
| Time | Whole hundredths of a second, above 0 and under 60 minutes (shown as 1:05.32) |
| Date swum | Required, not in the future (academy local date) |
| Context | `training`, `time_trial`, `competition`; optional competition name (max 120) |
| Recorded by | Membership of the coach or Admin who entered it |
| Publication | `internal` by default; `parent_visible` only after an explicit publish, like notes |
| Corrections | Changing the time, date, event, pool or context appends a history row (previous values, new values, reason, who, when). Deleting is a soft delete with a reason, also in the history. History is append-only. |

**Best times** are never stored. A function returns, per swimmer, event and pool, the fastest non-deleted time with its date and context. Parents get the same function limited to published times.

## Strongest stroke

**Method: World Aquatics points**, the standard way to compare different events.

- Points = 1000 × (B ÷ T)³, where T is the swimmer's time and B the base time for that event, pool and sex ([World Aquatics](https://www.worldaquatics.com/swimming/points)). The result is rounded down to a whole number.
- Base times are stored as data (`public.swim_base_times`: event, pool, sex, base time, validity period, source). World Aquatics publishes them once a year, separately for men and women and for the 25 m and 50 m pools; the 25 m-pool table currently runs 1 September 2025 – 31 August 2026 ([base times PDF](https://resources.fina.org/fina/document/2026/01/27/3886f5b2-5bcf-464e-a626-059be2ed4567/Points-Base-times-SCM-and-LCM-2026_01.2026.pdf)). The migration loads the current official tables; a later migration adds next year's.
- For each of NL, DOS, BR and PAP, take the swimmer's highest points over all distances and both pools. **Strongest stroke = the stroke with the most points.** 4N is shown with its own points but is not a "stroke".
- Shown only when at least **2 strokes** have a time with points; otherwise "Pas encore assez de temps".

**Limits for young swimmers** (stated in the coach and parent screens later):
- Base times are world records, so children's scores are low (often 100–400 points). Only the comparison between the child's own strokes is meaningful, never the number on its own.
- A stroke swum only over 25 m has no points, so it can't win.
- Few recorded times, or times on unusual distances, make the result unstable. The function returns how many times it used.
- Hand-timed training times are less precise than competition times; they still count, labelled with their context.
- Points need the swimmer's competition sex (Admin-only F/M) to pick the right base table; without it, no points are shown.

## Skills

- Checklist per level (`beginner`, `developing`, `advanced`, the levels already used for swimmers and groups). A starting catalogue, editable later:

| Level | Skills (French labels) |
| --- | --- |
| Débutant | Flottaison ventrale · Flottaison dorsale · Coulée en position profilée · Battements de jambes · Respiration latérale · Entrée dans l’eau en sécurité |
| En progression | Crawl 25 m avec respiration · Dos 25 m · Jambes de brasse · Battements ondulatoires · Virage culbute · Plongeon de départ |
| Avancé | Papillon 25 m · Virage brasse et papillon · Virage dos · Coulée sous-marine 10 m · Enchaînement 4 nages · Départ de dos |

- Status per swimmer and skill: `not_started` (default when no row), `working_on`, `achieved` with the date achieved (required, not in the future).
- Each change appends a history row (previous and new status, who, when).
- Written by Admin, or by a coach for their own swimmers.

## Who can read and write

| Data | Admin (own academy) | Coach | Parent | Others |
| --- | --- | --- | --- | --- |
| Events, base times | Read | Read | Read | Read (reference data, no personal data) |
| Season categories | Read, write | Read, own swimmers | Read, own child | Nothing |
| Time results | Read, write, publish | Read and write, own swimmers; publish their own swimmers' times | Read published times of own child, from the history start date | Nothing |
| Result history | Read | Read, own swimmers | Nothing | Nothing |
| Skills | Read, write | Read and write, own swimmers | Read achieved skills of own child | Nothing |
| Skill history | Read | Read, own swimmers | Nothing | Nothing |

"Own swimmers" = `private.coach_swimmer`: swimmers in a group the coach is assigned to today, or on the roster of the coach's upcoming sessions. A coach who leaves a group loses write access to its swimmers but their past entries stay.

## Database change (one additive migration)

- Reference tables: `public.swim_events`, `public.swim_base_times`, `public.skill_catalogue` (seeded; read-only for everyone signed in).
- Academy tables (RLS enabled, no direct writes): `public.swimmer_season_categories`, `public.swim_results`, `public.swim_result_history`, `public.swimmer_skills`, `public.swimmer_skill_history`.
- Swimmer sex for points: a nullable `competition_sex` (`F` / `M`) in `private.swimmer_private_details`, Admin only.
- RPCs (private function + public wrapper, optimistic `row_version`, every new function revoked from PUBLIC): record, correct, delete and publish a time; set a skill status; set a season category; set competition sex.
- Read functions: best times (Admin/Coach and Parent variants), points per result, strongest stroke.

pgTAP (`supabase/tests/database/performance_model.test.sql`):
- coach writes for their group's swimmer; **coach cannot write for another group's swimmer**; coach of another academy denied;
- **parent cannot read unpublished times**, reads published ones of their own child only, never another family's;
- **cross-academy access denied** for every table and function;
- corrections and deletions append history; history can't be updated or deleted;
- best time returns the fastest non-deleted time per event and pool; deleted times are ignored;
- points formula on a known example (base 23.61 s, time 30.00 s → 487 points);
- invalid times, future dates, unknown events and 4N 100 m in a 50 m pool are rejected;
- the existing 360 assertions still pass, including `rpc_hardening`.

Unit tests (`tests/performance.test.ts`): time parsing and formatting (`1:05.32` ↔ 6532), event validation, points and rounding, strongest stroke with ties and too little data, skill status rules, repository calls pinned to the academy.

Synthetic fixture: a few fictional times and skills for the local synthetic swimmers only.

## Out of scope

Screens (Phases 9 and 10), age-based category suggestions, importing results from competition files, relay events, academy-editable skill catalogue.

## Decisions (owner, 12 December 2026)

1. **Sex for points:** add an Admin-only `competition_sex` (F/M), used only to choose the base table. No points until it is set.
2. **Times that count:** all contexts (training, time trial, competition) count for best times and points; each best time shows its context.
3. **Skills for Parents:** achieved skills are visible to the Parent automatically; "en cours" stays internal.
4. **Publishing times:** coaches publish their own swimmers' times; Admins publish any.

## Implementation report (12 December 2026)

Files added:

- `supabase/migrations/20261212140000_performance_model.sql`: reference tables (22 events, World Aquatics base times for the 25 m pool 2025–2026 and 50 m pool 2026, 18 skills), `competition_sex` on private details, season categories, swim results with soft delete and publication, append-only result and skill history, row security for Admin, Coach and Parent, write functions and `academy_best_times`.
- `supabase/tests/database/performance_model.test.sql`: coach limited to own group, parent sees only published times of own child (never another family), cross-academy denial, append-only history, best time ignores deleted times, points (23.61 s base, 30.00 s → 487), invalid inputs (future date, unknown event, 100 m medley in a 50 m pool, zero time, stray competition name).
- `src/features/academy/performance/rules.ts`: events and French labels, time parsing and formatting, points, strongest stroke, season, category and skill labels.
- Repository: Admin `recordSwimResult`, `correctSwimResult`, `deleteSwimResult`, `publishSwimResult`, `setSwimmerSkill`, `bestTimes`, `listSwimResults`, `listSwimmerSkills`, `listSeasonCategories`, `setSeasonCategory`, `saveCompetitionSex`; Parent `publishedSwimResults`, `achievedSkills`, `bestTimes`. The write set is shared so the Coach area (Phase 9) can reuse it.
- `tests/performance.test.ts` (10 tests) and `scripts/phase8-fixtures.mjs` (synthetic times and skills for Lina and Adam).

Verified in the Linux workspace: typecheck passes; 143 of 143 unit tests pass.

Verified on Windows by the owner: migration applied to the local stack; pgTAP 413/413 across 7 files (360 existing + 53 new); fixture added 8 times (3 published), 5 skills (3 achieved) and 1 season category; npm test 143/143; lint, typecheck and build pass.

Not verified: no browser check, because this phase has no screens (Phases 9 and 10). One fixture bug (an unescaped apostrophe in a competition name) was fixed before the successful run.
