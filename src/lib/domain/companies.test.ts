import { describe, expect, it } from 'vitest';
import type { Company } from '../data.ts';
import type { CompanySnapshot } from '../market.ts';
import { activeIn, changePct, lastDays, ratingCounts, shortName, yearChangePct } from './companies.ts';
import { upsidePct } from './horizon.ts';

const snap = (over: Partial<CompanySnapshot> = {}): CompanySnapshot => ({
	ticker: 'A', currency: 'USD', price: 100, priceYearAgo: 80, asOf: '2026-12-03', marketCapUsdBn: 10, marketValueAsOf: '2026-12-03', marketValueTooOld: false, builtGw: 20, pipelineGw: 40, storageGwhPerYear: 0, plan: null,
	consensus: { analysts: 10, buy: 5, hold: 4, sell: 1, targetLow: 80, targetMean: 120, targetHigh: 130 }, gain2030Pct: 30, fund: null, capacitySourceIds: [], ...over
});
const co = (ticker: string, countries: string[]): Company => ({ ticker, name: ticker, exchange: 'X', currency: 'USD', group: 'own', role: '', countries, sourceId: 's' });

describe('company figures', () => {
	it('computes upside to the mean target', () => {
		expect(upsidePct(snap())).toBeCloseTo(20);
		expect(upsidePct(snap({ consensus: null }))).toBeNull();
	});
	it('computes the one-year change', () => {
		expect(yearChangePct(snap())).toBeCloseTo(25);
	});
	it('computes the change over a price series and slices ranges', () => {
		const s = [1, 2, 3, 4].map((close, i) => ({ date: `2026-01-0${i + 1}`, close }));
		expect(changePct(s)).toBeCloseTo(300);
		expect(changePct(s.slice(0, 1))).toBe(0);
		// Two trading days are about three calendar days.
		expect(lastDays(s, 2).map((p) => p.close)).toEqual([2, 3, 4]);
		expect(lastDays([], 5)).toEqual([]);
	});
	it('slices daily and weekly series to the same span', () => {
		const daily = Array.from({ length: 60 }, (_, i) => ({ date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), close: i }));
		const weekly = daily.filter((_, i) => i % 7 === 3);
		expect(lastDays(daily, 21)[0].date).toBe('2026-02-01');
		expect(lastDays(weekly, 21).every((p) => p.date >= '2026-02-01')).toBe(true);
	});
});

describe('ratingCounts', () => {
	const c = (buy: number, hold: number, sell: number) => ({ analysts: buy + hold + sell, buy, hold, sell, targetLow: 1, targetMean: 2, targetHigh: 3 });
	it('reports the counts, with no verdict', () => {
		expect(ratingCounts(c(20, 6, 2))).toBe('20 of 28 analysts rate it buy, 6 hold, 2 sell.');
		expect(ratingCounts(c(0, 3, 1))).toBe('0 of 4 analysts rate it buy, 3 hold, 1 sell.');
		expect(ratingCounts(c(1, 0, 0))).toBe('1 of 1 analyst rates it buy, 0 hold, 0 sell.');
		for (const t of [ratingCounts(c(9, 1, 0)), ratingCounts(c(0, 1, 9))]) expect(t).not.toMatch(/consensus|moderate|strong/i);
	});
});

describe('activeIn', () => {
	it('filters by country and returns all without one', () => {
		const list = [co('A', ['156']), co('B', ['840', '156']), co('C', ['840'])];
		expect(activeIn(list, '840').map((c) => c.ticker)).toEqual(['B', 'C']);
		expect(activeIn(list, null)).toHaveLength(3);
	});
});

describe('shortName', () => {
	const countries = ['China', 'India', 'United States'];
	it('keeps a short name whole and cuts a long one to its first word', () => {
		expect(shortName('First Solar', countries)).toBe('First Solar');
		expect(shortName('Adani Green Energy', countries)).toBe('Adani');
		expect(shortName('LG Energy Solution', countries)).toBe('LG');
	});
	it('skips a first word that names a country, so the label does not read as the country', () => {
		expect(shortName('China Three Gorges Renewables', countries)).toBe('Three Gorges');
		expect(shortName('Canadian Solar Inc.', countries)).toBe('Canadian');
	});
});
