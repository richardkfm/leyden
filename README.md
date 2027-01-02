# Leyden

Where the world builds renewable power and battery storage, how far it is from
11.2 TW by 2030, and which listed companies and funds do the building.
Informational only: no investment advice.

## Screenshots

Captured from the running app (demo market data is generated and labelled as
such in the UI).

![The hero globe: world capacity built, with switchable views](docs/screenshots/globe.png)

| Scenario to 2030 | Companies | Portfolio look-through |
| --- | --- | --- |
| ![Scenario chart](docs/screenshots/pace.png) | ![Companies](docs/screenshots/companies.png) | ![Portfolio with demo holdings](docs/screenshots/portfolio.png) |

On a phone (390 px wide):

<img src="docs/screenshots/globe-phone.png" alt="Globe on a phone" width="240"> <img src="docs/screenshots/portfolio-phone.png" alt="Portfolio on a phone" width="240">

## Run it

```sh
docker compose up                                        # http://localhost:3000, with Postgres
docker compose -f compose.yaml -f compose.mail.yaml up   # also Mailpit at http://localhost:8025, to sign in locally
```

Accounts are optional and private by default: sign in with an email link, save
your portfolio, and choose whether you appear in the ranking (handle and watts
per EUR 1,000 only; amounts, holdings and email are never shown). For a real
server set `ORIGIN` (your public URL), `SMTP_URL`, `MAIL_FROM` and
`POSTGRES_PASSWORD` in `.env`; see [CLAUDE.md](CLAUDE.md#accounts-phase-4).

Behind a reverse proxy, also set `ADDRESS_HEADER=X-Forwarded-For` and
`XFF_DEPTH` (the number of proxies in front of the app; usually `1`), and keep
the app port reachable only through the proxy (e.g. `PORT=127.0.0.1:3000`).
Otherwise every visitor seems to come from the proxy's address and all share
one sign-in rate limit.

Market data is generated mock data by default. For real prices, market values
and analyst figures, set `MARKET_PROVIDER=alphavantage` and
`ALPHAVANTAGE_API_KEY` (a free key from alphavantage.co) in `.env`. The free
key allows 25 calls a day, so data fills in over the first day and then
refreshes daily; listings Alpha Vantage does not cover show "No data". Its free
terms are for personal, non-commercial use: check them before running a public
site. Company capacity comes from the companies' annual reports and fund
holdings from the issuers' files (`data/company-capacity.csv`, `data/fund-*.csv`);
figures not found in a primary document show "No data".

Portfolios can be imported from a broker's CSV of positions with their values,
or from Trade Republic's transaction export (in the app: profile, account
statements, Transaktionsexport). The file is read in the browser and never
uploaded.

Development: Node.js 22.21 or later (the data and seed scripts run TypeScript
directly, and `fetch-data` uses Node's built-in proxy support), then `npm install`
and `npm run dev`. See [CLAUDE.md](CLAUDE.md) for architecture, commands and
the roadmap.

## Data

Country figures come from IRENA and Ember and live in [`data/`](data/), each row
with its source. Refresh them with `npm run fetch-data`.

## Licence

GNU Affero General Public License v3.0 or later. See [LICENSE](LICENSE).
