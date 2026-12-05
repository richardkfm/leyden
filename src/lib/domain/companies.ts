// Figures derived from market snapshots for the company list and company pages.
import type { Company, Group } from '../data.ts';
import type { Consensus, CompanySnapshot, PricePoint } from '../market.ts';
import type { Horizon } from './lookthrough.ts';

// Neutral descriptions of what each projection label means, so none reads like a buy signal.
export const HORIZON_LABELS: Record<Horizon, string> = { quick: 'Analyst target ≥15% above price', long: '2030 projection ≥60%', steady: 'Neither' };
/** Short forms for narrow screens. */
export const HORIZON_SHORT: Record<Horizon, string> = { quick: 'Target ≥15%', long: '2030 ≥60%', steady: 'Neither' };
/**
 * What the labels mean, shown next to their first use on each page. `with2030` is false when the market data
 * provider has no 2030 projections, so the "2030 projection ≥60%" label is never given.
 */
export function horizonDefinition(with2030: boolean): string {
	return (
		'Analyst target ≥15% above price: the mean 12-month analyst target is at least 15% above today’s price. ' +
		(with2030
			? '2030 projection ≥60%: otherwise, a projected gain of 60% or more by 2030. Neither: the rest. '
			: 'Neither: the rest, including companies without analyst cover. The 2030 projection label is not used: the market data provider has no 2030 projections. ') +
		'These describe projections, which are often wrong; they are not advice.'
	);
}

export const GROUP_LABELS: Record<Group, string> = {
	own: 'Builders and owners',
	sol: 'Solar',
	win: 'Wind',
	sto: 'Batteries and storage',
	grid: 'Grid',
	fund: 'Fund'
};

/** Price ranges on the company page, in trading days. */
export const RANGES = [
	{ key: '1M', days: 21 },
	{ key: '6M', days: 126 },
	{ key: '1Y', days: 253 },
	{ key: '5Y', days: 1260 }
] as const;
export type RangeKey = (typeof RANGES)[number]['key'];

/** Mean 12-month analyst target against the price now, in %. Null without analyst cover. */
export function upsidePct(s: CompanySnapshot): number | null {
	return s.consensus ? (s.consensus.targetMean / s.price - 1) * 100 : null;
}

/** Price change over the last year, in %. */
export function yearChangePct(s: CompanySnapshot): number {
	return (s.price / s.priceYearAgo - 1) * 100;
}

/** Change from the first to the last close of a series, in %. */
export function changePct(series: PricePoint[]): number {
	if (series.length < 2) return 0;
	return (series[series.length - 1].close / series[0].close - 1) * 100;
}

/**
 * The closes within the last `days` trading days of a series (oldest first), counted as calendar time
 * (5 trading days a week) so daily and weekly series give the same range.
 */
export function lastDays(series: PricePoint[], days: number): PricePoint[] {
	if (!series.length) return [];
	const last = Date.parse(series[series.length - 1].date + 'T00:00:00Z');
	const from = new Date(last - Math.round((days * 7) / 5) * 86_400_000).toISOString().slice(0, 10);
	return series.filter((p) => p.date > from);
}

/** Summary of buy, hold and sell ratings, as financial sites word it. */
export function consensusLabel(c: Consensus): 'Buy' | 'Moderate buy' | 'Hold' | 'Moderate sell' | 'Sell' {
	const buy = c.buy / c.analysts, sell = c.sell / c.analysts;
	if (buy > 0.6) return 'Buy';
	if (buy > 0.4) return 'Moderate buy';
	if (sell > 0.6) return 'Sell';
	if (sell > 0.25) return 'Moderate sell';
	return 'Hold';
}

/** Every country a company is active in: its main countries, then those its report gives a figure for. */
export function activeCountries(c: Company): string[] {
	return c.figureCountries ? [...c.countries, ...c.figureCountries] : c.countries;
}

/** Companies active in a country (ISO numeric), or all when no country is given. */
export function activeIn(companies: Company[], country: string | null): Company[] {
	return country ? companies.filter((c) => activeCountries(c).includes(country)) : companies;
}
