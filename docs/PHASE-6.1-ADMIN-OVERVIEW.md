# Phase 6.1 Admin Overview

Implemented locally on 14 November 2026 using synthetic localhost data. The approved first redesign slice covers Overview and the shared Admin shell.

## Delivered interface

- French Overview and shell labels, Geist typography, scoped navy/aqua styling and configurable Shark Aquatics brand name.
- Desktop sidebar with all existing destinations and a native modal mobile menu with Escape dismissal, focus containment/restoration and scroll locking.
- Current non-archived swimmer/group counts, current confirmed subscription-record count and selected-month session count. Current subscription reads preserve existing date semantics, including subscriptions with an unknown start date.
- Current reporting month/year calculated in Africa/Tunis, with explicit historical selection and query-string navigation. This default applies to Overview. Other management sections retain their existing filter behavior.
- Paid, pending, unpaid, unknown and recorded blank monthly observations displayed separately with text and distinct semantic colors. Missing observations are explicitly distinguished. Counts represent recorded observations, without inferred collections or balances.
- Selected-month attendance counts for present, absent, excused and unmarked roster entries. Cancelled sessions and withdrawn roster entries are excluded. A swimmer attending several sessions contributes several roster entries.
- Current subscription-plan preview, document receipt counts, group links, management shortcuts and a separate conditional Admin import alert sourced from authorized application records.
- Five-item alphabetical plan/group previews labelled as previews, with links to complete management pages.
- Skeleton loading, localized retryable error boundary and contextual empty messages. Failed counts raise an error instead of producing a fabricated zero.

Existing Server Actions, optimistic versions, role checks, publication rules and academy-scoped repositories remain the entry points for management. The new attendance reads use the caller's authenticated client, explicit academy filters and existing RLS. No privileged browser credential is introduced.

The scoped primary-color variable also supplies the existing Admin save buttons, whose global button style expects that variable. Other management page content retains its existing layout and language for later section-by-section work.

## Changed application files

| File | Change |
| --- | --- |
| `src/app/admin/layout.tsx` | French Admin scope, Geist and scoped styles |
| `src/app/admin/[[...section]]/page.tsx` | Reusable loading fallback |
| `src/app/admin/error.tsx` | French failure/retry presentation |
| `src/features/academy/admin/ui.tsx` | Responsive shared shell and configured brand |
| `src/features/academy/admin/navigation.tsx` | Desktop links and native modal mobile navigation |
| `src/features/academy/admin/admin.css` | Scoped design system and responsive Overview styles |
| `src/features/academy/admin/views.tsx` | Delegate Overview to its feature component |
| `src/features/academy/admin/reads.ts` | Bounded labelled previews and authorized activity read |
| `src/features/academy/admin/overview/overview.tsx` | Redesigned server-rendered Overview |
| `src/features/academy/admin/overview/model.ts` | French labels and validated academy-local period |
| `src/features/academy/admin/overview/activity.ts` | Exact-count attendance/session queries and failure propagation |
| `src/features/academy/admin/overview/loading.tsx` | Layout-matched accessible loading state |
| `tests/admin-overview.test.ts` | Period boundaries, status semantics, query scoping and failure handling |
| `scripts/admin-overview-smoke.mjs` | Local synthetic browser checks and screenshot capture |

This document records the implementation and verification. Pre-existing uncommitted files belong to earlier work.

## Validation

- Application suite passes with 79 tests, including five Overview tests.
- TypeScript and ESLint pass with zero reported errors or warnings.
- Default `npm run build` passes with Turbopack using normal Windows process access. A sandboxed attempt failed while starting the PostCSS worker. A clean normal-access build resolved that process failure.
- Existing Admin management smoke workflows pass with two local harness label adaptations for the new Overview heading and shared sign-out label. The workflows exercise swimmer create/edit, notes/documents publication, coach create/edit, dated assignments and ending, rosters, session creation, all attendance statuses/corrections, subscription status/term editing and logout.
- Overview browser checks pass for current-month defaults, historical selection, reload persistence, explicit status labels, all existing Admin destinations and 320, 390, 768, 1024 and 1440px layouts. Native menu Escape and focus restoration pass.
- Parent credentials are denied Admin access. An Admin without a Parent membership is denied the Parent workspace. The verified synthetic Parent dashboard remains available. Admin logout and anonymous denial pass.
- Read-only integration checks compare the actual activity helper against independent authenticated RLS SQL. June 2026 returns an empty activity period. November 2026 returns 13 non-cancelled sessions, 28 roster entries, 6 present, 5 absent, 8 excused and 9 unmarked in the existing synthetic fixture at verification time. These counts may change when the management smoke workflow creates further synthetic records.
- The ninth security migration retains SHA-256 `0d19e8034a5ebde40a909f0eb18d5dff094a955b034da5f8280068bdf6e916dd`.

A browser run attempted during a rebuild encountered a stale client manifest. Repeating it against the completed build with a fresh server passed. Build and browser runs must use stable build output.

## Local review

The private local server runner `.local-dev/phase61-server.mjs` loads the existing synthetic localhost configuration and serves the production build at `http://127.0.0.1:3196/admin/dashboard`. It uses existing local test identities. Credentials remain in the private local fixture files.

The browser smoke runner accepts `SHARK_SMOKE_ORIGIN` on loopback and `SHARK_MANAGEMENT_FIXTURES` containing synthetic Admin/Parent email-password objects through the process environment. Its existing private wrapper is `.local-dev/phase61-browser-runner.mjs`. Run it with `scripts/admin-overview-smoke.mjs` after starting the local server. The script emits screenshots beneath ignored `.local-dev/phase61/`.

Review images include `overview-desktop-full.png`, `overview-1440.png` and `overview-390.png`. They contain synthetic development records.

## Remaining boundaries

- Later management sections retain their existing content. Parents, Documents and Reports have no new pages in this slice.
- Geist is self-hosted at build time from the pinned Next.js package's bundled Latin font through `next/font/local`. Its internal asset path must be checked when upgrading Next.js. No font network request is needed.
- The summary uses parallel authorized reads rather than one transactional reporting snapshot. A concurrent edit can affect adjacent counts. Inconsistent negative unmarked totals fail visibly and can be retried.
- The UI displays receipt statuses for documents. File uploads and notification delivery remain future work.
- A dedicated missing-observation count still needs an approved eligibility definition. Overview preserves that distinction in its wording.
- Browser checks cover empty reporting periods and normal populated data. Full empty-academy and forced runtime-outage browser scenarios remain additional test coverage. Failure propagation is covered by automated tests.
- The assigned-swimmer archive issue documented earlier remains a later management fix.

The next section is Swimmers after owner review of this slice.
