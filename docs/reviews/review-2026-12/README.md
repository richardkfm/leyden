# Review, December 2026

Date: 2026-12-05. Five reviewers worked in parallel on `fdc61ad`. Each built and ran
the app against its own Postgres database, on desktop (1360x900) and Pixel 7.

| Report | Reviewer | Findings |
| --- | --- | --- |
| [design.md](design.md) | design, compared with the prototype and the design rules | 17 (1 high, 7 medium, 9 low) |
| [usability.md](usability.md) | tasks end to end, keyboard, screen reader, error paths | 21 (2 high, 9 medium, 10 low) |
| [investor.md](investor.md) | usefulness for an eco-conscious stock picker | 15 (5 high, 7 medium, 3 low) |
| [bugs.md](bugs.md) | correctness, security, privacy | 10 (1 high, 4 medium, 5 low) |
| [clean-code.md](clean-code.md) | architecture rules, duplication, dead code, tests | 18 (4 medium–high value, the rest small) |

Checks at the start: lint clean, 396 unit tests pass, end-to-end 327 passed, 10 skipped and
1 flaky failure (globe tooltip, B-9).

## Grouped by theme

The same problem was often found by several reviewers. Each theme lists the IDs that cover it.

### 1. Clear fixes: no owner decision needed

- **Sign-in and the browser portfolio.** These are B-1 (high, privacy), U-1 (high), U-4, U-5, U-6, U-16, B-7 and B-8.
  - A victim can be signed into an attacker's account by a link the attacker requested, and the victim's browser portfolio then leaks into that account.
  - A second browser's portfolio is hidden after sign-in.
  - Settings forms lose their input.
  - The email field is cleared after an error.
  - Sign-out fails with the database down.
  - The rate limit counts links that were never sent.
- **Losing data in the portfolio editor.** U-2 (import replaces everything, no undo), U-3, U-10 and U-7.
- **Accessibility.** D-1 (contrast in the dark hero), U-9, U-11 and U-14.
- **Layout and empty states.**
  - D-2: no styled 404 page.
  - D-3 and I-13: "Source: ." with nothing after it.
  - D-6 and U-8: an empty portfolio on the phone.
  - D-7: "No data" is louder than real figures.
  - D-4 and D-5: the hero and the sidebar run too tall.
  - D-8 to D-17.
- **Number formatting.** D-11, U-19 and C-15 (MW under 1 GW); D-12 (market value currency); B-10 (legend low end).
- **Broker import matching.** B-4 (wrong company for "Enel Chile", "BYD Electronic" and similar) and U-21.
- **Look-through coverage.** B-5 and I-1. Holdings with a price but no market value count as "looked through" but add 0 W. With a real provider they are labelled "Not in Leyden's list" and drop out of the transition share.
- **Operations.**
  - B-2: `PORT` in compose does not move `ORIGIN`.
  - B-3 and B-6: Alpha Vantage budget starvation and refresh ages.
  - The investor review notes that a missing API key gives 500s.
  - C-4: the fetch scripts write partial CSVs on HTTP errors.
- **Clean code.** C-1 to C-18. The main ones:
  - C-2: the "built" metric rule appears twice.
  - C-3: `/account` reads `localStorage` more strictly than `/portfolio`.
  - C-6: there is no `domain/horizon.ts`.
  - C-5: the formatting helpers are scattered.
  - Dead code.
  - CLAUDE.md drift.
- **Globe.** B-9: the tooltip goes stale after the globe turns, which is the flaky end-to-end test.

### 2. Need the owner's decision

These touch items marked (open) in CLAUDE.md, or the "no recommendations" constraint.

- **Owned capacity and makers' shipments added together.** I-3, I-11, I-14 and U-17, (open). The investor review suggests showing the two as separate figures and ranking on owned capacity only.
- **Exchanges Alpha Vantage does not cover.** I-2, (open). Vestas, Ørsted, Iberdrola, BYD and Prysmian are always 0 W. The wording can be fixed now; getting market values another way is the owner's call.
- **UCITS ETFs and ISIN matching.** I-6, (open: UCITS). Matching on ISIN is a clear improvement; reading a UCITS ETF as the US ICLN is not.
- **Wording that may read as advice.**
  - I-8: "Consensus: **Buy**" in bold green.
  - I-9: an unsourced default target mix called "your own target".
  - U-7: NextEra is preselected in the add form.
- **Region split.** I-7: equal split across a company's countries, or weighted by `company-countries.csv`.
- **Company groups.** I-10: one group per company; fossil capacity mentioned in some role texts but not others.

### 3. Larger ideas (investor review)

- Watts per holding, with the reason for a zero (I-4).
- A methods section with a worked example (I-5).
- An impact-per-euro figure on company pages (I-11).
- A "what changed since your last visit" view, computed in the browser.
- A globe overlay showing where the user's companies build.
