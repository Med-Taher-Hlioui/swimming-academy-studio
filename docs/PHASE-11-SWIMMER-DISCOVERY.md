# Phase 11 — Swimmer interface (discovery, approved)

Prepared 12 December 2026. Status: **approved by the owner on 12 December 2026** with one change: own logins start at **15**, not 13 (decision 1 = B). No code, migration or test is written in this phase.

> **Owner decisions:**
> 1. Own login from **15**. Swimmers under 15 are seen through the parent's account.
> 2. One verified guardian grants access; any guardian can pause or remove it.
> 3. A separate "Partager avec le nageur" choice for notes.
> 4. Times: the same published times as parents (default A, not asked separately).
> 5. Goals later.
> 6. No points under 13.
>
> Where the text below says 13 for the login threshold, read 15. The points rule still uses 13.

The Swimmer is the fourth door of the platform. It answers one question: **"What did I achieve and what's next?"**. It reuses what the coach already records (sessions, times, skills, notes) and adds no new kind of data except, optionally, goals. Most swimmers are children, so the defaults favour the parent's control, as little data as possible, and progress measured only against the swimmer's own past results.

## 1. Who gets access

| Age on the day access is granted | Access | How they see it |
|---|---|---|
| Under 13 | **No own login** | The parent opens **"Vue de Lina"** in their own Parent workspace. It shows the same swimmer screens, read-only, in a child-friendly layout. |
| 13 to 17 | **Own login, granted by a parent** | Separate account and cookie at `/nageur`. The parent can pause or remove access at any time. |
| 18 and over | Own login | Invited by the Admin, or by a parent if the link already exists. The swimmer can also have their own account without a guardian. |

- **Age** comes from the birth date the Admin already stores. It's private and only the Admin can read it. The database checks it when access is granted. If no birth date is recorded, the swimmer is treated as under 13 until the Admin fills it in.
- **Why 13:** it's a common minimum age for online accounts, and most teen swimmers start training more on their own around then. It's a setting, not a law: see decision 1. The academy should check local rules on minors' data in Tunisia and Algeria before launch. Nothing in this plan depends on a specific threshold.
- **Turning 18** doesn't remove parent access or change anything on its own. A later phase can ask the adult swimmer whether parents should keep seeing their data.

## 2. How a minor's access is granted and controlled

The parent decides, and every step leaves a trace.

1. **Grant.** In the Parent workspace, on the child's page: "Donner un accès à Lina". The parent enters the e-mail address Lina will use and confirms a short French text: what Lina will see, what she won't see, and that the parent can stop it at any time. The database checks that this parent is a **verified guardian** of Lina, that Lina is 13 or older, and that she has no other active swimmer account. It then issues a single-use invitation for 72 hours, the same mechanism as Parent and Coach invitations.
2. **Accept.** Lina signs in at `/nageur/login` with that e-mail and pastes the token at `/nageur/invite`. A swimmer-only accept function refuses tokens issued for any other role, as the Coach one does.
3. **Control.** On the same child page the parent sees "Accès de Lina : actif depuis le 14 janvier", with two buttons:
   - **Mettre en pause:** Lina can still sign in, but sees only "Ton accès est en pause". Nothing is deleted.
   - **Retirer l'accès:** her account loses access to the academy; reactivating it needs a new invitation.
4. **Any guardian can stop access**, even if another guardian granted it. Starting access needs only one verified guardian (decision 2).
5. **Automatic stops.** Access stops on its own if:
   - the guardian who granted it is revoked and no other verified guardian confirms;
   - the swimmer is archived;
   - the academy is archived.
6. **Admin** sees which swimmers have an account and can remove access, but **cannot grant access to a minor without a guardian**.
7. **History.** Each grant, pause, resume and removal is recorded with who did it and when. The parent sees the last 5 events.

## 3. Screens (4, plus an optional fifth)

Navigation: a bottom bar on the phone, a sidebar from 900 px, like the Coach workspace. Big type, short sentences, "tu" (informal French for a young swimmer). No numbers without words.

### 3.1 Ma semaine (home)
**Main action:** see the next session.

```
┌──────────────────────────────┐
│ Salut Lina 👋                │
│ ┌──────────────────────────┐ │
│ │ Prochaine séance          │ │
│ │ Mardi 15 déc · 18h00      │ │
│ │ Groupe Benjamins A        │ │
│ │ Coach : Sami              │ │
│ └──────────────────────────┘ │
│ Cette semaine : 2 séances    │
│ Ce mois : 5 présences sur 6  │
│ ┌──────────────────────────┐ │
│ │ ⭐ Nouveau : −0,45 s au   │ │
│ │ 50 m nage libre          │ │
│ └──────────────────────────┘ │
│ [Semaine][Temps][Badges][Coach]│
└──────────────────────────────┘
```

Shows: the next 3 dated sessions (group, time, coach), this month's attendance in words, and the latest good news, which can be a new best time or a new badge. A cancelled session shows "Annulée". It never shows other swimmers' names or the group roster.

### 3.2 Mes temps
**Main action:** open one event to see its progress.

```
┌──────────────────────────────┐
│ Mes meilleurs temps          │
│ 50 m nage libre · 25 m       │
│   36,10 s   −0,45 s depuis déc.│
│ 50 m dos · 25 m              │
│   44,20 s   premier temps    │
│ 50 m brasse · 25 m           │
│   52,40 s                    │
│ ──────────────────────────── │
│ [ 50 m nage libre ▾ ]        │
│  ●──●──●──◉   (courbe)       │
│ Ton record : 36,10 s, 10 déc.│
└──────────────────────────────┘
```

- Shows the best time per event and pool, the improvement sentence from Phase 10 and a small progress chart, the same one coaches see.
- **World Aquatics points are not shown** to swimmers under 13; this view uses times only (decision 6).
- Only times the coach published are counted, like for parents (decision 4).
- No ranking and no comparison with other swimmers.

### 3.3 Mes badges
**Main action:** see the next skill to work on.

```
┌──────────────────────────────┐
│ Niveau Débutant · 3 / 6      │
│ ✅ Flottaison ventrale        │
│ ✅ Flottaison dorsale         │
│ ✅ Battements de jambes       │
│ ▶ Prochain : Respiration      │
│   latérale                   │
│ ○ Coulée profilée            │
│ ○ Entrée dans l’eau           │
└──────────────────────────────┘
```

- Achieved skills appear as badges with their date.
- **"Prochain"** is the first skill of the level that isn't achieved. If the coach marked a skill "en cours", that one is shown first, as a goal, without the internal status label.
- Skills from other levels are hidden until the coach moves the swimmer up.

### 3.4 Mon coach
**Main action:** read the latest message from the coach.

```
┌──────────────────────────────┐
│ Messages de ton coach        │
│ 14 déc · Sami                │
│ « Super coulée aujourd’hui ! │
│   Garde la tête basse. »     │
│ 7 déc · Sami                 │
│ « … »                        │
└──────────────────────────────┘
```

- Shows only notes the coach explicitly shared **with the swimmer**. That's a separate choice from sharing with parents (decision 3).
- **Internal notes are never shown**, nor notes shared only with parents.
- Read-only: no replies in this phase.

### 3.5 Mes objectifs (optional, decision 5)
**Main action:** see how close I am to my target.

```
┌──────────────────────────────┐
│ Objectif fixé avec Sami      │
│ 50 m nage libre · 25 m       │
│ Objectif : 35,50 s           │
│ Ton record : 36,10 s         │
│ ▓▓▓▓▓▓▓▓░░  encore 0,60 s    │
│ D’ici le 31 mars             │
└──────────────────────────────┘
```

The coach sets each goal; the swimmer only reads it. This is the only screen that needs a new table.

## 4. What a swimmer can and cannot see

| Data | Swimmer (13+) | Under-13 view inside the parent account |
|---|---|---|
| Own dated sessions, group name, coach name | ✅ | ✅ |
| Own attendance (present / absent / excused) | ✅ | ✅ |
| Own times and best times | ✅ published only | ✅ published only |
| World Aquatics points | ✅ | ❌ (times only) |
| Own achieved skills and the "next" skill | ✅ | ✅ |
| Notes shared with the swimmer | ✅ | ✅ |
| **Internal coach notes** | ❌ never | ❌ never |
| Notes shared only with parents | ❌ | ❌ (parents see them in their own tabs) |
| Other swimmers (names, rosters, times, rankings) | ❌ | ❌ |
| Subscriptions, payments, documents | ❌ | ❌ (parent tabs) |
| Birth date, competition sex, season category, guardian contacts | ❌ | ❌ |
| Attendance alerts and follow-ups | ❌ | ❌ (parent feed only) |

## 5. Database and access-rule changes (for the build phase)

All of these go in one new additive migration with row security and pgTAP tests. Nothing existing is renamed or removed.

1. **Role.** Add `swimmer` to the allowed `academy_memberships.role` and `academy_invitations.invited_role` values. This replaces two check constraints with wider ones; existing rows are unaffected.
2. **`swimmer_accounts`.** Links a swimmer membership to one swimmer:
   - academy, swimmer, membership;
   - status: active, paused, removed;
   - `granted_by_guardian_id`, `granted_at`, `paused_at`, `removed_at`;
   - row version.

   It allows at most one active or paused account per swimmer, and one swimmer per membership.
3. **`swimmer_account_events`.** Append-only history of grant, accept, pause, resume and remove, with the actor and their role. It's protected by the same kind of trigger as the radar and performance histories.
4. **Invitations.** Add a nullable `swimmer_account_id` on invitations for the swimmer role only.
   - `academy_parent_grant_swimmer_access(academy, swimmer, email)`: verified guardian, age 13+ from the private birth date, no active account. Returns the token once.
   - `academy_accept_swimmer_invitation(token)`: swimmer-only twin of the Parent and Coach accept functions.
5. **Control functions:**
   - `academy_parent_pause_swimmer_access` and `academy_parent_resume_swimmer_access`: any verified guardian of that swimmer;
   - `academy_parent_remove_swimmer_access`: any verified guardian;
   - `academy_admin_remove_swimmer_access`: Admin.
6. **Notes audience.** Add `visible_to_swimmer` and `shared_with_swimmer_at` to `swimmer_notes`.
   - `academy_coach_share_note_with_swimmer`: the authoring coach, as for parent publication.
   - The `guard_note` trigger is extended so that editing a note's text clears **both** audiences.
7. **Goals (only if decision 5 = now).** `swimmer_goals`:
   - swimmer, event, pool, target time, due date, status, set by coach;
   - history kept on change;
   - coach and Admin write; swimmer and parents read.
8. **New helper `private.own_swimmer(academy, swimmer)`.** True only for the signed-in swimmer whose account is **active** (not paused or removed), in an active academy, linked to that swimmer.
9. **Row security, extended with `own_swimmer`:**
   - `swimmers` (own row: name and level only, through a view);
   - `sessions`, `session_coaches` (own sessions);
   - `session_roster` and `attendance` (own rows only, never other swimmers on the roster);
   - `swim_results` (published, own);
   - `academy_best_times` (works through the same rules);
   - `swimmer_skills` (own: achieved, plus the "next" one);
   - `skill_catalogue` (already readable);
   - `swimmer_notes` (`visible_to_swimmer` only);
   - `swimmer_goals`.

   The swimmer gets no access to `group_swimmers`, `guardian_*`, private details, subscriptions, documents, radar tables or invitations.
10. **Under-13 view.** No new access rule. The parent's existing reads already cover their verified child. The only new read is the notes flag `visible_to_swimmer`, which a parent can also see.
11. **pgTAP to prove:**
    - a swimmer sees only their own data;
    - pause and removal stop access at once;
    - a non-guardian, a revoked guardian and a coach cannot grant access;
    - an under-13 swimmer cannot be granted access;
    - internal notes and parent-only notes never reach a swimmer;
    - tokens can't be used across roles;
    - cross-academy access is refused;
    - existing Admin, Coach and Parent assertions still pass.

**App, for the build phase:** `/nageur` with its own cookie and local switch, like `/coach`. A "Vue de <enfant>" entry in the Parent workspace. A "Partager avec le nageur" button next to "Publier aux parents" on coach notes. The grant, pause and remove controls on the Parent child page.

## 6. Risks and how this plan handles them

- **Over-sharing with a child.** The swimmer sees a smaller set than the parent, never a larger one, apart from notes the coach chose to share with them.
- **Pressure and comparison.** No rankings, no other swimmers' times, and points hidden for under-13s. Progress is always "since your first time".
- **Shared devices.** The swimmer has a separate cookie and path, and signing out is one tap. Pausing takes effect on the next request.
- **Account recovery.** Password reset by e-mail is the swimmer's own. A parent can't read the swimmer's password, but can always remove access.

## Out of scope for the build phase

Messaging between the swimmer and the coach, uploads, competition entries, rankings, push or e-mail notifications to swimmers, swimmers editing anything, and changing what parents see.

## Decisions (owner, 12 December 2026)

1. **Minimum age for an own login.** A (recommended): 13+. B: 15+. C: no own login yet, only the parent-account view for everyone.
2. **Who grants access to a minor.** A (recommended): any one verified guardian grants; any guardian can pause or remove. B: every verified guardian must agree before access starts.
3. **Notes for the swimmer.** A (recommended): a separate "Partager avec le nageur" choice by the coach. B: every note published to parents also shows to the swimmer.
4. **Which times the swimmer sees.** A (recommended): the same published times as parents. B: all of their own times, including internal ones.
5. **Goals screen.** A (recommended): later, after the first four screens are in use. B: in the same build phase.
6. **Points for under-13s.** A (recommended): times only, no World Aquatics points. B: show points to every age.
