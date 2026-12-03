// Figures derived from market snapshots for the company list and company pages.
import type { Company, Group } from '../data.ts';
import type { Consensus, CompanySnapshot, PricePoint } from '../market.ts';
import type { Horizon } from './lookthrough.ts';

export const HORIZON_LABELS: Record<Horizon, string> = { quick: 'Quick winner', long: 'Long play', steady: 'Steady' };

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

/** The last `days` closes of a series (oldest first). */
export function lastDays(series: PricePoint[], days: number): PricePoint[] {
	return series.slice(-days);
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

/** Companies active in a country (ISO numeric), or all when no country is given. */
export function activeIn(companies: Company[], country: string | null): Company[] {
	return country ? companies.filter((c) => c.countries.includes(country)) : companies;
}
