# Re-skin PDR — Cosine+ Autonomous

Checkout: `Astro_Build` at `f7d2942f3ec91258b96b9e6e8194852ee18bc4e1`. Framework: Astro `^5.13.4`. Styling: CSS custom properties in `src/styles/global.css`. The inventory title from `README.md` is still "Astro Starter Kit: Minimal"; the stylesheet is the Cosine+ system. 19 components, cap 40, cap not applied. This file and `inventory.json` sit outside that repo.

The pass retires the neon ember highlight, names the type and motion that are already raw rules, and tightens section padding and panel radius. The Three.js stage in `src/components/HeroStage.astro` stays. No catalog source is a replacement for these edits.

## Token changes

| Token | Before | After | Files |
| --- | --- | --- | --- |
| color | `--ember-bright` is `#ff8c42`. `--ember` is `#e06a31`. `--olive` is `#a3b18a`. `--bg` is `#0e0e10`. | Mounted UI stops using `--ember-bright`. The hero and footer plus use `--ember`. Terminal blips use `--olive`. `--ember` stays the primary-button color. The declaration stays for now because `src/components/Ticker.astro` (import count 0, not on a route) still references it and is not in this pass. | `src/styles/global.css` |
| type | `--font-hero` is Syne then Inter. `--font-body` is Inter. `--font-mono` is IBM Plex Mono. Body is `16.5px`. `.mono` is `12px` / `0.16em`. `.stat-chip` is `10px`. `.tags li` is `11px`. | Families stay. Add `--text-kicker: 12px` and `--tracking-kicker: 0.16em`. `.stat-chip` and `.tags li` use that kicker instead of 10px and 11px. | `src/styles/global.css` |
| spacing | `--nav-h` is `76px`. `.container` padding-inline is `clamp(22px, 5vw, 56px)`. `.section` padding-block is `clamp(96px, 12vw, 172px)`. | `--nav-h` and the container clamp stay. `--space-section` becomes `clamp(72px, 9vw, 128px)` and replaces the section clamp. | `src/styles/global.css` |
| radius | `.panel` is `16px`. `.btn` is `4px`. `:focus-visible` is `2px`. | `--radius-panel: 12px` on `.panel`. `--radius-control: 4px` on `.btn`. Focus stays `2px`. | `src/styles/global.css` |
| motion | `.panel` transitions border, shadow, and transform at `0.35s ease`. `[data-reveal]` is `0.8s` with `cubic-bezier(0.25, 0.46, 0.45, 0.94)`. `prefers-reduced-motion` is already declared. | `--ease-out: cubic-bezier(0.2, 0.8, 0.2, 1)` and `--dur-panel: 240ms` on `.panel`. Reveal keeps its curve and moves to `0.6s`. The reduced-motion block stays. | `src/styles/global.css` |

## Main screens

### `/` — `src/pages/index.astro`

Before: Charcoal page on `--bg`. The hero plus and the footer wordmark use `--ember-bright`. The terminal inside Loop uses the same neon on its blips. Panels are 16px glass and ease for 0.35s. Sections pad up to 172px.

After: The plus and the wordmark use `--ember`. Terminal blips use `--olive`. Panels are 12px and 240ms. Sections top out at 128px. HeroStage, the route, and the copy stay.

### `/sandbox/hero-tin` — `src/pages/sandbox/hero-tin.astro`

Before: Same footer and the same Loop terminal. The sandbox plus is `src/components/SineOfLife.astro`, which already uses `--ember`.

After: Footer and terminal match `/`. SineOfLife is not edited.

## Swap list

Only files that reference `--ember-bright` and are mounted. `src/styles/global.css` is the token edit above, not a second row. `src/components/Ticker.astro` is unmounted and is left for a later pass.

| Component | File | Imports | Change | Source |
| --- | --- | --- | --- | --- |
| Hero | `src/components/Hero.astro` | 1 | Plus stroke from `--ember-bright` to `--ember` | no strong match |
| Footer | `src/components/Footer.astro` | 1 | Wordmark emphasis and plus stroke from `--ember-bright` to `--ember` | no strong match |
| FieldTerminal | `src/components/FieldTerminal.astro` | 1 | Blip fill and pulse label from `--ember-bright` to `--olive` | no strong match |
