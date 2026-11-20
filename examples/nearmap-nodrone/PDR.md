# Re-skin PDR — NOdrone

Structural target: public pages `https://www.nearmap.com/` (HTTP 200) and `https://www.nearmap.com/a` (HTTP 404), captured 2026-11-19 at 1440×900. No source checkout. Styling evidence: MUI hooks `MuiAppBar`, `MuiPaper`, `MuiBox` on the live DOM, plus two custom font families. This file and `inventory.json` sit in this repo. Nothing was written into a target checkout.

NOdrone, in the brief, is Preston's capture / splat / aerial-mapping business and the parent of splatearththeory.com. Brand inputs are not in. Every brand-dependent value below is an open question. The three previews are sketches of structure, not a brand decision.

The pass keeps the homepage section order and replaces the surface. It does not carry the source wordmark, the source font files, or the source imagery. `vendor/design-taste/sources.json` was checked. No `recommend` or `demo-only` source there is the replacement for these sections, so the swap list says `no strong match`.

## Token changes

Before is the measured homepage. After is not a guessed NOdrone palette.

| Token | Before | After | Files |
| --- | --- | --- | --- |
| color | Page `#ffffff`. Ink `#08112e`. Accent `#3448ff`. Announcement `#deeeef`. Inverse surface `#08112e` with `#ffffff` type. | Open question. Direction sketches use candidate palettes and label them as candidates. Do not adopt `#08112e` or `#3448ff` as NOdrone colors. | `tokens.color` |
| type | Display `NibBold` 64px / 600 / 70.4px / tracking -1.92px. Not-found display 80px / 88px / tracking -2.4px. Subhead 46px / 400 / 55.2px / tracking -1.38px on the body family. Body `NearmapCircularRegular` 18px / 400, Arial fallback. UI 18px, button weight 700. | Open question. Do not carry `NibBold` or `NearmapCircularRegular`. Dark Tech names Inter Display, Geist, and Geist Mono; those licenses are unconfirmed, so the sketch uses local fallbacks. | `tokens.type` |
| spacing | Announcement 49px. Nav 94px. Intros about 864px wide. Product and proof rows about 1216px. Hero and use-case grid about 1392px. Card padding 56px 88px and 96px 88px. CTA padding 103px 24px. Footer padding 56px 0. | Keep this rhythm as the structural target: strip, nav, centered intros, content rows, card padding, one closing band, six-column footer. Exact pixels stay open until a direction is picked. | `tokens.spacing` |
| radius | Cards 16px. Primary button 6px. Play control 30px. Pager dot 50%. Page 0. | Open per direction. Dark Tech requires 0px buttons and 100px chips. The other two sketches do not lock a radius. | `tokens.radius` |
| motion | Primary button background, shadow, and border 0.25s. Play control width 0.15s. Pager dot background-color and transform, about 0.45s and 0.22s. No section-level transition sampled. Reduced motion not sampled. | Open question. The sketches are static. | `tokens.motion` |

## Main screens

### `/` hero — `home-hero`

Before: Full-bleed carousel, about 704px, with the nav overlaid. Display type is white. A media mosaic sits in the same band (tiles and one larger frame were measured; the bytes were not saved). Primary button on the imagery is white, ink text, 6px radius, padding 16px 40px, weight 700. Pager dots are circles.

After: Same regions: nav overlay, type column, media mosaic, one primary button, pager. Media, wordmark, and words are placeholders. Color, type, and radius wait on the direction and on brand inputs.

### `/` product blocks — `home-product-blocks-1`

Before: Three columns in a row about 1216px wide, under `home-section-intro-1`. Each column has one icon near 90px, a text stack, and a text button. A separate dark card above this, `home-feature-grid-1`, is a 424px + 760px grid with a 2×2 of 48px icons.

After: The three columns and the 2×2 card stay as patterns. Icons and lines are placeholders. What the three offers are is an open question.

### `/` closing band — `home-cta`

Before: Inverse band, about 714px, 16px radius, padding 103px 24px, centered display heading, one button, no media frame.

After: One closing band and one button stay. Fill, type, and the button label are open questions.

### `/a` — `a-not-found`

Before: The URL returns the site not-found template, not a second sales page. Solid nav, a display heading at 80px, one line, one wide image, then the same footer. `https://www.nearmap.com/a/` ends at the same URL with the same status.

After: Keep a not-found stack if this URL is needed. Do not invent sales sections for it. Whether NOdrone uses this path is an open question.

## Swap list

Only regions that must be edited because they carry the wordmark, the words, or the imagery. A centered intro that only inherits the type token is not a row. Section ids are from `inventory.json`. There is no module graph, so Imports is `none`.

| Component | File | Imports | Change | Source |
| --- | --- | --- | --- | --- |
| Announcement | `home-announcement` | none | Keep the 49px strip as a slot, or drop it. Words are a placeholder. | no strong match |
| Nav | `home-nav`, `a-nav` | none | Replace the wordmark and the labels. Keep a horizontal bar, text links, and one primary button. | no strong match |
| Hero | `home-hero` | none | Replace the mosaic and the headline. Keep the carousel regions. | no strong match |
| Media stage | `home-media-stage-1`, `home-media-stage-2` | none | Replace the embedded frame. Keep one wide stage and one control. | no strong match |
| Feature grid | `home-feature-grid-1` | none | Replace the 2×2 icons and the lines. Keep the dark-card two-column pattern until a direction says otherwise. | no strong match |
| Product blocks | `home-product-blocks-1` | none | Replace the three icons and the lines. Keep three columns. | no strong match |
| Split cards | `home-split-1`, `home-split-2`, `home-split-3` | none | Replace the frame and the lines. Keep the 16px split until a direction changes the radius. | no strong match |
| Use-case row | `home-use-case-1` | none | Replace the three columns. Keep the three-up row plus the split card under it. | no strong match |
| Proof | `home-proof-1` | none | Replace the three landscape cards. A customer-logo rail was not in the measured page. | no strong match |
| CTA | `home-cta` | none | Replace the heading and the button label. Keep one closing band. | no strong match |
| Footer | `home-footer`, `a-footer` | none | Replace the six link columns and the display logotype. | no strong match |
| Not-found | `a-not-found` | none | Replace the line and the image. Keep the stack. Do not turn it into a landing page. | no strong match |

## Directions

Three sketches. One follows the Dark Tech template shared 2026-11-18. None of them is an approved NOdrone brand. Open `preview-*.html` from this folder. They use placeholder copy and drawn frames, not source imagery.

### 1. Dark Tech — `preview-dark-tech.html`

Candidate, from the template, not from the live site. Page `#000`. Cards `#0a0a0a` with a 1px ring `rgba(255,255,255,0.145)`. Display type Inter Display 500, tracking tight, size fluid 32–60px, measure max 752px. Metrics in Geist Mono `#999999`. Square button: radius 0, fill `#ffffff`, text `#121212`, padding 8px 12px, diagonal arrow. Chips: radius 100px, fill `#1f1f1f`, 6px status dot. Accent `#52a8ff`. Success `#62c073`. Hero is `100svh` with a bottom scrim. Header sits in from the top with 56px side padding.

The homepage order is mapped onto that surface: strip, header, hero, statement, media frame, feature card, three product cards, split, use-case chips, three proof metrics, closing band, six-column footer. Template parts that do not exist on the source page (event-stream table, trace ids) are not invented as product features.

### 2. Field light — `preview-field-light.html`

Same section order on a daylight page. Placeholder neutrals only: paper `#f3f0e8`, ink `#1c1c1c`, line `#d9d3c7`, card `#fffdf8`. The accent chip in the sketch is `#5c6b73` and is marked placeholder. Cards echo the 16px structural radius. This sketch does not use the source navy or the source accent.

### 3. Survey glass — `preview-survey-glass.html`

Same section order drawn like a survey sheet: hairline grid, contour placeholder in the hero, ink `#243028` on paper `#e7e1d4`. Radius stays small. The instrument green `#3d5a4c` is a placeholder, not a brand color. Use this direction if the site should read as a field document rather than a software marketing template.

## Open questions

- What NOdrone sells, in one sentence, and which of capture, splat, or aerial mapping is primary.
- Wordmark file, and the written form of the name.
- Brand colors. The hex values in the three sketches are candidates or placeholders.
- Licensed typefaces. Source families stay on the source site. Dark Tech family names are not cleared for NOdrone.
- Two or three real capture images, or splat links, for the hero mosaic and the proof cards.
- The primary button label. The slot is one button. The words are not known.
- The three product columns, and the three use-case columns.
- Whether a customer-logo rail is wanted. The measured homepage did not show one.
- Whether the announcement strip stays.
- Whether `/a` should exist. Today it is a not-found template.
- The production domain.
- Motion, including a reduced-motion rule. It was not sampled on the source and is not designed here.
