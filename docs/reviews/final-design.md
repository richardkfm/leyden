# Final design review: all screens, Phase 1 to 4

Date: 2026-12-03

I compared the built app at HEAD `64d2229` (`npm run build`, then `node build` on port 4393 with `NODE_ENV=test` and a throwaway database `design`, all stopped and dropped afterwards) with `docs/prototype/leyden-prototype.dc.html`. Line numbers below refer to HEAD. While I worked, another agent had uncommitted changes in the working tree; two of them already address issues 1 and 2 (noted in the table).

## What was checked

- Chromium (Playwright) at desktop 1360x900 and on the Pixel 7 profile (412x839), deviceScaleFactor 1, `reducedMotion: 'reduce'`.
- Screens: `/`, `/?country=276`, `/companies`, `/companies/VWS`, `/companies/ICLN`, `/portfolio` empty, with the demo and signed in, `/account` signed out, signed in (private) and public, the two sign-in steps ("check your inbox" and "Confirm sign-in"), `/ranking` signed out and signed in. To fill the ranking I made five seeded public accounts (two with a hidden mix, one with a 23-character handle), plus the two signed-in review users.
- On every screen: horizontal overflow (`scrollWidth` against `clientWidth`, plus any element past the right edge), every interactive element under 44px, WCAG text contrast from computed colours, and the focus style of every element reached with Tab (up to 60 stops on the main pages). Computed font size of inputs on the phone. Console errors.
- Header nav on the phone: layout, tap sizes, anchor jumps (`/#pace`).

## Screenshots

All are in [final/](final/), full page unless marked. They are JPEG at quality 70, because full-page PNGs of 33 screens would be well over 4 MB (the total is 3.7 MB).

| View | Desktop | Pixel 7 |
| --- | --- | --- |
| Home (hero, pace, mix, sources) | [desktop-home](final/desktop-home.jpg) | [pixel7-home](final/pixel7-home.jpg) |
| Header, first screen | [desktop-header](final/desktop-header.jpg) | [pixel7-header](final/pixel7-header.jpg) |
| `/?country=276`, first screen | [desktop-home-country276](final/desktop-home-country276.jpg) | [pixel7-home-country276](final/pixel7-home-country276.jpg) |
| /companies | [desktop-companies](final/desktop-companies.jpg) | [pixel7-companies](final/pixel7-companies.jpg) |
| /companies/VWS | [desktop-companies-VWS](final/desktop-companies-VWS.jpg) | [pixel7-companies-VWS](final/pixel7-companies-VWS.jpg) |
| /companies/ICLN | [desktop-companies-ICLN](final/desktop-companies-ICLN.jpg) | [pixel7-companies-ICLN](final/pixel7-companies-ICLN.jpg) |
| /portfolio, empty | [desktop-portfolio-empty](final/desktop-portfolio-empty.jpg) | [pixel7-portfolio-empty](final/pixel7-portfolio-empty.jpg) |
| /portfolio, demo | [desktop-portfolio-demo](final/desktop-portfolio-demo.jpg) | [pixel7-portfolio-demo](final/pixel7-portfolio-demo.jpg) |
| /portfolio, signed in | [desktop-portfolio-signedin](final/desktop-portfolio-signedin.jpg) | [pixel7-portfolio-signedin](final/pixel7-portfolio-signedin.jpg) |
| /account, signed out | [desktop-account-signedout](final/desktop-account-signedout.jpg) | [pixel7-account-signedout](final/pixel7-account-signedout.jpg) |
| Sign-in link sent | [desktop-signin-sent](final/desktop-signin-sent.jpg) | [pixel7-signin-sent](final/pixel7-signin-sent.jpg) |
| Confirm sign-in | [desktop-signin-confirm](final/desktop-signin-confirm.jpg) | [pixel7-signin-confirm](final/pixel7-signin-confirm.jpg) |
| /account, signed in, private | [desktop-account-signedin](final/desktop-account-signedin.jpg) | [pixel7-account-signedin](final/pixel7-account-signedin.jpg) |
| /account, public | [desktop-account-public](final/desktop-account-public.jpg) | [pixel7-account-public](final/pixel7-account-public.jpg) |
| /ranking, signed out | [desktop-ranking-signedout](final/desktop-ranking-signedout.jpg) | [pixel7-ranking-signedout](final/pixel7-ranking-signedout.jpg) |
| /ranking, signed in and ranked | [desktop-ranking](final/desktop-ranking.jpg) | [pixel7-ranking](final/pixel7-ranking.jpg) |
| Focus on an input (first screen) | | [pixel7-focus-name](final/pixel7-focus-name.jpg) |

## What holds up

- **No horizontal scroll** on any of the 33 screens: `scrollWidth` is 1360 and 412, and nothing sticks out past the right edge.
- **No console errors** on either profile.
- **Text contrast:** no text fails WCAG AA on either profile. Muted text #5A5A5A on paper is 6.6:1, and the night text in the hero passes too.
- **Touch targets:** every button, select, nav link, chip, stepper, range button and watchlist row is at least 44px tall. The things under 44px are inline text links inside sentences, the footnote numbers (24px tap areas now, from `::after`), scatter circles (backed up by the watchlist), the 20px checkboxes (their labels are 44px tall, so they are fine), and the header handle link (issue 5).
- **Focus outlines:** every Tab stop shows a 2px orange outline, or for scatter circles an orange stroke. Nothing loses focus visibility. Issue 3 is about the contrast of that outline on paper.
- **Header nav on phones works.** All seven links stay visible in two centred rows (World, Your Portfolio, Pace, Ranking / Supply and Demand, Companies, Sources). Each is 44px tall and links are at least 28px apart. The current page is underlined (Ranking, Companies, Your Portfolio). `/#pace` lands with the section at the top. No hamburger is needed.
- **Phase 4 matches the rest in the main points.** Same shell, header and footer. Newsreader h1/h2, Libre Franklin text, 11px/700 kickers, `.meta` 13px muted, `.btn` 44px with dark and light variants, ink-bordered 44px inputs, rust for errors and the destructive button, 1px ink section rules. The ranking table copies the prototype's grid (36px / 1fr / 1.4fr / 96px), 11px uppercase header, 16px serif names, 12px mix bars, the rust "You" line on a #A9BED1 histogram, and the same legend. The prototype's sign-in panel (heading, email field, black "Email me a sign-in link" button, "No password…" note) and visibility panel (Private/Public toggle, "Show my mix by area", "Never shown to anyone…") come over with the same copy. MockBadge and Disclaimer are present on /ranking.

## Open issues

Ranked by severity, then by reach.

| # | Severity | Screen | What is wrong or differs from the prototype | Where | Suggested fix |
| --- | --- | --- | --- | --- | --- |
| 1 | Must fix | /portfolio, signed in | When signed in, the lede still says "Everything stays in this browser: nothing you enter is sent to Leyden's server.", while the line under Holdings says "Changes are saved to your account." This is a false privacy statement. See [pixel7-portfolio-signedin](final/pixel7-portfolio-signedin.jpg). | `src/routes/portfolio/+page.svelte:143-144` | Choose the sentence by `data.user`, e.g. "Signed in, your portfolio is saved to your account, readable only by you." *Already changed in the uncommitted working tree; commit it and add a Playwright check for the signed-in copy.* |
| 2 | Must fix | /ranking | The histogram and the W per €1k values have no `SourceNote`. The page says the values "use the market data shown on company pages" but gives no numbered source. CLAUDE.md requires every chart to show its source. | `src/routes/ranking/+page.svelte:39-42`, `:67-82` | Add a `SourceNote` under the legend that names the companies list and the market-data provider, as on /companies ("Sources: Leyden [6]; generated mock market data, not real [8]"). *A `SourceNote` import is already in the uncommitted tree; check that it renders.* |
| 3 | Should fix | All light pages | The focus outline is #F59B5B on paper #FBFAF7, only **2.1:1**. WCAG 1.4.11 asks for 3:1 for focus indicators. It looks right on the dark hero, but on the account form, the ranking and the portfolio it is faint ([pixel7-focus-name](final/pixel7-focus-name.jpg)). | `src/app.css:90-93` | Use navy (`--navy`, 12:1) or ink by default and keep the orange inside the hero: `:focus-visible { outline: 2px solid var(--navy) }` plus `#map :focus-visible { outline-color: var(--accent) }`. The scatter's focus stroke (`Scatter.svelte:57`) can stay orange or switch to navy to match. |
| 4 | Should fix | /account, sign-in form (phone) | The email and public-name inputs are 14px. iOS Safari zooms the page when a field under 16px gets focus. The rest of the app made its fields 16px (Phase 1, issue 4). | `src/lib/components/SignInForm.svelte:30`, `src/routes/account/+page.svelte:186` | `font: 16px var(--sans)`. Or put one shared input rule in `app.css` so the account, portfolio and companies fields can't drift apart. |
| 5 | Should fix | Header, signed in | The handle link ("member_1va8nb") is 96x18px. The form around it is 44px tall, but only the 18px text navigates, so on a phone it is easy to hit "Sign out" or nothing instead. | `src/routes/+layout.svelte:39`, `.acct a` at `:94-97` | `.acct a { display: inline-flex; align-items: center; min-height: 44px }`, like the Sign out button at `:98-105`. |
| 6 | Should fix | /account | Section rules and content stop at 640px (`max-width` on `section`), while the header rules, the footer hairline and every other page's rules run the full 1152px. On desktop the page looks like a narrow column with half-length rules ([desktop-account-signedin](final/desktop-account-signedin.jpg)). | `src/routes/account/+page.svelte:159-167` | Keep the rules full width and cap only the content: move `max-width: 640px` to an inner wrapper, or to `section > *`. Or follow the prototype's `#community`: two columns (visibility and name on the left; saved portfolio and delete on the right). |
| 7 | Should fix | /ranking, signed out | A signed-out visitor sees the table with no way to join. The prototype puts "Sign in to save your portfolio across devices and to join the ranking." and a black Sign in button next to the ranking. | `src/routes/ranking/+page.svelte:47-59` (the `{#if data.viewer}` block has no `else`) | Add `{:else}` with that sentence and a `.btn.dark` link to `/account`. |
| 8 | Should fix | Home, `#sources` | The Sources section has no 3px top rule, unlike Pace and Mix. The battery note runs straight into "Sources and methods" with only 48px of white space between them ([desktop-home](final/desktop-home.jpg)). The prototype gives `#sources` the same 3px rule as every other section. | `src/routes/+page.svelte:172`, `#sources` at `:395-401` | Add `class="rule"` with `border-top-width: 3px` and `padding: 20px 0 0`, like `#pace`/`#mix`. Keep the 760px measure on the inner text, not on the section, so the rule spans the page. |
| 9 | Should fix | /account | Visibility and mix save in different ways. Private/Public saves when pressed, but the mix checkbox needs its own "Save" button. The checkbox is also shown while private, where it does nothing. The prototype shows the public name and mix fields only when Public is on. | `src/routes/account/+page.svelte:73-80` | Show the mix form only when `a.isPublic`. Without JS, keep the Save button, but label it "Save mix setting" so it doesn't read as saving the whole panel. Or submit on change, with the button inside `<noscript>`. |
| 10 | Minor | /account, /ranking, sign-in pages | The page head sits 8px lower than on /companies and /portfolio: the kicker is at y=232 against 224, because these pages use `padding: 28px` where the others use the 20px section padding. h1 sizes also differ: ranking 36px (`clamp(26px, 3.2vw, 36px)`), account and sign-in 38px, companies 38px, portfolio 40px. | `src/routes/account/+page.svelte:143`, `src/routes/ranking/+page.svelte:117` and `:130`, `src/routes/auth/request/+page.svelte:31`, `src/routes/auth/verify/+page.svelte:34`, `src/routes/ranking/+error.svelte` | Use `padding-top: 20px` everywhere, and the same `clamp(28px, 3.4vw, 38px)` h1 on ranking. A shared `.page`/`.page-head` class in `app.css` would remove the five copies. |
| 11 | Minor | /account | Only "Your visibility" has a kicker; "Public name", "Saved portfolio" and "Delete account" are bare h2s. The prototype pairs a kicker with each panel heading. | `src/routes/account/+page.svelte:93-128` | Either drop the visibility kicker, so the h2 carries it, or add kickers to all four sections. |
| 12 | Minor | /ranking | The "mix kept private" bar is #DAD6CC, 1.4:1 against paper. It reads as beige, not "gray" as the legend says, and is barely visible on some screens. | `src/lib/area-style.ts:20` | Use a mid grey around #B5B1A8 (about 2:1), or diagonal hatching, which also tells it apart from a real bar without relying on colour. |
| 13 | Minor | Header on phone | The header takes 246px of the 839px Pixel 7 screen (29%) before any content. The strip wraps to three lines when signed in (date / tagline / handle · Sign out). | `src/routes/+layout.svelte:33-45`, `.strip` at `:77-85` | Under 480px, hide the date or shorten the tagline to "Informational only", so the strip fits on one or two lines. The nav itself is fine. |
| 14 | Minor | "Check your inbox" | "Use another address" is a 125x16px link that stands alone on its line, so the exception for links inside a sentence does not cover it. | `src/routes/auth/request/+page.svelte:20` | `display: inline-flex; align-items: center; min-height: 44px` on that link. |
| 15 | Minor | Header on /account | When signed out on /account, the "Sign in" link in the strip is not marked as the current page, while the nav marks Ranking, Companies and so on. | `src/routes/+layout.svelte:43` | Add `aria-current={current(resolve('/account'))}` and the same underline offset style. |

## Intentional differences (no change needed)

- The prototype's single long page is split into routes: /portfolio, /companies, /ranking and /account, with the nav linking to them. The visibility panel lives on /account rather than next to the ranking, and the ranking is not on the home page.
- Sign-in is a full page (`/account`, then "Confirm sign-in") instead of a panel that drops down in the header, with a button press to confirm. The prototype's "Prototype: open the link" step is replaced by the real email.
- Ranking rows are not links and there is no public profile page yet. The histogram is HTML/SVG with HTML tick labels, stretched to full width (`preserveAspectRatio="none"`); bars and the You line look the same.
- Account adds "Sign out everywhere", "Change name", "Save my portfolio to my account", "Remove saved portfolio" and "Delete account". These are additions, and their styling is consistent.

Open issues: 15 (2 must fix, 7 should fix, 6 minor).
