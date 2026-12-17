# Shark Aquatics roadmap

Updated 2026-10-30. Current branch: `codex/public-workspace-separation`. No merge or deployment is authorized by this milestone.

## Implemented separation

1. Shared root layout owns HTML and global CSS only.
2. `(public)` renders the Shark Aquatics preview at `/`.
3. `(workspace)` owns demo providers, AppShell, loading/error UI and noindex/nofollow metadata.
4. Overview moved to `/dashboard`; all other workspace URLs remain unchanged. Navigation, tour and recovery links were updated.
5. `public-site.ts` holds typed brand/contact/program/coach editorial content separately from fictional academy repositories.
6. Unit and browser smoke checks cover the new entry points alongside existing rules and the six-step workflow.

The user explicitly requested the homepage change. `/` is no longer a dashboard bookmark. Use `/dashboard` for presentations. Route groups themselves add no URL prefix.

## Milestone A changed-file inventory

| Files | Change |
| --- | --- |
| `src/app/layout.tsx` | Remove workspace providers/shell/metadata from shared root |
| `src/app/(workspace)/layout.tsx` | New workspace provider boundary, branding and metadata |
| `src/app/page.tsx` → `src/app/(workspace)/dashboard/page.tsx` | Move Overview and add page title |
| `src/app/{swimmers,groups,attendance,registrations,shark-ai,settings}/page.tsx` → corresponding `(workspace)` folders | Preserve features and URLs; add individual titles |
| `src/app/{loading,error}.tsx` → `(workspace)/{loading,error}.tsx` | Scope existing feedback to workspace; update dashboard recovery link |
| `src/app/(public)/layout.tsx`, `src/app/(public)/page.tsx` | Public shell, homepage and metadata |
| `src/app/not-found.tsx` | Neutral recovery linking both entry points |
| `src/config/public-site.ts` | Typed editorial configuration independent of demo records |
| `src/components/app-shell.tsx` | Dashboard navigation and brand link |
| `src/features/demo/demo-guide.tsx`, `src/features/demo/guide-model.ts` | Tour start and first-step route |
| `tests/owner-demo.test.ts` | Updated route expectations and public-page gating regression |
| `scripts/browser-smoke.mjs` | Public entry/isolation, titles/robots, eight routes and shared-state regression |
| `eslint.config.mjs`, `tsconfig.json` | Exclude generated `.browser-test` artifacts |
| `README.md`, `docs/ARCHITECTURE.md`, `docs/DEMO.md`, `docs/CONTENT_STUDIO.md` | Setup, layout boundaries and demo instructions |
| `docs/V0_AUDIT.md`, `docs/SHARK_ROADMAP.md` | Baseline findings, completed migration and future gates |

No service, repository, fixture, dependency version or global stylesheet was changed. Generated build/browser artifacts remain ignored.

## Earlier planning (superseded where Milestone B.1 confirms details)

Obtain owner-approved brand copy, actual offered programs, eligibility, schedules, locations, public contact details and coach biographies/qualifications. Replace only the corresponding public configuration placeholders. Do not infer prices, credentials, testimonials or academy addresses. Use licensed assets; no real child photos are needed.

Keep the landing page limited to the existing header, hero, program preview, team and contact sections until real content demonstrates a need for more pages. The contact CTA currently scrolls to information; there is no submission form or personal-data collection.

## Later, separately authorized work

- Public launch readiness: verify approved content and domain, add canonical/Open Graph/sitemap metadata, then explicitly update the public metadata indexing policy. The preview-copy flag does not enable indexing. Workspace metadata stays noindex/nofollow. Verify keyboard flow, screen-reader labels, real devices and Safari.
- Engineering hardening: bound calendar dates, reject empty group IDs, align Node tooling and add CI checks. Preserve the existing service rules and regression suite. Investigate recurring cache failures only if they recur; do not replace the working Tailwind pipeline speculatively.
- Real enquiries: design a separate server-backed intake contract, consent/privacy requirements, validation and abuse protection before any personal information is accepted. Do not repurpose the fictional applicant-number repository.
- Academy persistence/auth: only in an approved future stage, introduce authenticated academy membership, server mutations, transactional capacity checks, tenant authorization and a durable adapter. Existing typed interfaces provide a starting point, but whole-snapshot storage is not a scalable database design.
- Cloud generation: keep the UI and provider contract; implement a server-side provider with authenticated requests, validated outputs, rate/cost controls and explicit failure states. Approval must remain manual; publishing remains separate work.

## Release gate

Run `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, then the production smoke test. Verify all eight URLs, public/workspace metadata, the six-step guide, saved state across workspace navigation, reset, and 320px/390px layouts. Ensure no contact form, login or external call has appeared unintentionally.

Review the feature branch and obtain deployment instructions before merging or deploying. The existing hosted V0 remains unchanged by local work. Keep its known-good deployment available for rollback if a later release is authorized.

## Milestone B — public content and design (completed locally)

- Reworked the public header, navigation, hero, program cards, team and contact sections with responsive typography, generous spacing, navy/aqua styling and abstract pool-lane artwork. The artwork is CSS, not an academy photograph, and its caption says so. No child photos, remote fonts or external assets were introduced.
- Added a Team navigation anchor and a keyboard skip link. Public CSS lives in a module; workspace styles and all seven workspace routes are unchanged by Milestone B.
- Moved public navigation labels, notices, metadata, hero copy, section headings, descriptions, empty states, action labels and footer copy into typed `src/config/public-site.ts`. Program and coach arrays remain separate from demo records.
- Added configurable Instagram and WhatsApp destinations. With absent/invalid configuration, each renders a clear pending-contact message, not a clickable placeholder. An approved Instagram HTTPS profile URL is normalized to instagram.com. WhatsApp requires international digits without `+`, spaces or punctuation; its configurable message is URL-encoded. Opening a configured link opens an external service; it does not submit anything from this app or automatically send a message.
- Public metadata is explicitly **noindex** independently of `preview`; editing a banner flag cannot accidentally authorize launch. Workspace metadata remains noindex/nofollow and Demo Mode remains visible.
- No registration form, login, database, analytics, cloud AI, publishing or external API call was added.

### Milestone B files

| File | Purpose |
| --- | --- |
| `src/app/(public)/layout.tsx` | Responsive public header/footer, configurable labels, explicit noindex |
| `src/app/(public)/page.tsx` | Redesigned four sections driven by configuration |
| `src/config/public-site.ts` | Expanded typed content, contact and social configuration |
| `src/features/public-site/public-components.tsx` | Reusable server-rendered section heading, wave mark and contact state |
| `src/features/public-site/public-site.module.css` | Public-only visual identity and responsive styles |
| `src/features/public-site/contact-links.ts` | Validate configured destinations and construct social links |
| `tests/public-contact.test.ts` | Missing/invalid contact handling and safe URL/message construction |
| `next.config.ts` | Restrict Tailwind loader to `globals.css`, preserving native CSS Module scoping |
| `scripts/browser-smoke.mjs` | Section anchors, keyboard skip link, pending contacts and mobile public screenshots |
| `docs/SHARK_ROADMAP.md`, `docs/ARCHITECTURE.md`, `README.md` | Content editing, milestone status and launch policy |

### Milestone B owner-review checklist (see B.1 for confirmed items)

1. Approve the English copy, wordmark/abstract artwork and visual direction; choose launch languages if French or Tunisian Arabic is required.
2. Confirm actual programs and eligibility. All three cards are labeled **Placeholder program**. Ages, prices, schedules, availability and pool location remain unconfirmed; none are invented.
3. Supply approved coach names, biographies and verified qualifications, or approve omitting profiles. The empty team state is intentional.
4. Supply the public email, phone, pool address, official Instagram profile and WhatsApp number. Approve the prefilled WhatsApp message and use of external contact channels. All real contacts remain null.
5. Approve final brand assets, domain and public metadata. Indexing, merge and deployment each remain future authorized actions. Review applicable privacy copy before adding any real intake in a later milestone.

Do not promote preview copy to factual business claims simply by hiding the preview notice. Confirm and edit each placeholder first. Tests validate URL format, not account ownership; the owner must verify each real destination before activation.

### Milestone B verification — 2026-10-30

- `npm test`: **36/36 passed** (existing academy/content/tour rules plus two contact-link tests).
- `npm run lint`: **passed**, no warnings/errors.
- `npm run typecheck`: **passed**.
- `npm run build`: **passed**, all eight application routes generated. The pre-existing warning about a parent-directory lockfile remains; unrelated files outside the repository were not changed.
- `node scripts/browser-smoke.mjs`: **passed** against the local production build. Covers public metadata, CSS rendering, section anchors, keyboard skip link, missing-contact states, public/workspace separation, the six-step owner tour, retained attendance state, approval/calendar, reset, 404 and all routes at 390px/320px. No browser runtime errors were reported.
- Desktop and full-page 320px public screenshots were visually reviewed. Artifacts are ignored under `.browser-test/`. Safari/real-device and full screen-reader testing remain outside this automated check.

Visual review exposed that the previous `*.css` loader rule stripped CSS Module scoping. Narrowing the existing Tailwind loader to `globals.css` restored the public styles while retaining workspace Tailwind processing; no dependencies changed. Smoke assertions now verify logo sizing and hero background so missing CSS cannot silently pass.

Milestone A's existing uncommitted files were preserved. Milestone B remains local on the same feature branch; no commit, push, merge or deployment was performed.

## Milestone B.1 — approved academy content (2026-10-30)

### Completed

- Public copy is now French, with an explicit `lang="fr"` public layout boundary. The internal workspace remains unchanged.
- Official name: **Shark Aquatics**. The owner identified the original `shark logo.jpg` file; it was copied byte-for-byte to `public/brand/shark-aquatics-logo.jpg`. Original dimensions: **365 × 365**. SHA-256: `60876BA3205BE62154BEA7B5F4D3C05D7ECBC417854C96B1476BD4DB628E428C`. No generation, recoloring, cropping or replacement occurred. The header renders it at 64px wide with automatic height and object containment; Next Image serves the unchanged asset with optimization disabled. Public accent blue was adapted to the logo.
- Speculative lesson categories were replaced by the approved audience facts: children from **age 3**, adults, and **all swimming levels**. No upper age limit or extra eligibility rule is stated.
- Location: **swimming pool at Hotel Liberty Resort**. A clear directions link uses the exact Google Maps URL supplied by the owner. No embedded map or invented location/schedule was added.
- WhatsApp is the primary hero, program-card and contact CTA: **Demander une séance d'essai**. Destination: `21650765765`; display number: `+216 50 765 765`. Prefilled message: `Bonjour, je souhaite avoir des informations sur une séance d'essai chez Shark Aquatics.` Clicking opens WhatsApp; it does not send a message or confirm a booking. No free-trial claim appears.
- Three profiles: Coach Mehdi (founder/owner, former swimmer), Coach Hatem (former swimmer, certified swimming coach), Coach Taher (former swimmer, brevet fédéral holder, application developer). Mehdi appears once, pending clarification of the repeated mention.
- No session or subscription prices are displayed. No real enquiry form, database, authentication or AI integration was added. Public noindex and workspace noindex/demo boundaries remain intact.

### B.1 changed files

- `public/brand/shark-aquatics-logo.jpg`: original owner-supplied logo.
- `src/config/public-site.ts`: approved French copy, logo dimensions/path, audience, coaches, WhatsApp and directions URL.
- `src/app/(public)/layout.tsx`: official logo and French language boundary.
- `src/app/(public)/page.tsx`: WhatsApp conversion actions and directions link.
- `src/features/public-site/public-components.tsx`: original-asset logo component replaces generated wave mark.
- `src/features/public-site/public-site.module.css`: proportional logo sizing.
- `scripts/browser-smoke.mjs`: logo load/proportions, approved audience and coach assertions, exact WhatsApp number/message and directions URL checks.
- `README.md`, `docs/ARCHITECTURE.md`, `docs/SHARK_ROADMAP.md`: updated content status and remaining approvals.

### Remaining owner approvals

1. Confirm whether the repeated Mehdi mention refers to the same person. Current implementation uses exactly one profile.
2. Approve final French wording and presentation; decide whether other public languages are required.
3. Optional official Instagram profile and public email remain unprovided and visibly marked as awaiting confirmation.
4. Session schedules, trial arrangements and prices remain pending. No amounts, schedules or trial entitlement are published. Any future additions require explicit approved facts.
5. Confirm launch/domain/metadata decisions and authorize any merge or deployment separately. Public indexing stays disabled.

The earlier B checklist is historical: the logo, audience, pool location, WhatsApp and three coach biographies have now been supplied and implemented. No other images from the supplied directory were imported.

### B.1 validation

- `npm test`: 36/36 passed.
- `npm run lint` and `npm run typecheck`: passed.
- `npm run build`: passed; all eight routes generated. Only the pre-existing parent-directory lockfile warning remains.
- Production browser smoke: passed. Verified original logo path and 64 × 64 rendered proportions, French public language, approved audience, exactly three named coaches, exact WhatsApp number/message and supplied Maps URL, public noindex and workspace noindex, keyboard navigation, complete six-step demo, shared state, reset and 404 behavior. All routes fit 320px and 390px without document overflow.
- Desktop and full-page 320px screenshots visually reviewed. External WhatsApp/Maps destinations were inspected as links, not activated; no message was sent.

No workspace code or demo fixtures were modified during B.1. Work remains on `codex/public-workspace-separation`; no commit, push, merge or deployment was performed.

## V0.2 — free trial acquisition (2026-10-30)

This milestone supersedes earlier uncertainty about trial cost, schedules and group organization: the owner confirmed **free trials**, **variable schedules depending on availability**, and programs organized by **age group and swimming level**. Children start at age 3 and adults are welcome. No exact group age bands, lesson timetable or subscription/session prices are published.

### Implemented

- Hero, program-card and contact CTAs now point to the reusable `TrialSessionRequest` section. Free-trial and availability copy is configurable in `public-site.ts`.
- Two French select controls only: Enfant (3 ans et plus) / Adulte; Je ne sais pas / Débutant / Intermédiaire / Avancé. Audience must be chosen; level defaults to unknown. These level labels classify the request, not officially offered group categories.
- A live message preview includes only those selections, the free-trial request and a question about available times. Validated enum choices prevent arbitrary text being passed into the message builder.
- A normal external link opens `https://wa.me/21650765765` with the URL-encoded message. The visitor sends it within WhatsApp if they choose. No request is submitted to this site, no availability is fetched, and no booking is made or confirmed.
- No name, exact age, phone, email, free-text input or child profile field exists. Selection state is in React memory only: no cookies, local/session storage, server mutation, enquiry repository or analytics. Reload starts fresh; Next.js may retain state on cached client navigation, so route changes are not a guaranteed reset. WhatsApp is an external service once opened.
- Official logo, Google Maps directions, noindex policies and all workspace features remain unchanged. No database, authentication, payments, calendar or AI integration was added.

### V0.2 changed files

- `src/config/public-site.ts`: confirmed business rules and configurable trial copy.
- `src/features/public-site/trial-request-model.ts`: typed choices, validated message construction and encoded WhatsApp link.
- `src/features/public-site/trial-session-request.tsx`: isolated reusable client component; all other public sections remain server rendered.
- `src/app/(public)/page.tsx`: trial section and CTA anchors.
- `src/features/public-site/public-site.module.css`: responsive request panel and message preview.
- `tests/trial-request.test.ts`: all eight combinations, invalid selections, wording and price restrictions.
- `scripts/browser-smoke.mjs`: actual selection/message checks and no personal-data inputs or storage writes, alongside existing workspace regressions.
- `docs/SHARK_ROADMAP.md`, `docs/ARCHITECTURE.md`, `README.md`: workflow, limitations and current approvals.

### Remaining decisions and limitations

- The academy manually responds with available times and confirms arrangements via WhatsApp. No live availability, reminders, request tracking, delivery status or online booking exists.
- Exact age-group bands and operating schedules must not be inferred. Prices remain hidden unless separately authorized; the trial itself is confirmed free.
- Optional official email/Instagram, repeated-Mehdi clarification, final content/language review and launch/domain approval remain pending.
- Public indexing, merge, push and deployment still require explicit authorization. This milestone performs none of them.

### V0.2 verification

- `npm test`: **39/39 passed**. Three new trial tests cover all eight combinations, missing/invalid values, URL encoding, exact destination, free/variable-hours copy and hidden numeric prices. Existing Academy OS, dashboard and SHARK AI service regressions still pass.
- `npm run lint`, `npm run typecheck`, `npm run build`: **passed**. Build generates all eight routes; the existing parent-directory lockfile warning remains.
- Production browser smoke: **passed**. Verified two selects only, no text/name/age/contact inputs or public forms, no link before choosing an audience, correct preview and URL for all eight combinations, no cookie/localStorage/sessionStorage changes, unchanged Maps link/logo/noindex, complete workspace walkthrough, reset and 404.
- Populated trial requests fit 320px/390px without page overflow; 320px screenshot reviewed. No external WhatsApp message was sent. Checks inspect the generated destination rather than interacting with the external service.

Existing uncommitted work and unrelated lockfile changes were preserved. No dependency installation or workspace feature changes were made in V0.2. No merge, push or deployment performed.

## V0.3 — public website redesign

Implemented locally on 2026-11-09 on `codex/public-workspace-separation`. The working tree already contained the uncommitted A/B/B.1/V0.2 work and an unrelated lockfile diff. Those changes were preserved. Baseline checks passed with 39 tests, lint, typecheck and build. The existing parent-directory lockfile warning was present before V0.3.

### Public experience

- Floating rounded sticky header with official logo, section navigation and free-trial CTA. Compact mobile menu supports Escape and returns focus to its trigger. Small phones use the logo alone to give the controls enough room.
- Exact hero headline **Apprenez. Progressez. Nagez.**, split desktop layout and image-first mobile ordering. Navy, ocean, aqua and ice tokens coordinate the header, buttons, waves, bubbles and section surfaces.
- Interactive programme explorer with child/adult buttons and the existing four level options. Its direct WhatsApp enquiry contains programme context. The single dedicated trial selector retains the validated free-trial message and opens WhatsApp directly after audience selection. The V0.2 preview panel has been removed.
- Story section around plaisir, confiance and progression, with explicit owner-review copy notice and a large photo slot. Gentle view-linked reveals are progressive enhancement and honor reduced motion.
- Coach carousel preserves the three approved biographies, including Taher’s application-development role. Branded portrait placeholders, touch scrolling, previous/next controls, Left/Right/Home/End keyboard navigation and no autoplay.
- Split trial and location sections, supplied Maps destination, and ocean-blue footer with original logo, section links, WhatsApp number, location and configurable copyright year. Footer year is static editorial configuration for compatible prerendering.

### Shark asset and motion status

Only the flattened original 365 × 365 JPG is available. The shark occupies a small central area, with black/white artwork and JPG edge compression. A clean isolated transparent original could not be established from the available assets without edge artifacts or manual reconstruction. No derivative was generated and no replacement shark was substituted. The original file hash remains `60876BA3205BE62154BEA7B5F4D3C05D7ECBC417854C96B1476BD4DB628E428C`.

The hero deliberately uses the permitted **static original-logo fallback**, visibly labeled as awaiting the official isolated shark. `SharkMotion` accepts a nullable transparent asset path. Its optional transform path uses one animation-frame callback per scroll frame, passive scroll handling, resize handling, media-query handling and cleanup. With the current null asset, the effect installs no listeners and the logo stays static. Reduced-motion also uses a static pose. This is not a completed logo-to-hero swimming animation.

Required replacement asset is the exact original shark alone, preferably an owner-supplied vector SVG or transparent PNG/WebP at least 600px wide. Preserve original black/white shapes and outline with no circular border, lettering, white rectangle, crop, recoloring or generative reconstruction. Place the approved file under `public/brand`, set `publicDesignCopy.sharkAsset`, then finish and verify the header-emergence trajectory, shorter mobile path, final hero pose and reduced-motion behavior with that real asset. The current optional motion support remains inside the hero, so the complete header-emergence choreography still needs this follow-up.

### Photos and editorial approvals

Hero, story, trial, location and portrait visuals are explicitly branded placeholders. They are not photographs of the academy or actual coaches. Owner-approved swimming/pool photos and three coach portraits are still needed, with permission for public use. No other image from the owner’s source folder was imported.

The Maps destination remains the exact owner-supplied Hotel Liberty Resort URL. The page identifies it as academy-supplied and asks the visitor to confirm it during their exchange. Independent pin accuracy was not established in this milestone. Exact street addresses, timetables and subscription amounts remain unpublished. Optional Instagram/email, repeated-Mehdi clarification, story wording and final launch decisions remain for owner review.

### V0.3 files

| File | Change |
| --- | --- |
| `src/config/public-site.ts` | Exact headline, centralized design copy, photo slots, programme-enquiry text and asset status |
| `src/app/(public)/layout.tsx` | Floating navigation and full footer |
| `src/app/(public)/page.tsx` | Composes seven public sections |
| `src/features/public-site/public-navigation.tsx` | Mobile menu and header CTA |
| `src/features/public-site/program-explorer.tsx` | Contextual audience/level programme enquiries |
| `src/features/public-site/coach-carousel.tsx` | Native swipe track and accessible controls |
| `src/features/public-site/photo-placeholder.tsx` | Reusable clearly labeled aquatic photo slot |
| `src/features/public-site/shark-motion.tsx` | Static original-logo fallback and gated motion support |
| `src/features/public-site/trial-session-request.tsx` | Direct trial flow without a preview panel |
| `src/features/public-site/trial-request-model.ts` | Remove obsolete preview-label type, preserve validation/message builder |
| `src/features/public-site/public-site.module.css` | Scoped tokens, layouts, controls and motion rules |
| `tests/trial-request.test.ts` | Programme-context regression across all eight combinations |
| `scripts/browser-smoke.mjs` | Direct trial behavior, explorer, carousel, mobile menu, image order and reduced-motion assertions |
| `docs/SHARK_ROADMAP.md` | Implementation, asset blocker and verification record |

### Local review

Run `npm run build` then `npm run start -- --hostname 127.0.0.1 --port 3100` and open `http://127.0.0.1:3100/`. Workspace entry remains `/dashboard`. In a second terminal run `node scripts/browser-smoke.mjs`. Browser artifacts are saved under ignored `.browser-test/`.

### Recommended V0.4

Supply approved photography and the original transparent shark, complete the signature choreography with those assets, review story copy and Maps pin with the owner, and perform real-device/Safari/screen-reader checks. Maintain the direct WhatsApp enquiry model unless a later milestone explicitly authorizes backend intake. Final indexing and deployment remain separate owner decisions.

### V0.3 verification record

- Baseline before edits passed 39 unit tests, lint, typecheck and production build.
- Final unit suite passed **40/40**, including all eight validated trial combinations and all eight contextual programme enquiries. Academy capacity, attendance, dashboard, registration, SHARK AI generation/draft/calendar and tour tests remain passing.
- Lint and TypeScript checks passed. Production build passed with eight routes. The pre-existing parent-directory lockfile warning persists.
- Production Chrome smoke passed public noindex, logo load/proportions, exact headline, programme enquiries, direct trial links, absence of personal-data inputs/storage writes, Maps destination, carousel buttons and Home/End keys, keyboard skip link, mobile menu/Escape, mobile image-first order and compact header, all routes at 390px/320px, reduced-motion static fallback and 404. Browser runtime error list was empty.
- Existing six-step Academy OS and SHARK AI walkthrough, attendance persistence, draft approval/scheduling and full demo reset passed in the production browser.
- Desktop and 320px screenshots were visually reviewed. A header compression issue found in screenshots was fixed and covered by a header-height assertion. Placeholder portrait tracks use native overflow and scroll snap for touch devices. Real-device touch gestures, Safari and full screen-reader/performance audits remain for a later review.
- The moving-shark branch cannot be verified visually without the isolated original. Current static fallback and reduced-motion rendering were exercised. External WhatsApp messages were inspected through generated URLs and were not sent.

No dependency changes were introduced by V0.3. No commit, push, merge or deployment occurred. All edits remain local on the existing branch.

## V0.3.1 — approved media integration

Implemented locally on 2026-11-09. Owner declaration now approves all swimming photographs and videos in the source collection. Six photos and two opt-in native clips are integrated through typed public media configuration. The hero is photo-first. Programme photographs remain independent of request classifications. Coach identity mapping stays pending and neutral portraits remain. P002 remains excluded.

The private audit has a preserved ignored archive under `.local-dev/media-audit/`, with its original docs location ignored too. Both are excluded from Vercel uploads. Production paths contain descriptive filenames and selected derivatives only. No private source paths enter the public media library.

Review [V0.3.1-MEDIA-INTEGRATION.md](V0.3.1-MEDIA-INTEGRATION.md) for the exact photo mappings, cut timestamps, encoded sizes, player behavior, limitations and test results. [V0.3.1-MEDIA-ASSETS.json](V0.3.1-MEDIA-ASSETS.json) records public-safe measurements for every output.

Remaining creative work is named coach portrait mapping and an original/licensed transparent shark asset. The existing animation/fallback component is preserved while the hero now presents real photography. Confirm the pictured venue before changing its generic academy-pool caption. All changes remain local for owner review.

### Media integration verification

43 tests, lint, TypeScript and production build passed. Production Chrome exercised both video clips, error/static fallbacks, all five requested widths and existing Academy OS/SHARK AI workflows. Photo originals and derivatives were visually compared. File sizes and zero initial video requests are measured in the integration report. Named coach portraits and the transparent original/licensed shark remain the principal outstanding media decisions. Real-device and Safari review remain future work.

## V0.4 — full public website experience

Implemented locally on 2026-11-10. The approved hero is preserved, including its documented static shark fallback. Programs now update contextual copy, photography and WhatsApp enquiries. Story, coach profiles, free trial, location and footer share a scoped responsive design system. Mobile trial selectors precede photography. The new opt-in interactive Google map uses verified hotel coordinates without the commercial hotel-rating card. The canonical owner destination and feature identifier remain in the external fallback.

45 unit tests, ESLint, TypeScript, production build and the complete eight-width production browser suite pass. No initial map request, blocked-map fallback, native video states and Academy OS/SHARK AI flows are covered. Review [V0.4-FULL-WEBSITE-EXPERIENCE.md](V0.4-FULL-WEBSITE-EXPERIENCE.md) for implementation details, screenshots and limitations. Owner decisions remain coach portraits, Instagram, editorial approval, the exact pool entrance and a transparent original shark asset. Work remains local for review.
