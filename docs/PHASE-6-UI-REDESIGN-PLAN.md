# Phase 6 dashboard redesign preparation

Prepared 14 November 2026. Status is proposed and awaiting owner approval before implementation.

## Audit scope and evidence

This is a local source review of routes, shells, views, repository reads, shared styles and existing test entry points. Visual browser inspection, fresh runtime verification and new test execution are pending implementation approval. Prior Phase 4.5 verification is historical evidence. UI observations below describe the current source and need viewport confirmation during implementation.

The reviewed entry points include `src/app/admin/[[...section]]/page.tsx`, `src/features/academy/admin/{ui,views,operations,management,reads}.tsx` or `.ts`, `src/features/academy/parent/{dashboard,ui,access}.tsx` or `.ts`, `src/components/{ui,app-shell}.tsx`, root styles and the Admin management report. The protected workspaces use authenticated repositories and Server Actions. The separate fictional workspace uses demo providers and browser-local records. Public pages have their own layout and feature components.

## Existing routes and functionality

| Surface | Routes | Current behavior to preserve |
| --- | --- | --- |
| Admin entry | `/admin`, `/admin/dashboard`, `/admin/login` | Role-gated overview, sign-in and sign-out, current academy configuration, noindex metadata |
| Swimmers | `/admin/swimmers` | Search, level/status filters, pagination, create/edit/archive, birth date, guardian contacts, documents, notes, verified relationships, dated group and attendance history |
| Coaches | `/admin/coaches` | Create/edit/archive, primary/supporting dated group assignments, assignment ending, groups and swimmers derived through group membership |
| Groups | `/admin/groups` | Create/edit, level/capacity/training label, swimmer transfer, current roster and coach assignments |
| Subscriptions | `/admin/subscriptions` | Plan catalog, price snapshots, assignment and term editing, billing year/month, distinct monthly observations and explicit Parent publication |
| Attendance | `/admin/attendance` | Dated sessions, status changes, frozen roster, attendance entry and immutable correction history |
| Import review | `/admin/registrations` | Redacted import issues and review exceptions |
| Parent controls | `/admin/invitations` | Invitation issuance/history/revocation and access to existing relationship controls through swimmer details |
| Parent entry | `/parent`, `/parent/login` | Academy selection where applicable, linked-child selection, sign-in/out |
| Child view | `/parent/children/[id]` | Group information, upcoming sessions, attendance, published subscription/monthly information, document receipt statuses and published notes |
| Invitation access | `/parent/invite`, `/parent/auth/callback` | Verified invitation acceptance and authentication callback |
| Fictional workspace | `/dashboard`, `/swimmers`, `/groups`, `/attendance`, `/registrations`, `/shark-ai`, `/settings` | Demo navigation, guided tour, reset, fictional management flows, template generation, editable drafts and content calendar |
| Public website | `/`, `/inscription` | Existing public content, trial request and registration guidance |

Admin uses an optional catch-all route with an explicit allowed-section map. Adding a navigation item alone cannot create a functional section. Parent currently uses one reusable dashboard for home and child routes. Its proposed sections require deliberate extraction and navigation work.

## UI and UX findings

| Priority | Finding | Proposed response |
| --- | --- | --- |
| High | Admin mobile navigation renders eight links plus the demo link as wrapping chips above content | Use a compact menu trigger with an accessible drawer, retain all destinations and current-page indication |
| High | Swimmer details and related forms create a long, dense page | Later introduce profile sections with consistent headings and anchors, preserving form actions, version fields and return queries |
| High | All badges share cyan styling, including materially different states | Introduce semantic text-plus-color status variants, retaining exact domain labels |
| High | Overview mixes a selected billing period with current subscription totals | Label current metrics with an Africa/Tunis as-of date and apply the period selector only to monthly observations |
| High | Overview groups and plan breakdowns stop at 50 rows | Paginate or explicitly bound previews with a complete-list link. Never represent a limited list as the whole academy |
| Medium | Default period is June 2026 in query helpers | Propose a current academy-local month/year default with explicit historical selection. Approve this behavior change before coding |
| Medium | Overview group summary shows capacity without occupancy and has no detail links | Add existing group links first. Consider occupancy later using dated assignment rules and complete reads |
| Medium | Dashboard cards have little hierarchy or operational navigation | Make the current metrics scannable and link to the working sections with accurate labels |
| Medium | Success and error notices use the same cyan visual treatment | Distinct semantic styling, persistent errors and contextual validation, preserving alert/status roles |
| Medium | Root Arial typography, generic wave mark and duplicated shell branding reduce identity consistency | Propose workspace-scoped type/tokens and one configurable brand treatment using cleared assets |
| Medium | Parent has no persistent section navigation and all child information shares one long view | Introduce a compact child-context navigation in a later Parent iteration |
| Medium | Parent loading is text-only and no dedicated Parent error boundary is present | Add consistent skeleton, empty and retry states during the Parent phase |
| Medium | Global selectors style tables, fields and buttons across surfaces | Scope future workspace styling to avoid visual effects on public and demo pages |
| Low | Several source components contain dense JSX and shared style strings | Extract only components needed by each redesign slice, retaining repository and action contracts |

Existing strengths include skip links, visible keyboard focus, form labels, 44px minimum control sizing, mobile-friendly field font sizes, responsive grids, scrollable table regions, semantic table headings, pending save buttons, retryable Admin errors and reduced-motion CSS. A drawer will additionally need Escape handling, focus trapping/restoration, scroll containment and route-change closing. Contrast, zoom and keyboard behavior require browser testing.

The assigned-swimmer archiving issue remains a known later fix. Its exact reproduction and desired transfer/end-assignment behavior should be verified with synthetic records before changing that workflow.

## Proposed design system

### Visual foundations

Use a restrained aquatic operational interface with navy navigation, white surfaces and limited aqua accents. Proposed tokens are scoped beneath a workspace root.

| Token | Value | Use |
| --- | --- | --- |
| Canvas | `#F4F7FA` | Page background |
| Surface | `#FFFFFF` | Cards, tables and forms |
| Navy | `#0B233B` | Sidebar and major headings |
| Primary | `#0E647B` | Primary actions and links with white text |
| Aqua | `#39C7D6` | Active navigation accent and decorative emphasis |
| Main text | `#122A42` | Body and values |
| Muted text | `#526579` | Supporting text |
| Border | `#D8E2EB` | Dividers and input outlines |
| Success | `#166534` on `#F0FDF4` | Successful saves and paid/present labels |
| Warning | `#92400E` on `#FFFBEB` | Pending or review labels |
| Danger | `#B91C1C` on `#FEF2F2` | Errors, unpaid/absent and destructive actions |
| Neutral | `#475569` on `#F1F5F9` | Unknown, blank, missing observation and unmarked labels |

State labels remain explicit even where colors overlap. Missing document, missing monthly observation and recorded blank retain domain-specific wording. Validate all actual text/background combinations against WCAG AA before approval of implementation.

Propose Geist for workspaces, with system sans-serif fallback. Prefer a locally bundled, appropriately licensed font. Existing Arial remains the fallback if no font asset is approved. Body 16px, metadata 12–14px, section headings 18–20px, page titles 28–32px, KPI values 30–36px with tabular numerals. Avoid uppercase paragraphs and low-contrast small labels.

Use a 4px spacing scale, 16/24/32px page gutters, 24px section gaps, 12–16px card corners and subtle borders. Reserve shadows for overlays. Use stable outline icons with visible navigation labels and decorative icons hidden from assistive technology.

### Components and interaction

| Family | Proposal |
| --- | --- |
| Shell | 256px desktop sidebar, compact top bar with academy and role, active page, sign-out, visible synthetic-development indicator for the local review |
| Navigation | Operations grouped consistently, secondary import tools retained, mobile drawer below 1024px, explicit Admin/Parent context |
| Metric cards | Label, exact value, scope/as-of label and optional valid destination. No invented trends or comparisons |
| Content cards | Consistent heading/action row, spacing, bounded list previews and meaningful empty content |
| Tables | Semantic headers, descriptive row actions, keyboard-accessible overflow and compact card/list alternatives for narrow high-priority workflows |
| Buttons | Primary, secondary, text and destructive variants, 44px targets, visible focus and explicit pending labels |
| Forms | Persistent labels, field errors linked with `aria-describedby`, summary error focus, preserved entered values, explicit submission feedback |
| Modals | Use for short focused tasks only. Labelled dialog, focus trap/restoration, Escape dismissal where safe, clear cancellation. Long management forms stay on pages |
| Loading | Layout-matched skeleton with one polite loading announcement and reduced-motion support |
| Empty | Explain the specific absence and offer a supported action. A zero count remains visible |
| Error | Helpful alert and retry, preserve useful context, never substitute zero for a failed read |

Motion is limited to 120–180ms feedback and drawer transitions. Respect reduced motion. Screen-reader text, keyboard order and text at 200% zoom are acceptance requirements.

## Section roadmap

Each row is a separate implementation and review checkpoint.

| Order | Section | Planned work and dependencies |
| --- | --- | --- |
| 1 | Admin Overview | Focused summary redesign and scoped shell improvements described below |
| 2 | Swimmers | Directory hierarchy, filters, profile sections and action feedback, verify archive-assignment issue |
| 3 | Coaches | Coach profile, dated assignments, current groups and derived swimmer roster |
| 4 | Groups | Capacity/roster clarity, transfers, assignment dates and training details |
| 5 | Subscriptions | Plan and swimmer context, period selection, immutable prices and all distinct monthly states |
| 6 | Attendance | Session selection, roster marking, corrections and history review |
| 7 | Parents | Dedicated information architecture for contacts, invitations and verified relationships using existing operations |
| 8 | Documents | Receipt/status and publication management using current records. File storage is a separate future capability |
| 9 | Reports | Define approved report questions and data coverage before building navigation or exports |
| 10 | Parent Home and My Children | Extract existing child summary, academy/child context and accessible section navigation |
| 11 | Parent Schedule and Attendance | Reuse authorized upcoming sessions and history, distinguish recorded times and empty schedules |
| 12 | Parent Subscriptions and Documents | Reuse published reads with clear status semantics and receipt-only document presentation |
| 13 | Parent Notifications | Define notification events and delivery/read semantics first. Existing published progress notes can be surfaced as updates once naming is approved |

Proposed Admin navigation is Overview, Swimmers, Coaches, Groups, Subscriptions, Attendance, Parents, Documents and Reports. Import review stays available as a secondary operational destination. New sections gain links when their working pages are delivered.

Proposed Parent navigation is Home, My Children, Training Schedule, Attendance, Subscriptions, Documents and Notifications. Academy and child context must persist across sections. Existing invitation acceptance stays discoverable. Parent content continues to depend on verified relationships, authorized history and explicit publication.

## First implementation slice — Admin Overview

### Layout and behavior

1. Introduce scoped Admin workspace tokens and a reusable header/navigation treatment. Keep existing route/query contracts, sign-out, demo entry and invitation destination working. Use a synthetic-only local test configuration with a clear environment indicator.
2. Show an Overview heading, academy identity, current Africa/Tunis date and the existing Add swimmer link. Keep long explanatory copy within the relevant data panel.
3. Present four metric cards in a four/two/one-column grid. Use current non-archived swimmers, current confirmed subscription records, non-archived groups and open import issues. Labels must describe records accurately because subscription records need not equal distinct swimmers. All counts come from existing repository reads.
4. Place the selected billing month/year alongside a monthly-observation panel. Show paid, pending, unpaid, unknown and recorded blank as separate labelled rows with count and optional proportional bar. State the recorded total. Keep missing observations distinct. The existing aggregate cannot safely infer missing observations by subtracting from subscriptions, so defer a missing count until an eligibility definition and scoped read are approved.
5. Show current subscriptions by plan and document receipt counts in balanced secondary cards. Preserve receipt categories and the qualification that only recorded document statuses are counted.
6. Show a bounded group preview with name, level, capacity and a link using the existing group query contract. Display a complete-list action and handle the current 50-row read cap explicitly. Occupancy and session agenda can follow in later slices once scoped complete reads are designed.
7. Use valid shortcuts to swimmers, coaches, groups and attendance. Pending Parents/Documents/Reports pages receive no interactive placeholders.

Desktop content uses a maximum width near 1280px with a two-column panel grid. At 768px cards use two columns where readable. At 320–390px content stacks, filter controls fill available width, and the mobile menu keeps the first metric visible near the top. Long academy names, program labels and counts must wrap without page-level horizontal overflow.

### Component and file plan

Proposed feature files are `src/features/academy/admin/overview/overview.tsx`, `metric-card.tsx` and `monthly-status-summary.tsx`. Extract further components only where repetition or testability warrants them. The current `Overview` export can delegate to the new view so the route dispatcher stays stable.

Expected touched files are Admin `views.tsx`, `ui.tsx`, `reads.ts` only if complete/bounded preview reads need adjustment, and a new scoped Admin style module. Shared primitives should receive opt-in variants if needed. The root stylesheet and generic `PageHeading` affect other surfaces and require explicit cross-surface regression checks if modified. No schema or security migration work belongs in this slice.

### Data and security acceptance

- Keep Server Components for authenticated reads and minimal client code for the mobile menu or local presentation state.
- Reuse `adminPage`, `adminRepository`, `adminReads`, query validation and current role checks. Preserve request-time rendering and academy scoping.
- Keep query-driven billing selection and back/forward navigation. Proposed default change from June 2026 to the current academy-local period requires owner approval.
- Preserve current subscription date semantics and all payment/document distinctions. No revenue, balance, attendance-rate or growth estimates are inferred from status counts.
- Reuse existing mutation links and Server Actions. New Overview mutation forms are unnecessary for this slice.
- Display unavailable data as an error. A failed query never becomes an empty academy or zero KPI.

### Validation plan after approval

Use fixed synthetic repository fixtures for zero, normal, long-name and large-list states. Add focused tests for metric mapping, current-vs-selected-period labels, all monthly states, query defaults if changed, and failed-read handling.

Run `npm test`, `npm run lint`, `npm run typecheck` and `npm run build`. Use existing local Admin/Parent browser fixture and smoke scripts against synthetic localhost data. Verify menu keyboard/focus behavior, period submission, Add swimmer, every summary shortcut, reload persistence, sign-out, unauthorized access and Parent separation. Confirm public/demo and SHARK AI entry points still render correctly. Check 320, 390, 768, 1024 and 1440px, keyboard-only use, 200% zoom, contrast and reduced motion. Existing database security tests remain a regression option if repository behavior changes.

## Decisions for owner approval

1. Approve the scoped navy/aqua system and restrained Overview layout.
2. Select interface language. Existing protected workspaces are predominantly English, while the public site uses French. Proposal is French for owner-facing operational labels, implemented through centralized labels section by section. Keep stored status codes and exact payment semantics stable.
3. Approve a current Africa/Tunis month/year default, with historical months still selectable.
4. Confirm whether open import issues deserve a top-level metric during operational use or should move to a secondary panel later.
5. Approve Geist subject to a local licensed asset, or retain the current system stack.

The preparation stage ends here. Implementation begins after approval of the first slice and the applicable choices above.
