# Leyden

Where the world builds renewable power and battery storage, how far it is from
11.2 TW by 2030, and which listed companies and funds do the building.
Informational only: no investment advice.

## Run it

```sh
docker compose up        # http://localhost:3000
```

Development: `npm install`, then `npm run dev`. See [CLAUDE.md](CLAUDE.md) for
architecture, commands and the roadmap.

## Data

Country figures come from IRENA and Ember and live in [`data/`](data/), each row
with its source. Refresh them with `npm run fetch-data`.

## Licence

GNU Affero General Public License v3.0 or later. See [LICENSE](LICENSE).
