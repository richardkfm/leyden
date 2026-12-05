import { describe, expect, it } from 'vitest';
import type { CapacityFigure, Company, CountryFigure } from '../data.ts';
import { activeInCountry, countrySplits } from './countrysplit.ts';

const fig = (value: number): CapacityFigure => ({ value, asOf: '2025-12-31', sourceId: 's', note: '' });
const cf = (iso: string, metric: CountryFigure['metric'], value: number): CountryFigure => ({ iso, metric, value, asOf: '2025-12-31', sourceId: 's', note: '' });
const co = (ticker: string, group: Company['group'], countries: string[]): Company => ({ ticker, name: ticker, exchange: 'X', currency: 'EUR', group, role: '', countries, sourceId: 's' });

describe('countrySplits', () => {
	it('sorts countries and keeps the part not split out', () => {
		const [s] = countrySplits([cf('208', 'owned_gw', 2), cf('826', 'owned_gw', 5)], { owned_gw: fig(10) });
		expect(s.rows).toEqual([{ iso: '826', value: 5 }, { iso: '208', value: 2 }]);
		expect(s.rest).toBeCloseTo(3);
		expect(s.sourceIds).toEqual(['s']);
	});
	it('treats rounding as a complete split and skips metrics without a total', () => {
		const out = countrySplits([cf('208', 'owned_gw', 5.001), cf('826', 'owned_gw', 5), cf('826', 'pipeline_gw', 1)], { owned_gw: fig(10) });
		expect(out).toHaveLength(1);
		expect(out[0].rest).toBe(0);
	});
	it('orders splits by metric', () => {
		const out = countrySplits([cf('826', 'pipeline_gw', 1), cf('826', 'owned_gw', 1)], { owned_gw: fig(1), pipeline_gw: fig(1) });
		expect(out.map((s) => s.metric)).toEqual(['owned_gw', 'pipeline_gw']);
	});
});

describe('activeInCountry', () => {
	const companies = [co('A', 'own', ['276']), co('B', 'own', ['276', '208']), co('C', 'win', ['276']), co('F', 'fund', ['276']), co('D', 'own', ['208'])];
	it('lists companies active there, those with a figure first and largest first, without funds', () => {
		const out = activeInCountry(companies, { B: [cf('276', 'owned_gw', 3)], C: [cf('276', 'pipeline_gw', 9)], A: [cf('276', 'owned_gw', 4)] }, '276');
		expect(out.map((a) => [a.company.ticker, a.figure?.value ?? null])).toEqual([['A', 4], ['B', 3], ['C', 9]]);
	});
	it("prefers the figure that says what the group builds", () => {
		const out = activeInCountry([co('B', 'own', ['276'])], { B: [cf('276', 'pipeline_gw', 9), cf('276', 'owned_gw', 1)] }, '276');
		expect(out[0].figure?.metric).toBe('owned_gw');
	});
	it('gives no figure where the report has none for that country', () => {
		const out = activeInCountry(companies, { B: [cf('208', 'owned_gw', 3)] }, '276');
		expect(out.every((a) => a.figure === null)).toBe(true);
		expect(out.map((a) => a.company.ticker)).toEqual(['A', 'B', 'C']);
	});
});
