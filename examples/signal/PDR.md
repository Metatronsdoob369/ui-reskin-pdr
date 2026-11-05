# Re-skin PDR — Signal

Checkout: `signal` at `d0b7bd3151e8c15b12019aa8fe34be57fc353a89`. Framework: Next.js `16.2.6`. Styling: Tailwind CSS v4 (`^4`) with custom properties in `src/app/globals.css`. 3 components, cap 40, cap not applied. This file and `inventory.json` sit outside that repo.

Signal stays a paper instrument. The re-skin names the score colors, takes the green off the button hover, and points the error screen at the same tokens. Scores, routes, and copy stay. No catalog source replaces a component.

## Token changes

| Token | Before | After | Files |
| --- | --- | --- | --- |
| color | `--paper` `#f7f4ef`, `--ink` `#141414`, `--muted` `#5c5c5c`, `--line` `#d9d2c7`, `--accent` `#1f4d3a`. Utilities: `text-red-700` (3), `text-amber-700` (2), `text-emerald-700` (2), `bg-white` (10), top file `src/app/dashboard/[token]/page.tsx`. `src/app/global-error.tsx` repeats `#f7f4ef`, `#141414`, and `#5c5c5c` as literals. | Keep paper, ink, muted, and line. Add `--good`, `--warn`, and `--bad` for the emerald, amber, and red utilities, same hues. Add `--ink-raise` `#2a2a2a`. Button hover uses `--ink-raise` instead of `--accent`. `--accent` remains the score green. `bg-white` stays. | `src/app/globals.css` |
| type | `--font-sans` is `var(--font-plex-sans), ui-sans-serif, system-ui, sans-serif`. `--font-mono` is `var(--font-plex-mono), ui-monospace, monospace`. `src/app/layout.tsx` applies the two variables (IBM Plex Sans and IBM Plex Mono). The error screen sets a generic monospace stack. | Families stay. `src/app/global-error.tsx` uses `var(--font-mono)`. | `src/app/globals.css` |
| spacing | No spacing custom properties. Utilities include `px-6` (6, `src/app/page.tsx`) and `px-4` / `py-3` (40 each, `src/app/dashboard/[token]/page.tsx`). | Unchanged. | `src/app/page.tsx` |
| radius | none in inventory. No `rounded` utilities. | Unchanged. Corners stay square. | `src/app/globals.css` |
| motion | One `transition` class, on `src/app/register-form.tsx`. No `prefers-reduced-motion` token. | The button uses `transition-colors` for 150ms, which is the duration that bare `transition` already implies, limited to color. `src/app/globals.css` declares `prefers-reduced-motion` and sets transition duration near zero. | `src/app/globals.css` |

## Main screens

### `/` — `src/app/page.tsx`

Before: Paper background, ink text, `px-6` gutter. The form button is ink and hovers to `--accent`. The error line uses `text-red-700`. The button carries a bare `transition`.

After: Paper, ink, and the gutter stay. Hover is `--ink-raise`. The error uses `--bad`. The transition is color only. The page file itself is not edited; the form is.

### `/dashboard` — `src/app/dashboard/page.tsx`

Before: Redirects to `/`. No visual surface.

After: Still a redirect.

### `/dashboard/[token]` — `src/app/dashboard/[token]/page.tsx`

Before: Score text and the robots column use `text-emerald-700`, `text-amber-700`, and `text-red-700`. Cells use `px-4` and `py-3`. Panels are `bg-white` with square corners.

After: Those three utilities become `--good`, `--warn`, and `--bad`. Spacing, white panels, and square corners stay.

## Swap list

| Component | File | Imports | Change | Source |
| --- | --- | --- | --- | --- |
| RegisterForm | `src/app/register-form.tsx` | 1 | Error class `text-red-700` becomes the `--bad` token. Hover moves from `--accent` to `--ink-raise`. `transition` becomes `transition-colors`. | no strong match |
| Dashboard | `src/app/dashboard/[token]/page.tsx` | 0 | `scoreColor` and the robots cell stop returning `text-emerald-700`, `text-amber-700`, and `text-red-700`. | no strong match |
| GlobalError | `src/app/global-error.tsx` | 0 | Inline `#f7f4ef`, `#141414`, and `#5c5c5c` become `--paper`, `--ink`, and `--muted`. The generic monospace stack becomes `var(--font-mono)`. | no strong match |
