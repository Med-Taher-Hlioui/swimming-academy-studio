# Phase 12 — Launch checklist (ready for sign-off)

Prepared 12 December 2026. Status: **ready for owner review. Nothing in this checklist has been done on any remote system.** No deployment, real-data import, remote migration, Vercel Preview change or production change was made in Phase 12, and none may be made without the owner's explicit, written approval for that specific step.

Each step has a box, who does it, and what proves it's done. A step is ticked only with its proof attached in the launch notes (`.local-dev/launch/`, git-ignored, never containing personal data).

## 0. Who signs off

| Role | Person | Signs |
|---|---|---|
| Owner and product decision-maker | Mohamed (Shark Academy) | Every gate marked **Owner** |
| Academy representative | Shark Aquatics director (to be named) | Real-data decisions (§3), go-live date (§7) |
| Technical operator | Whoever runs the commands (Mohamed, or the coding agent under supervision) | Executes; cannot approve their own remote step |

A remote step (schema push, import, deployment) needs two names: the operator who runs it and the Owner who approved it in writing beforehand.

## 1. Environments

| Environment | What it is | Data | Used for | Status today |
|---|---|---|---|---|
| **Local** | Supabase CLI 3.1.0 in Docker on Mohamed's PC (`127.0.0.1:54321/54322`) and `next dev` on port 3196 | Synthetic only (`p673-*`, `@example.test`) | Building and every check up to now | ✅ All 15 local migrations applied; 483 pgTAP checks pass |
| **Development / Preview** | Supabase development project already designated in `SUPABASE_DEVELOPMENT_SETUP.md`, behind the protected Vercel Preview branch `preview/academy-dev` | Synthetic only | Owner and academy walkthrough on real phones before launch | ⛔ Not updated since Phase 5. Migrations 6.8 → 10 are **local only**. The Coach workspace is local-only by design (no Preview wiring yet) |
| **Production** | A separate Supabase project and Vercel production deployment | Real academy data | Daily use after go-live | ⛔ Not created. Decision needed (§2.1) |

Rule: real personal data only ever goes to **Production**. Preview never receives real data. Local never receives real data, except the private, git-ignored review package already used in Phase 5 for the owner's decisions.

## 2. Before anything is pushed

### 2.1 Decisions (Owner)
- [ ] **Production project.** Create a new Supabase project for production (recommended), or promote the development project. Recommended: new project, EU region, separate keys, separate owner account with two-factor authentication.
- [ ] **Hosting.** Vercel production for the existing app (recommended, already used for Preview), with the custom domain to be chosen.
- [ ] **Coach and Parent sign-in on Preview and Production.** Today both run on the local switch (`SHARK_LOCAL_*`). The Parent workspace already has Preview wiring; the Coach workspace needs the same small change before it can run anywhere but local. This is a short build task, to be approved separately.
- [ ] **E-mail sender** for Supabase Auth (password reset, confirmation). Default Supabase e-mails are rate-limited; a custom SMTP is recommended before real families sign up.
- [ ] **Swimmer interface.** Launch without it (recommended: it's only designed, Phase 11), or wait for its build.

### 2.2 Code freeze and review (Operator → Owner)
- [ ] All uncommitted work reviewed and committed on a branch by the Owner. The coding agent does not commit.
- [ ] `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` pass on that commit, with the output attached.
- [ ] `npx supabase test db` passes on a **fresh** local stack. That means `npx supabase db reset` on a disposable local stack only, never on a remote. Proves all 15 migrations replay from zero.
- [ ] `npm audit` shows no high or critical issues.
- [ ] Migration inventory: list of the 15 files with SHA-256 checksums, stored in the launch notes. The exact same files must be the ones pushed later.

## 3. Real-data import (Phase 5 runbook)

The importer and its review workflow are done and tested (`docs/PHASE-5.3-IMPORTER.md`, `docs/PHASE-5.4-READINESS.md`). What remains is decisions and approvals.

- [ ] **Owner decisions in the private review package.** Phase 5.4 left 31 rows blocked: every swimmer's level and enrollment status still needs a decision, plus the identity, duplicate, date and contact questions listed privately by Excel row. Done when readiness shows "31 ready, 0 blocked", or each remaining row is consciously held back.
- [ ] **Payment policy re-confirmed:** 12 pre-start dashes excluded, 186 original markers preserved (approved in Phase 5.3). Unchanged unless the Owner says otherwise.
- [ ] **Dry run on a disposable local stack** with the final decisions. Attach the redacted summary (counts only), which can be pasted into Admin → Suivi des imports → Aperçu.
- [ ] **Owner approves the batch** using the review/approval digests (existing RPCs). Partial batches are allowed; held rows stay out.
- [ ] **Import into Production only** (§5), after backups (§4), in one transaction per batch, as the runbook describes. The receipt is kept.
- [ ] **Post-import check:** counts match the dry run, plus three swimmers chosen at random and checked by hand against the workbook by the academy representative.
- [ ] **Rollback rule understood:** a batch can be compensated only if nothing was edited after it (Phase 5.4 "Cross-batch rollback"). After the first real edits, corrections are made by hand in Admin, not by rollback.

Not imported, and entered by hand after launch: guardian links (each parent invitation is verified individually), coach accounts (invited from each coach card), times, skills and notes.

## 4. Backups and recovery

- [ ] **Plan:** Supabase daily backups enabled on the production plan (Pro or above), retention noted. Point-in-time recovery recommended once real families are active.
- [ ] **Before each remote schema push and each import:** a manual backup or snapshot, with its id written in the launch notes.
- [ ] **Restore test:** restore the latest Production backup into a **separate** disposable project once before go-live, and run the read-only checks (§6) on it. A backup that has never been restored counts as untested.
- [ ] **Export:** a monthly `pg_dump` of Production, encrypted, kept by the Owner outside Supabase. Not on a shared drive, not in git.
- [ ] **Keys:** service-role and secret keys only in Vercel and Supabase settings, never in the repo, `.env.local` never committed. The publishable key is the only key in the browser (already enforced).
- [ ] **Who can restore:** the Owner, with the procedure written in the launch notes (project → Backups → Restore, then re-run §6).

## 5. Pushing to Production (each line needs its own written Owner approval)

1. [ ] Create or verify the production project: its identity, region and an empty migration history. Attach a screenshot.
2. [ ] Push the schema: the 15 migrations, checksums matching §2.2. Approved by the Owner. Run by the Operator.
3. [ ] Run `supabase test db` against Production? **No**: pgTAP writes synthetic rows. Instead run the read-only checks in §6.
4. [ ] Bootstrap the academy and its first Admin account: one academy, one Admin, using the existing bootstrap function, run by the Owner.
5. [ ] Import (§3).
6. [ ] Deploy the app to Vercel production with the production environment variables (names only in the launch notes).
7. [ ] Invite the first coaches (from their coach cards) and the first verified parents (Admin → Invitations).

## 6. Read-only checks after each remote step

- [ ] Admin signs in; Vue d'ensemble shows the expected swimmer and group counts.
- [ ] A test parent account (a staff member's own child, with consent, or a dedicated test child record) sees only that child.
- [ ] A coach sees only their groups' swimmers.
- [ ] An anonymous visitor gets the sign-in page on `/admin`, `/coach` and `/parent`, and no data.
- [ ] Database advisor (Supabase → Advisors) shows no security warnings for row security or exposed functions.
- [ ] Phone check at 375 px of each role's main task (the same list as the Phase 12 audit).

## 7. Go-live

- [ ] Academy representative confirms the date and who answers families' questions in the first week.
- [ ] A short French guide for parents (how to sign in, accept the invitation, what they'll see) and for coaches (attendance in two taps, times, notes).
- [ ] Owner signs: "Go-live approved on … by …".
- [ ] First-week watch: daily look at Supabase logs and the Admin radar; any data correction is logged.

## Known limits at launch (accepted unless the Owner says otherwise)

- The demo workspace (`/dashboard` and the pages around it) is an English owner demonstration with in-memory data. Its new "Quatre espaces" page is French. It is not part of the real product and should not be linked from the production site.
- The Swimmer interface is designed (Phase 11), not built.
- No e-mail or WhatsApp sending; all notifications are in-app (Phase 10).
- The accessibility check used an in-page script (labels, names, contrast, headings, language, focusable elements). It is not a certified audit.

## Sign-off

| Gate | Approved by | Date |
|---|---|---|
| §2.1 Decisions | | |
| §2.2 Code freeze | | |
| §3 Owner decisions on the 31 rows | | |
| §4 Backup and restore test | | |
| §5.2 Schema push | | |
| §5.5 Import | | |
| §5.6 Production deployment | | |
| §7 Go-live | | |
