# Phase 1 design review: header and hero

Date: 2026-12-03

Compared the built app (`npm run build`, `node build`) with `docs/prototype/leyden-prototype.dc.html` (`<header>`, `<section id="map">`, `draw()` and `renderVals()` in the script).

## What was checked

- Rendered in Chromium (Playwright), deviceScaleFactor 1, `reducedMotion: 'reduce'`, at desktop 1360x900 and the Pixel 7 device profile (412 px wide).
- Computed styles and box sizes of the header strip, title, nav, kicker, h1, lede, layer buttons, legend, panel rows, country select and globe canvas.
- Clicked each of the six layer buttons on desktop and checked the pressed state, legend text and ramp, source note, and globe pixels.
- Globe drawing code (`Globe.svelte`) against the prototype `draw()`: halo, ocean gradient, graticule, borders, selection outline, rim, radius (0.94 of half width), start rotation and spin direction.
- Phone use: horizontal overflow, touch target sizes, text sizes, panel row widths.
- No console errors. All six font faces (Libre Franklin 400/600/700, Newsreader 400/600/700) loaded.

## Screenshots

| View | File |
| --- | --- |
| Desktop, full page | [phase-1/desktop-full.png](phase-1/desktop-full.png) |
| Desktop, hero | [phase-1/desktop-hero.png](phase-1/desktop-hero.png) |
| Desktop, hero per layer | [built](phase-1/desktop-layer-built.png), [added](phase-1/desktop-layer-added.png), [planned](phase-1/desktop-layer-planned.png), [batteries](phase-1/desktop-layer-batteries.png), [demand](phase-1/desktop-layer-demand.png), [gap](phase-1/desktop-layer-gap.png) |
| Pixel 7, full page | [phase-1/pixel7-full.png](phase-1/pixel7-full.png) |
| Pixel 7, hero | [phase-1/pixel7-hero.png](phase-1/pixel7-hero.png) |

## What matches

- Header: 12px muted strip, Newsreader 700 title at clamp(38px, 6vw, 60px), centred 13px/600 nav with rule and 3px double bottom border. Nav links are 44px tall.
- Hero: #0E1621 background, #F4F1EA text, full-bleed with `max(24px, 50vw - 600px)` side padding, 40/36px vertical padding, 32/48px gaps.
- Kicker 11px/700 uppercase #F59B5B. H1 Newsreader 600, 50px on desktop and 32px on phone, line-height 1.06, -0.015em. Lede Newsreader 19px #C9D2DC.
- Layer buttons: 13px/600 Libre Franklin, 10px 14px padding, 44px tall, 3px radius. Active button is #F4F1EA on #0E1621. Inactive buttons are transparent with a #5B7189 border. `aria-pressed` is set.
- Legend: 13px/600 description, 10px ramp with lens lo-to-hi colours, low and high labels. Ramp and labels change with every layer. Layers without data show an explanation in place of the ramp (intentional).
- Panel: 28px Newsreader country name, rows on a 96px / 1fr / value grid, 13px text, 8px bars on #22344A filled with each lens's high colour.
- Layout: two columns on desktop (copy 525px, globe 627px, flex 1 / 1.25). Stacked on the phone, with the globe 364px square under the panel, as in the prototype.
- Globe: the code matches the prototype's `draw()` for halo (0.9R to 1.07R, rgba(110,170,240,.35)), ocean radial gradient #1B3350 to #0F1D2E, graticule stroke rgba(255,255,255,.07) at 0.6px, borders #0E1621 at 0.5px, white 1.6px outline on the selected and hovered country, and the rgba(150,200,255,.35) rim. Start view is [70, 18] and the globe spins in the same direction.
- Phone: no horizontal overflow (scrollWidth 412 = viewport). Buttons and select are 44px tall. Rows are 19px tall with 10px gaps, so they are not cramped. The smallest text is 11px (kicker).

## Differences

| # | Severity | What I see | What the prototype does | Where to change |
| --- | --- | --- | --- | --- |
| 1 | Must fix | With reduced motion, clicking a layer button changes the legend and the pressed state, but the globe keeps the previous layer's colours. Built, Demand and Gap screenshots show the same blue globe. A sampled pixel on China stays `108,151,192` across Built, Demand and Gap. It updates only when the pointer next moves over the globe. With motion on, it recolours on the next animation frame. Cause: `fillFor` is a `$derived` arrow function that reads `lensKey` and `dom` only when called, so the derived never changes, `Globe`'s redraw `$effect` never reruns, and the canvas is redrawn only by rotation or hover. | The prototype redraws on every frame, so a layer change is always visible. | `src/routes/+page.svelte:19-22`: use `$derived.by(() => { const L = lens, [a, b] = dom; return (id) => ... })` so the function changes with the layer. Alternatively, mark the canvas dirty when the layer changes in `src/lib/components/Globe.svelte:33-39`. |
| 2 | Should fix | The h1 footnote links "1" and "3" are about 6-8px wide and 15px tall, separated only by a comma, so they are hard to tap on a phone. | The prototype has no footnote links in the h1. | `src/routes/+page.svelte:71-72` and the `h1 sup` rule at `:236-242`. Give each `sup a` padding, for example `padding: 6px 4px` with a negative margin or `display: inline-block; min-width: 24px; min-height: 24px`, so the tap area is at least 24px without changing the layout. |
| 3 | Should fix | The legend low end on Built and Added reads "0.100 GW". This is the 0.1 log clamp printed with three decimals. It looks like a precise figure, but it is really a floor. | The prototype shows the real minimum value. | `src/lib/domain/lenses.ts:44`: the domain floor is 0.1. `:52`: values under 1 get `toFixed(3)`. Show the clamped floor as "<0.1 GW" or "0.1 GW", or use the smallest positive value. |
| 4 | Should fix | The country `<select>` uses a 13px font. iOS Safari zooms the page when a form control under 16px gets focus, which then needs pinch-out on a phone. | The prototype has no select. Its form inputs elsewhere are 14px. | `src/routes/+page.svelte:289` (`select { font: 13px ... }`): use 16px, at least in the `max-width: 480px` media query at `:352-356`. |
| 5 | Should fix | The graticule is `geoGraticule10()`, a 10° grid, so it is three times denser than the prototype's. The lines are faint, but they make the ocean look busier. | Meridians every 30° (to ±80°) and parallels at ±30° and ±60°, plus the equator. | `src/lib/components/Globe.svelte:23`: use `geoGraticule().step([30, 30]).extent([[-180, -80], [180, 80.01]])()` or similar. |
| 6 | Intentional | The panel header has a country `<select>` where the prototype has the word "Selected". | "Selected" meta text. | None (added for keyboard and touch users). |
| 7 | Intentional | No "Listed companies active here" row, no asterisks or illustrative note. Missing values show "No data" in muted 400 weight. | Company chips, orange asterisks, illustrative footnote. | None (company data is Phase 2; values are sourced only). |
| 8 | Intentional | The value column is 128px (112px on phone) where the prototype's is 92px, and Demand reads "+4.8% a year" where the prototype says "%/yr". Bars are shorter as a result: 281px on desktop, 152px on phone. | 92px column, "%/yr". | None needed. Fits the longer unit text. |
| 9 | Intentional | The lede says "what is built and what was added last year" where the prototype says "what is planned, what is built and how far each country is from its goal". | Prototype lede. | None (Planned and Gap have no data yet). |
| 10 | Intentional | The header strip says "Open data. Informational only, not investment advice". There is no sign-in, and the nav has only World and Sources. | Mock-data note, sign-in, seven nav entries. | None (later phases). |
| 11 | Intentional | The canvas uses `touch-action: pan-y`, so vertical swipes scroll the page on phones. The prototype uses `none`. Tilt by vertical drag is lost on touch. | `touch-action: none`. | None. Better for page scrolling on phones. |
| 12 | Intentional | Planned, Batteries and Gap colour every country #2B3A4A, and the legend explains that there is no dataset. | Mock values. | None. |

Open issues at first check: 5

## Re-check

Date: 2026-12-03, on a fresh build that includes commit `8f2854e`. Server on port 4174, stopped afterwards. Same viewports, reduced motion and scripts as above. All screenshots in `phase-1/` were retaken and now show this build.

### Fixes

| # | Result | Evidence |
| --- | --- | --- |
| 1 | Fixed | With reduced motion, the pixel on China reads `108,151,192` (Built), `98,76,124` (Demand) and `43,58,74` (Gap, no-data colour). The canvas hash differs for Built, Added and Demand, and is the same for the three no-data layers, as expected. See [demand](phase-1/desktop-layer-demand.png). |
| 2 | Fixed, but it causes new issue R1 | The "1" and "3" links now measure 24x24px on desktop and phone. |
| 3 | Fixed | Ends are real values: Built "0.000 GW" to "2,258 GW", Added "-0.042 GW" to "440 GW", Demand "≤ -6.0% a year" to "≥ +12.8% a year". See R2 for formatting. |
| 4 | Fixed | The select computes to 16px and is 44px tall. |
| 5 | Fixed | `Globe.svelte:28` draws meridians every 30° (to ±80°) and parallels at 0, ±30 and ±60, as the prototype does. |

### Other changes checked

- Tooltip names come from the CSV, for example "Congo (DRC)" and "Viet Nam". Hovering at the right edge of the globe causes no horizontal overflow.
- Kosovo, N. Cyprus and Somaliland have no ISO code and are drawn in #2B3A4A. In the Demand view, Somaliland shows dark next to Somalia and Ethiopia. The selection handler ignores ids that have no data.
- Rotation pauses when the globe is off-screen. On the Pixel 7 the canvas starts below the fold at y=967, and the canvas hash stays the same over 800ms. After scrolling to it, the globe spins.
- Sources now carry licence links (IRENA, CC BY 4.0, public domain / ISC). The section wraps cleanly on the phone. See [pixel7-full](phase-1/pixel7-full.png).
- Still fine: no console errors, no horizontal overflow (scrollWidth 1360 / 412), 44px buttons, 8px bars on #22344A, and two columns on desktop, stacked on the phone.

### New differences

| # | Severity | What I see | What the prototype does | Where to change |
| --- | --- | --- | --- | --- |
| R1 | Must fix | On desktop at 1360px, the 24px inline-block footnote links no longer fit at the end of the h1's last line. "1 ," stays after "2030." and "3" wraps onto a fourth line by itself under the headline. The h1 grows from 159px to 212px, which pushes the lede, buttons and panel down by 53px. See [desktop-hero](phase-1/desktop-hero.png) and [demand](phase-1/desktop-layer-demand.png). The phone layout is unaffected. | A three-line headline with nothing after it. | `src/routes/+page.svelte:261-267` (`h1 sup a`). Keep the glyphs at their natural width and enlarge only the hit area. For example: `position: relative; padding: 0 2px;`, plus `h1 sup a::after { content: ''; position: absolute; inset: -6px -5px; }`. Also add `white-space: nowrap` to `h1 sup` at `:254` so "1, 3" stay together. |
| R2 | Should fix | The Built legend's low end reads "0.000 GW". This is the true minimum, a country with zero capacity, printed with three decimals. It reads as a measurement precision that zero doesn't need. | It shows the minimum value plainly. | `src/lib/domain/lenses.ts`, `formatValue` (GW branch): return "0 GW" when the value is exactly 0. |

Open issues: 2
