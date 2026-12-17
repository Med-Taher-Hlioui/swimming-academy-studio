# Phase 12 — Simplicity and accessibility audit

12 December 2026. Local stack only, synthetic data (`p673-*` academy). Phone viewport 375 × 812 in the built-in browser.

## 1. Main tasks: taps on a phone

Counted from the screen a signed-in user lands on.

| Role | Main task | Taps | Result |
|---|---|---|---|
| Admin | See who needs attention (radar, documents, payments) | 0. Overview cards: "Familles à contacter 2", "À régulariser 12"… | ✅ |
| Admin | Open the attendance radar / documents to fix | 1 ("Ouvrir le radar de présence", "Voir les documents à régulariser") | ✅ |
| Admin | Mark a session's attendance | 2 ("Saisir les présences" → session) | ✅ |
| Admin | Invite a coach | 2 (Entraîneurs → coach card; the form is on the card) | ✅ |
| Coach | Take today's attendance | 1 ("Faire l'appel" opens and shows the roster); "Tous présents" = 1 more for the usual case | ✅ |
| Coach | Record a time | 1 (Chronos tab), then the form | ✅ |
| Coach | Write and publish a note | 1 (Notes tab), then 2 buttons + confirmation | ✅ |
| Parent | See attendance, latest coach note, progress | 0 (first cards on Accueil) | ✅ |
| Parent | Read all notifications | 1 (link on the note card or the Notifications tab) | ✅ |
| Parent | Progress details | 1 (Progrès tab) | ✅ |
| Swimmer | not built (Phase 11 design only) | — | — |

No main task needs more than two taps.

## 2. English text found and fixed

| Where | Before | After |
|---|---|---|
| Admin sign-in | "Admin sign-in", "Your account", "Email", "Password", "Sign in", "Open the fictional demo", "Loading sign-in…" | French throughout |
| Admin → Invitations | Title, description, panels, raw `parent · pending`, raw timestamp, "Revoke invitation", "No invitations issued" | French; role and status in words; date formatted in French |
| Parent invitation form + its errors | "Swimmer", "Choose swimmer", "Verified account email", "Relationship", "Legal guardian", "History visible from", consent sentence, "Issue Parent invitation", token message, 4 error messages | French |
| Admin → Suivi des imports | Title, panels, "Review batch 1", raw `review`, "Year unspecified", "Exclude row", "Save review decision", preview panel and its 2 errors | French; batch state and resolution in words |
| Page heading eyebrow (every Admin page) | "ACADEMY WORKSPACE" | "ESPACE ACADÉMIE" |
| 404 page | "Page not found", "Public homepage", "Workspace demo" | "Page introuvable", links to the public site and to the parent and coach workspaces |
| Parent → Présences | "Séances au roster" | "Séances prévues" |

A text scan of every Admin section at 375 px afterwards found no English UI text (only fictional names such as "Coach Sami").

**Not translated (logged):** the owner demo workspace (`/dashboard`, `/swimmers`, `/groups`, `/attendance`, `/registrations`, `/shark-ai`, `/settings`) is an English, in-memory demonstration with its own tests, and is not one of the four role workspaces. Its new **"Quatre espaces"** page (`/roles`) is in French.

## 3. Numbers without words

None found in the role workspaces. Every metric already carries a sentence, for example:
- "36 inscriptions aux séances · hors retraits";
- "Taux = présents ÷ présences renseignées";
- "1 présent sur 2 séances renseignées";
- "3 / 3 renseignés".

## 4. Accessibility check

**Method.** I couldn't load the axe-core checker into the page from a CDN (the browser blocked it). Instead, an in-page script checked each route for:
- form fields without a label;
- buttons and links without an accessible name;
- images without alt text;
- duplicate ids;
- the page language and the presence of an `h1`;
- positive tabindex;
- a skip link;
- text contrast against WCAG AA (4.5:1, or 3:1 for large text), with every colour converted (Tailwind v4 uses `oklch()`).

**Routes checked and results:**

| Area | Routes | Result |
|---|---|---|
| Admin | Sign-in, Vue d'ensemble, Nageurs (list and a profile), Abonnements, Entraîneurs, Groupes, Présences, Radar, Documents, Suivi des imports, Invitations | ✅ no issue (one "button without a name" on Abonnements is a false positive: "Créer la formule" inside a closed panel) |
| Parent | Accueil, Mes enfants, Planning, Présences, Progrès, Notifications | ❌ → ✅ small grey text below 4.5:1 (list details 3.9:1 at 9.6 px, note dates 3.9:1 at 10 px, footnotes 4.25:1 at 11 px, monthly summary labels 4.45:1 at 10 px) |
| Coach | Aujourd'hui, Appel | ✅ no issue |
| 404 | `/page-qui-nexiste-pas` | ❌ → ✅ no `h1` |

**Fixes:**
- Parent secondary text is now `#4f6275` at 12 px minimum (about 6:1 on white).
- The 404 page has a screen-reader `h1`.
- The read-only-field warnings in the console came from Admin filters using `value` without `onChange`. They now use `defaultValue`: Entraîneurs search and filters, and the Présences day.

**Keyboard:** every role workspace has a skip link to the main content, there's no positive tabindex, and every control is a native button, link or field. The coach marks are buttons with `aria-pressed`. Focus outlines are visible in the Coach workspace (amber); Admin and Parent use the browser default.

**Not checked:**
- the Coach pages Mes nageurs, Fiche nageur, Chronos and Notes, plus the Parent and Coach sign-in pages (the browser pane was hidden, so those pages didn't render). To rerun when the pane is visible;
- screen-reader reading order;
- zoom to 200 %;
- desktop layouts;
- the public site and the demo workspace.

## 5. Demo workspace switched off for owner testing (17 December 2026)

At the owner's request, so the academy owner (Mehdi) only sees the real product:
- The demo workspace (`/dashboard`, `/swimmers`, `/groups`, `/attendance`, `/registrations`, `/shark-ai`, `/settings`, `/roles`) now returns "Page introuvable" unless the server is started with `SHARK_DEMO_WORKSPACE=1` (`src/config/demo.ts`). No file was deleted.
- Removed every link to it: Admin sign-in page, Admin sidebar footer, Admin mobile menu.
- The public site's header link now goes to `/parent/login` and reads "Espace famille" instead of "Espace démo".
- Local test accounts for the owner's review are created by `scripts/phase12-test-accounts.mjs` (Admin, Parent, Coach on the synthetic academy). Passwords are random, printed in the terminal and saved only in the git-ignored `.local-dev/test-accounts.md`.
