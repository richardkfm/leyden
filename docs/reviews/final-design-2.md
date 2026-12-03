# Final design review, round 2

Date: 2026-12-03

I checked HEAD `9f16976` against the first-round report ([final-design.md](final-design.md)) and the prototype. I built a clean copy (`git archive 9f16976`, `npm ci`, `npm run build`) and ran it with `node build` on port 4397, with `NODE_ENV=test` and a throwaway database `design2`. Afterwards I stopped the server and dropped the database. Line numbers refer to `9f16976`.

## What was checked

- Chromium (Playwright) at 1360x900 and on the Pixel 7 profile (412x839), deviceScaleFactor 1, `reducedMotion: 'reduce'`.
- Screens: `/`, `/?country=276`, `/companies`, `/companies/VWS`, `/companies/ICLN`, `/portfolio` empty, with the demo and signed in, `/account` signed out, "check your inbox", "Confirm sign-in", signed in (private) and public, `/ranking` signed out and signed in. I signed in through the form and the `/auth/test-link` hook, then pressed "Sign in to Leyden".
- On every screen I checked:
  - Horizontal overflow: `scrollWidth` against `clientWidth`, and any element past the right edge.
  - Interactive elements under 44px.
  - WCAG text contrast, from computed colours against the nearest opaque background.
  - Overlapping text boxes.
  - Console errors.
  - On 11 screens per profile, up to 50 Tab stops, with each outline's colour and its contrast against the background.
- Measured: the kicker position and h1 size on each page head, header height, the size of the handle link and "Use another address", input font sizes, the colour of the "No data yet" layers, and the demo banner's colours and height.

## Screenshots

All are in [final-2/](final-2/): JPEG at quality 70, 32 files, 3.9 MB in total. They are full page, except `home-country276`, `home-first`, `signin-*`, `account-signedout` and `pixel7-header-signedin`, which show the first screen.

| View | Desktop | Pixel 7 |
| --- | --- | --- |
| Home | [desktop-home](final-2/desktop-home.jpg) | [pixel7-home](final-2/pixel7-home.jpg), [first screen](final-2/pixel7-home-first.jpg) |
| `/?country=276` | [desktop-home-country276](final-2/desktop-home-country276.jpg) | [pixel7-home-country276](final-2/pixel7-home-country276.jpg) |
| /companies | [desktop-companies](final-2/desktop-companies.jpg) | [pixel7-companies](final-2/pixel7-companies.jpg) |
| /companies/VWS | [desktop-companies-VWS](final-2/desktop-companies-VWS.jpg) | [pixel7-companies-VWS](final-2/pixel7-companies-VWS.jpg) |
| /companies/ICLN | [desktop-companies-ICLN](final-2/desktop-companies-ICLN.jpg) | [pixel7-companies-ICLN](final-2/pixel7-companies-ICLN.jpg) |
| /portfolio, empty | [desktop-portfolio-empty](final-2/desktop-portfolio-empty.jpg) | [pixel7-portfolio-empty](final-2/pixel7-portfolio-empty.jpg) |
| /portfolio, demo | [desktop-portfolio-demo](final-2/desktop-portfolio-demo.jpg) | [pixel7-portfolio-demo](final-2/pixel7-portfolio-demo.jpg) |
| /portfolio, signed in | [desktop-portfolio-signedin](final-2/desktop-portfolio-signedin.jpg) | [pixel7-portfolio-signedin](final-2/pixel7-portfolio-signedin.jpg) |
| /account, signed out | [desktop-account-signedout](final-2/desktop-account-signedout.jpg) | [pixel7-account-signedout](final-2/pixel7-account-signedout.jpg) |
| Check your inbox | [desktop-signin-sent](final-2/desktop-signin-sent.jpg) | [pixel7-signin-sent](final-2/pixel7-signin-sent.jpg) |
| Confirm sign-in | [desktop-signin-confirm](final-2/desktop-signin-confirm.jpg) | [pixel7-signin-confirm](final-2/pixel7-signin-confirm.jpg) |
| /account, signed in (private) | [desktop-account-signedin](final-2/desktop-account-signedin.jpg) | [pixel7-account-signedin](final-2/pixel7-account-signedin.jpg), [header](final-2/pixel7-header-signedin.jpg) |
| /account, public | [desktop-account-public](final-2/desktop-account-public.jpg) | [pixel7-account-public](final-2/pixel7-account-public.jpg) |
| /ranking, signed out | [desktop-ranking-signedout](final-2/desktop-ranking-signedout.jpg) | [pixel7-ranking-signedout](final-2/pixel7-ranking-signedout.jpg) |
| /ranking, signed in | [desktop-ranking-signedin](final-2/desktop-ranking-signedin.jpg) | [pixel7-ranking-signedin](final-2/pixel7-ranking-signedin.jpg) |

## First-round issues

All 15 are fixed.

| # | Issue | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Signed-in portfolio lede said nothing is sent to the server | Fixed | Signed in, it now reads "Signed in, your portfolio is saved to your account, readable only by you." The home bridge line switches the same way. |
| 2 | No `SourceNote` on the ranking | Fixed | "Built watts per €1,000 of each public portfolio. Sources: Leyden [6]; generated mock market data, not real [8]." sits under the histogram. |
| 3 | Orange focus ring 2.1:1 on paper | Fixed | 389 Tab stops on light pages show a 2px navy outline (12.6:1, 13.2:1 on white). The 34 stops in the hero show orange on #0E1621 (8.4:1). Scatter circles use a 3px stroke. |
| 4 | 14px sign-in and account inputs | Fixed | Email and Name inputs compute to 16px on both profiles. |
| 5 | Header handle link 18px tall | Fixed | 103x44 on desktop, 99x44 on Pixel 7. |
| 6 | /account rules stopped at 640px | Fixed | The sections are 1152px wide, so the rules span the page. The text keeps its measure. |
| 7 | No way to join from the signed-out ranking | Fixed | "Sign in to join the ranking." with a black Sign in button. |
| 8 | Home `#sources` had no 3px rule | Fixed | The 3px rule is there, as on Pace and Mix. |
| 9 | Mix checkbox saved separately and showed while private | Fixed | It shows only when Public is on, and it saves on change. There is no stray Save button. |
| 10 | Page heads at different heights and h1 sizes | Fixed | Kicker at y=224 and h1 38px on /companies, /portfolio, /account and /ranking (212 and 28px on the phone). |
| 11 | Only one account section had a kicker | Fixed | Your visibility, Your name, Your portfolio and Your data each have one. |
| 12 | Private-mix bar beige (1.4:1) | Fixed | `#ABABAB` reads as grey and has its own legend key, "Mix kept private". |
| 13 | Phone header 246px, three-line strip | Fixed | 192px. The strip is one line ("Informational only", plus Sign in, or the handle and Sign out). |
| 14 | "Use another address" 16px tall | Fixed | A 157x44 outlined button. |
| 15 | Strip "Sign in" not marked current on /account | Fixed | `aria-current="page"` and underlined, both for "Sign in" and for the handle. |

## The latest changes

- **Demo banner (MockBanner):** clear but not overbearing. It is one 35px strip on desktop and four lines (91px) on the phone. Ink on #F6EBE3 with a rust left rule and a rust "Demo market data:" label (5.6:1). It sits right under the page head on /companies, the company pages and /ranking. On /portfolio it sits in the results column under the kW figure, the number it qualifies. It is quieter than the disclaimer and still the first thing read after the title. No change needed.
- **Neutral projection labels:** the long forms read well ("Analyst target ≥15% above price", "2030 projection ≥60%", "Neither"), and the definition sits next to their first use. The phone short forms drop the "≥" (issue A).
- **Muted "No data yet" layers:** they come last, with dashed borders and #9FB0C2 text on the night background (about 8:1). They are clearly secondary and stay 44px tall. On the phone they take two extra rows (issue G).
- **Home-to-portfolio line:** "How much of this do you own? Enter a portfolio. Signed out, nothing leaves your browser." It sits between Pace and Supply and demand in the serif, and the second sentence switches when signed in. Good.
- **Fund coverage text:** "Looked through: 36% of ICLN's weight; the rest is not counted." It is clear on the fund page and in the portfolio. The area and region bars right below it are a different base (issue E).
- **"Not in Leyden's list" badges:** desktop "Not in Leyden's list: counted as 0 W", phone "Not in list: 0 W". There is a note under the holdings and a matching legend row ("Counted as 0 W: not looked through"). Clear.
- **Target-mix wording:** "Your mix against your own target", "Now 18% · 7 pts under, €625 below your own target". This is neutral, by area, with no instruction. The base of the euro amounts is not stated (issue F).
- **Compact phone header:** see issue 13 above. The two nav rows are unchanged and fine.
- **Focus rings, touch targets, horizontal scroll, contrast:** no overflow on any of the 32 screens (`scrollWidth` 1360 and 412). No console errors. No text below AA. Every Tab stop is visible. The only control under 44px that is not an inline text link is the "1Y" range button (issue H). The scatter circles are under 44px as before, backed up by the watchlist.

## New open issues

Ranked by severity, then by reach.

| # | Severity | Screen | Problem | Where | Fix |
| --- | --- | --- | --- | --- | --- |
| A | Should fix | /companies watchlist and /portfolio holdings, phone | The short labels "Target +15%" and "2030 +60%" drop the "≥", so they read as the figure itself. NextEra shows "Target +15%" while its upside to the mean target is +37% (scatter), and the desktop label says "≥15%". A reader can take a threshold for a forecast. | `src/lib/domain/companies.ts:9` | `quick: 'Target ≥15%'`, `long: '2030 ≥60%'`. They are the same width. |
| B | Should fix | /ranking, signed in | Ties are ranked as if they were not. Two public accounts at 389 W show "rank 1 of 2, better than 0% of the other public portfolios" for one and rank 2 for the other. Everyone who saves the demo portfolio gets the same value, so ties will be common, and "better than 0%" for the leader reads wrong. | `src/routes/ranking/+page.server.ts:43-46`, `src/routes/ranking/+page.svelte:50-53` | Give equal values the same rank (rank = 1 + count with more watts) and say "tied with N" when others have the same value. Leave out "better than" when it is 0%. |
| C | Minor | /companies watchlist (both profiles) | When the projection badge does not fit after "NEE · Builders and owners", it wraps to its own line, which then starts with "·". Rows vary between two and three lines (7 of 18 rows on desktop, most on the phone), which breaks the even rhythm of the list. | `src/routes/companies/+page.svelte:99`, `.badge` at `:228` | Always put the badge on its own line (`display: block`) and drop the separator, so every row has the same three lines. Or hide the dot at the start of a line with a flex-wrap layout and `gap`. |
| D | Minor | /companies/ICLN (funds) | "Projection label: Neither" is set as a 24px serif figure next to the market value. Funds have no analyst targets (as /companies says), so the first test can never apply, and "Neither" on its own says little. | `src/routes/companies/[ticker]/+page.svelte:73` | For funds, add "(funds have no analyst targets)" under the value. Or show the label at the size of the meta text instead of as a figure. |
| E | Minor | /companies/ICLN | Just after "Looked through: 36% of ICLN's weight; the rest is not counted." come "By area" and "By region" bars that add up to 100%. They describe the whole fund, but read as if they split the 36%. | `src/routes/companies/[ticker]/+page.svelte:91-98` | Name the base: "By area, whole fund" and "By region, whole fund", or one meta line "Whole fund, from the market data provider." |
| F | Minor | /portfolio, target mix | Shares and euro amounts ("€625 below your own target") are of the part in listed companies and funds (61%, about €9,330 in the demo), not of the €15,300 entered. The panel does not say this, so the amounts look wrong if checked against the total. | `src/lib/components/portfolio/TargetMixPanel.svelte:40-42` | Add the base to the intro: "Shares and amounts are of the €9,330 in listed companies and funds." Use the transition amount, formatted. |
| G | Minor | Home hero, phone | With the muted layers last, the switcher takes three rows (Built, Added, Demand / Planned, Batteries / Gap), about 150px. The globe moves further below the first screen ([pixel7-home-first](final-2/pixel7-home-first.jpg)). | `src/routes/+page.svelte:108-119`, `.nd` at `:325` | Under 480px, let the three muted buttons share one row: shorten the tag to "No data", or show it only as the dashed style plus a single "No data yet: Planned, Batteries, Gap" note under the row. |
| H | Minor | /companies/VWS, /companies/ICLN | The "1Y" range button is 42x44px, under the 44px minimum (1M, 6M and 5Y are wide enough). | `src/routes/companies/[ticker]/+page.svelte:197-200` | `.ranges .btn { min-width: 44px }`. |
| I | Minor | /portfolio, desktop | In the 3-column layout, "Analyst target ≥15% above price · 13% of portfolio" wraps and leaves "portfolio" alone on the next line, on six of seven rows. | `src/routes/portfolio/+page.svelte:101`, holdings label markup in the same file | Keep "13% of portfolio" together (`white-space: nowrap` on that span), or use the short label in that column. |

Not counted as an issue: with `?country=276` the panel shows Germany and the globe outlines it, but the globe does not turn to it. Germany sits near the rim. The first-round screenshot shows the same, and I only tested with reduced motion. Check that the globe turns to the selected country when motion is allowed.

Open issues: 9 new (2 should fix, 7 minor). All 15 first-round issues are fixed. Nothing is a must fix.
