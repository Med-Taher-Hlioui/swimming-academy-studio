# V0 technical audit

Audit date: 2026-10-29. Baseline: `187ef5b5386bb4cc1674dace6506a835bd5d4c6e`. This document records the inspected V0 and distinguishes the subsequent public/workspace separation on `codex/public-workspace-separation`. No deployment was performed.

## Routes and capabilities

| Current route | Baseline route | Implemented behavior |
| --- | --- | --- |
| `/` | Not present as public website | New public preview: responsive header, hero, program previews, coach empty state, contact placeholders |
| `/dashboard` | `/` | Six derived statistics, occupancy, workspace links; activity log deliberately empty |
| `/swimmers` | Same | Six fictional aliases, search and level filter, current group assignments |
| `/groups` | Same | Create/edit, seeded coach assignment, capacity validation, roster allocation and transfers |
| `/attendance` | Same | Create/select group sessions, immutable historical roster, Present/Absent/Unmarked updates |
| `/registrations` | Same | Validated fictional applicant-number enquiry, duplicate rejection and review status |
| `/shark-ai` | Same | Template generation, draft editing, approval, copying, weekly planning |
| `/settings` | Same | Temporary name/color preview; not a persistent settings editor |

All workspace pages retain Demo Mode, reset confirmation and the six-step guided tour. Unknown routes provide a recovery page. Loading and error boundaries exist; actual unexpected exceptions were not deliberately injected during browser verification.

## Architecture and data flow

Next.js 16.4.2 App Router, React 19.3.0, strict TypeScript and Tailwind 4.3.3. Feature folders contain UI, typed services, rules and repositories. Server page wrappers compose client features. The baseline root layout mounted all three providers and AppShell everywhere; the separation moves them into `(workspace)` and gives `(public)` a server-rendered layout. One shared HTML root remains.

Academy UI calls a context-managed service; queued mutations validate a cloned snapshot, write the memory repository and derive dashboard values. Content Studio has a separate repository/service and injectable `ContentGenerationProvider`. No API routes, server actions, database, authentication, payment or external AI calls are implemented.

Memory survives workspace client navigation, but reload/new tab resets it. Reset remounts content and tour state together. Nothing is stored in localStorage or a backend. Cache Components can retain hidden routes, so leaving the workspace is not guaranteed to erase data. This is not secure storage or an access boundary.

## Academy OS assessment

The management features collectively form Academy OS; there is no separate `/academy-os` route. Capacity is validated against the selected roster, with level/coach/ID checks. Transfers update allocations while historical session membership stays stable. Attendance is unique per session/swimmer; unmarked records are excluded from the percentage. Enquiries do not enroll anyone or reserve a place.

Initial derived values: six swimmers, three groups, 75% attendance across four marks, one pending enquiry, 20 available places and three sessions. These are seeded fictional records, not business performance claims.

Not implemented: full swimmer or coach CRUD, group deletion, structured recurring schedules, coach conflict detection, real intake, parent profiles, billing, audit history, multi-user permissions or durable storage. Settings is explicitly a preview. These are intentional V0 limitations, not working production operations.

## SHARK AI assessment

The Demo Generator deterministically returns three hooks/captions/CTAs for 36 platform/objective/language combinations: Instagram/Facebook/TikTok, four objectives, French/Tunisian Arabic/English. Descriptions are inserted verbatim; this is not translation, factual review or real AI.

Draft copy is editable and validated. Approval is explicit; changed saved copy revokes approval and removes scheduling. Only approved drafts enter the weekly calendar. Moving dates does not duplicate drafts. Copy uses the browser clipboard with a manual fallback. No media, publishing, queue, social connection, chatbot or cloud model exists. No real child photographs are used.

The provider interface is reusable, but a real cloud adapter still needs a server boundary, authentication, input/output validation, rate limits, cost controls and failure handling. Never put model credentials in the client provider.

## Responsiveness, accessibility and dependencies

Responsive grids, mobile navigation with Escape handling, focus styles, skip links, form labels, live feedback, reduced motion and scrollable tables are present. Production browser checks covered desktop and 390px/320px widths with no page overflow. This is not a complete WCAG, Safari, real-device or OS clipboard audit.

Three runtime dependencies and eight development dependencies are declared. Lockfile is tracked. No database/AI SDKs exist. `npm audit` on the baseline reported zero known vulnerabilities; this is not a security certification. Node 24 was used locally while Node typings target 20; no engine pin or CI workflow is committed. Custom Tailwind Turbopack integration is version-specific. Global CSS has some duplicate overrides and fixed palette values.

## Verification and findings

| Check | Baseline audit | Separation milestone |
| --- | --- | --- |
| Unit tests | 33 passed | 34 passed, including new dashboard-route gating |
| Lint | One warning in ignored scratch browser artifact; tracked-source lint clean | Clean after excluding generated browser artifacts |
| TypeScript | Passed | Passed after fresh route type generation |
| Production build | CSS worker failed inside and outside sandbox | Passed after preserving old `.next` under ignored artifacts and rebuilding |
| Browser smoke | Existing hosted six-step demo passed | Local production public entry, metadata, tour, mobile routes and reset passed |

The build-cache refresh resolves the reproduced build failure on this machine without a dependency or compiler configuration change. Exact underlying cache corruption cause remains unproven. A warning about a lockfile outside this Git repository remains; that unrelated parent file was not modified.

Other findings retained for later scoped work:

- Before real operations: absence of authentication, authorization and durable storage is a hard boundary. Keep fictional records only.
- Before public launch: placeholders need verified content, contact details, brand assets and approved indexing. Workspace noindex must remain independent. Noindex does not provide privacy.
- Calendar extreme-year defect: `weekDates('9999-12-31')` creates malformed extended-year strings after year 9999; normal demo dates work. Add supported date bounds and handled validation before broad use.
- Service hardening: `saveGroup(..., '')` accepts an empty ID because truthiness checks and nullish fallback differ. The current UI never supplies an empty ID, but a future adapter must reject it.
- No automated cross-browser accessibility testing or coverage measurement. Root-layout errors are not covered by the nested workspace error boundary.

## Reuse for Shark Aquatics

Reuse the TypeScript/Tailwind stack, feature boundaries, basic cards/headings/focus patterns and aquatic palette after brand approval. Keep Academy OS and Content Studio as internal demonstration tools. Do not reuse fictional counts, coach aliases or demo enquiries as public business facts. There are no verified public program, location, pricing, testimonial or coach assets in the baseline.

The new typed public configuration now holds editorial placeholders separately from demo records. See [SHARK_ROADMAP.md](SHARK_ROADMAP.md) for the minimal next stages and [ARCHITECTURE.md](ARCHITECTURE.md) for the implemented route separation.
