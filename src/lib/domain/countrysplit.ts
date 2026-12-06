// Company figures split by country (data/company-countries.csv), for company pages and the globe's country panel.
import type { CapacityFigure, CapacityMetric, Company, CountryFigure, Group } from '../data.ts';
import type { RegionKey } from '../market.ts';
import { regionOf } from './areas.ts';
import { headlineMetric, leftOut } from './capacity.ts';
import { activeCountries } from './companies.ts';

export const METRIC_ORDER: CapacityMetric[] = ['owned_gw', 'shipped_gw_per_year', 'pipeline_gw', 'storage_gwh_per_year'];

export interface CountrySplit {
	metric: CapacityMetric;
	total: CapacityFigure;
	/** Countries the report names, largest first; at most `maxRows`, the smaller ones go into `others`. */
	rows: { iso: string; value: number }[];
	/** Named countries beyond `maxRows`, summed. */
	others: { isos: string[]; value: number };
	/** Part of the total the report does not assign to a named country; 0 when the split is complete. */
	rest: number;
	/** Sources of the total and of the country figures. */
	sourceIds: string[];
}

/** One split per metric that has country figures and a total, in METRIC_ORDER. */
export function countrySplits(rows: CountryFigure[], totals: Partial<Record<CapacityMetric, CapacityFigure>>, maxRows = 8): CountrySplit[] {
	return METRIC_ORDER.flatMap((metric) => {
		const total = totals[metric];
		const mine = rows.filter((r) => r.metric === metric);
		if (!total || !mine.length) return [];
		const sum = mine.reduce((s, r) => s + r.value, 0);
		const rest = total.value - sum;
		const sorted = mine.map(({ iso, value }) => ({ iso, value })).sort((a, b) => b.value - a.value);
		// One bar for a single small country would be no shorter, so lump only two or more.
		const keep = sorted.length > maxRows ? maxRows - 1 : sorted.length;
		const tail = sorted.slice(keep);
		return [
			{
				metric,
				total,
				rows: sorted.slice(0, keep),
				others: { isos: tail.map((r) => r.iso), value: tail.reduce((s, r) => s + r.value, 0) },
				rest: rest > total.value * 0.001 ? rest : 0,
				sourceIds: [...new Set([total.sourceId, ...mine.map((r) => r.sourceId)])]
			}
		];
	});
}

/**
 * A company's headline figure (headlineMetric: owned, shipped or storage) split into look-through regions by the
 * countries its report names, as shares of the total, 0..1. What the report does not assign to a country is left
 * out, so the shares add up to less than 1 when the split is incomplete. Null when the report names no country for
 * that figure, or when the figure is left out (consolidated owned capacity): then the company is not split by country.
 */
export function regionShares(group: Group, rows: CountryFigure[], totals: Partial<Record<CapacityMetric, CapacityFigure>>): Partial<Record<RegionKey, number>> | null {
	const metric = headlineMetric(group);
	if (!metric || leftOut(metric, totals[metric]?.basis)) return null;
	const total = totals[metric]?.value;
	const mine = rows.filter((r) => r.metric === metric && r.value > 0);
	if (!total || !(total > 0) || !mine.length) return null;
	const shares: Partial<Record<RegionKey, number>> = {};
	for (const r of mine) {
		const k = regionOf(r.iso);
		shares[k] = (shares[k] ?? 0) + r.value / total;
	}
	// The loader keeps parts within the total, up to rounding; never let rounding push the sum past 1.
	const sum = Object.values(shares).reduce((a, b) => a + b, 0);
	if (sum > 1) for (const k of Object.keys(shares) as RegionKey[]) shares[k]! /= sum;
	return shares;
}

export interface ActiveCompany {
	company: Company;
	/** The company's figure in this country, or null when its report does not split one out. */
	figure: CountryFigure | null;
}

/**
 * Companies active in a country, each with one figure there: preferably the one that says what its group builds.
 * Companies with a figure come first, by metric and then largest first; the rest keep their order.
 */
export function activeInCountry(companies: Company[], figures: Record<string, CountryFigure[]>, iso: string): ActiveCompany[] {
	const rank = (f: CountryFigure | null) => (f ? METRIC_ORDER.indexOf(f.metric) : METRIC_ORDER.length);
	return companies
		.filter((c) => c.group !== 'fund' && activeCountries(c).includes(iso))
		.map((company) => {
			const here = (figures[company.ticker] ?? []).filter((f) => f.iso === iso);
			const best = headlineMetric(company.group);
			const figure = here.find((f) => f.metric === best) ?? [...here].sort((a, b) => rank(a) - rank(b))[0] ?? null;
			return { company, figure };
		})
		.map((a, i) => ({ a, i }))
		.sort((x, y) => rank(x.a.figure) - rank(y.a.figure) || (y.a.figure?.value ?? 0) - (x.a.figure?.value ?? 0) || x.i - y.i)
		.map(({ a }) => a);
}
