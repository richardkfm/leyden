// Figures from data/*.csv, so specs check what the page shows against the data rather than against numbers that
// change with every data refresh.
import { readFileSync } from 'node:fs';
import { parseCsvObjects } from '../src/lib/domain/csv.ts';

export const rows = (file: string) => parseCsvObjects(readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8'));

function value(file: string, match: Record<string, string>): number {
	const r = rows(file).find((x) => Object.entries(match).every(([k, v]) => x[k] === v));
	if (!r) throw new Error(`data/${file}: no row for ${JSON.stringify(match)}`);
	return Number(r.value);
}

export const companyFigure = (ticker: string, metric: string) => value('company-capacity.csv', { ticker, metric });
export const countryFigure = (ticker: string, iso_num: string, metric: string) => value('company-countries.csv', { ticker, iso_num, metric });
export const worldFigure = (metric: string) => value('world.csv', { metric });

/** Share of a fund's weight in the companies Leyden lists (its area mix covers these only), 0..1. */
export function fundListedShare(fund: string): number {
	const groups = new Map(rows('companies.csv').map((c) => [c.ticker, c.group]));
	return rows('fund-holdings.csv').reduce((s, r) => s + (r.fund === fund && groups.has(r.ticker) && groups.get(r.ticker) !== 'fund' ? Number(r.weight_pct) / 100 : 0), 0);
}

/** Formatted figures join number and unit with a no-break space; specs compare them with ordinary spaces. */
export const plain = (s: string) => s.replace(/\u00a0/g, ' ');
