# Phase 3.6 media clearance

Reviewed locally on 13 November 2026. All 34 assets have live source or manifest references. Their total size is 3,496,804 bytes. The exact file list, SHA-256 hashes, references and decisions are in SHARK-PHASE-3.6-MEDIA-CLEARANCE.csv.

## Concise asset table

Every row remains NEEDS REVIEW for public GitHub redistribution. The swimming-photo and video website-use declaration is recorded as owner-approved on 9 November 2026. That declaration does not resolve public-repository redistribution rights. Named portrait selection and official-logo selection come from earlier owner instructions. No new rights approval is inferred.

| File or family under public/ | Count | Content | Children | Website-use evidence | Public GitHub clearance |
| --- | --- | --- | --- | --- | --- |
| brand/shark-aquatics-logo.jpg | 1 | Official logo | None | Owner-supplied logo | Unconfirmed |
| media/coaches/hatem.webp | 1 | Owner-identified Coach Hatem portrait | No apparent children | Owner-selected portrait | Unconfirmed |
| media/coaches/mehdi-b.webp | 1 | Owner-identified second Coach Mehdi portrait | No apparent children | Owner-selected portrait | Unconfirmed |
| media/coaches/taher.webp | 1 | Owner-identified Coach Taher portrait | No apparent children | Owner-selected portrait | Unconfirmed |
| media/decor/hero-shark.webp | 1 | Decorative shark artwork | None | Owner selected shark on move source | Original rights/licence and redistribution unconfirmed |
| media/decor/hero-water.webp | 1 | Decorative water texture | None | Origin/licence needs verification | Unconfirmed |
| media/photos/hero-swimming-lesson-{320,480,640,960}.webp | 4 | Pool lesson with instructor and participants | Apparent children | Owner website declaration | Unconfirmed |
| media/photos/academy-personal-coaching-{320,480,640,960}.webp | 4 | Individual instruction | Apparent child | Owner website declaration | Unconfirmed |
| media/photos/location-indoor-pool-{320,480,640,960}.webp | 4 | Pool and participants | Apparent children | Owner website declaration | Unconfirmed |
| media/photos/program-group-coaching-{320,480,640,960}.webp | 4 | Instructor and group | Apparent children | Owner website declaration | Unconfirmed |
| media/photos/program-swimming-technique-{320,480,640,960}.webp | 4 | Instructor and participants | Apparent children | Owner website declaration | Unconfirmed |
| media/photos/trial-swimming-session-{320,480,640,960}.webp | 4 | Instructor and participants | Apparent children | Owner website declaration | Unconfirmed |
| media/posters/hero-motion-preview.webp | 1 | Video poster, pool lesson | Apparent children | Derived from owner-approved video | Clear with source video |
| media/posters/academy-story-preview.webp | 1 | Video poster, individual instruction | Apparent child | Derived from owner-approved video | Clear with source video |
| media/videos/hero-motion-preview.mp4 | 1 | Seven-second swimming lesson video | Apparent children in samples | Owner website declaration | Unconfirmed |
| media/videos/academy-story-preview.mp4 | 1 | Eight-second instruction video | Apparent child in samples | Owner website declaration | Unconfirmed |

Children labels are visual review classifications. Ages, identities and consent cannot be verified from appearance. Adults in lesson images are described as instructors/participants without assigning names from appearance. The pool photograph is an illustration and does not independently verify a venue.

## Technical review

All 32 images decode successfully. The representative photo/contact sheet covers each distinct photo family, portrait, logo, decoration and poster. The two MP4s passed existing structural/duration tests and browser playback through their encoded durations. Start, middle and end samples from both videos were reviewed locally. No complete frame-by-frame or audio rights audit is claimed. Exact hashes bind decisions to the current bytes.

The manifest references six photo families, all 24 responsive sizes, the two videos, posters and fallbacks. Logo and portrait references are in public-site.ts, with decorative references in the public components/styles. Every file has at least one reference. There are no orphan assets in the 34-file set. Keep sizes, posters and fallbacks consistent when making any approved replacement.

## Proposed publication-safe strategy

1. Keep all 34 current binary assets on hold for public GitHub publication until explicit redistribution clearance or an approved alternative is selected. Preserve their current local bytes and the existing rendered site while that decision is pending.
2. If public GitHub distribution is confirmed for an asset, record the source/rights holder, permitted website and repository uses, applicable participant/guardian permissions and any attribution requirement against its hash. Derivatives inherit the approved source decision. Website-only permission leaves the public GitHub decision pending.
3. For website-approved assets that must stay out of public Git, use an owner-controlled private deployment asset bundle. Before an approved rollout, move the originals to ignored local storage, exclude their exact public paths from the source commit, and establish an approved build-time restore into the same public URLs. The protected deployment may then serve the website-approved files while public Git contains only the cleared source and references. Git deployment needs that restore step before assets are excluded. Private storage, access credentials, project settings and deployment require their own approval. No such mechanism has been configured here.
4. Where website rights themselves are uncertain, use owner-approved replacements with matching proportions, focal points and file roles. Child-free photographs can replace the six photo families if cleared for both intended uses. Confirm each replacement's rights. Generate all responsive derivatives and matching video posters from that approved source, update manifest hashes/dimensions and revalidate the layout.
5. Preserve the official logo and its proportions. Obtain redistribution approval or use the private asset delivery option. Do not generate a substitute logo. Coach portraits may use the existing portrait-pending presentation if the owner approves omitting a portrait. Decorative slots can retain the same dimensions and aquatic styling with approved artwork. The existing video photo fallback can remain when a clip is omitted after approval.
6. Recheck alt text, noindex, manifest URLs, visual layout, video controls/fallbacks and public/mobile smoke tests after any replacement or private asset restore. Approval must cover the coherent final source and media delivery plan before the first push.

Excluding binary files from a public repository does not establish website publication permission. A protected Preview does not make public GitHub history private. Avoid a partial push that leaves existing media references broken.

No asset, manifest reference, public component or site design was changed during this review. No replacement was invented or published.

## Owner decisions

- Which of the 34 assets may be redistributed in public GitHub, with what attribution or licence terms?
- For website-only assets, should the rollout use a private deployment asset bundle, or should cleared replacements be supplied?
- Are participant/guardian promotional permissions and portrait/photographer permissions confirmed for the intended uses?
- Can the owner confirm the decorative artwork origins and licences and the official logo's public-source permission?
- May the existing public business phone and named coach biographies be included in public source? Their website use is already approved.
