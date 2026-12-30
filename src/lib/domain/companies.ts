// Figures derived from market snapshots for the company list and company pages.
import type { Company } from '../data.ts';
import type { Consensus, CompanySnapshot, PricePoint } from '../market.ts';
import { shiftDays } from './dates.ts';

/** Price ranges on the company page, in trading days. */
export const RANGES = [
	{ key: '1M', days: 21 },
	{ key: '6M', days: 126 },
	{ key: '1Y', days: 253 },
	{ key: '5Y', days: 1260 }
] as const;
export type Range = (typeof RANGES)[number];

/** Price change over the last year, in %; null without a price history. */
export function yearChangePct(s: CompanySnapshot): number | null {
	return s.priceYearAgo === null ? null : (s.price / s.priceYearAgo - 1) * 100;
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
	const from = shiftDays(series[series.length - 1].date, -Math.round((days * 7) / 5));
	return series.filter((p) => p.date > from);
}

/**
 * The analysts' ratings as plain counts, e.g. "20 of 28 analysts rate it buy, 6 hold, 2 sell." There is no summary
 * verdict: a bold "Buy" would read as Leyden's own call.
 */
export function ratingCounts(c: Consensus): string {
	return `${c.buy} of ${c.analysts} ${c.analysts === 1 ? 'analyst rates' : 'analysts rate'} it buy, ${c.hold} hold, ${c.sell} sell.`;
}

/** Every country a company is active in: its main countries, then those its report gives a figure for. */
export function activeCountries(c: Company): string[] {
	return c.figureCountries ? [...c.countries, ...c.figureCountries] : c.countries;
}

/** Companies active in a country (ISO numeric), or all when no country is given. */
export function activeIn(companies: Company[], country: string | null): Company[] {
	return country ? companies.filter((c) => activeCountries(c).includes(country)) : companies;
}

/**
 * A short label for a company: the whole name when it has at most 11 characters, else its first word ("Adani", "LG").
 * A first word that is a country name would read as the country ("China Three Gorges Renewables"), so it is skipped,
 * and the next words are kept up to 12 characters ("Three Gorges"). Words of the name only: nothing is made up.
 */
export function shortName(name: string, countryNames: Iterable<string>): string {
	if (name.length <= 11) return name;
	const [first, ...rest] = name.split(' ');
	if (!rest.length || ![...countryNames].includes(first)) return first;
	let tag = rest[0];
	for (const w of rest.slice(1)) {
		if (tag.length + 1 + w.length > 12) break;
		tag += ' ' + w;
	}
	return tag;
}
