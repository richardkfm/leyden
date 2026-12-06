import { describe, expect, it } from 'vitest';
import type { CapacityFigure, Company, CountryFigure } from '../data.ts';
import { activeInCountry, countrySplits, regionShares } from './countrysplit.ts';

const fig = (value: number, basis: CapacityFigure['basis'] = null): CapacityFigure => ({ value, asOf: '2025-12-31', sourceId: 's', basis, note: '' });
const cf = (iso: string, metric: CountryFigure['metric'], value: number): CountryFigure => ({ iso, metric, value, asOf: '2025-12-31', sourceId: 's', note: '' });
const co = (ticker: string, group: Company['group'], countries: string[]): Company => ({ ticker, name: ticker, exchange: 'X', currency: 'EUR', group, role: '', countries, sourceId: 's' });

describe('regionShares', () => {
	it('splits the headline figure into regions and leaves the unassigned part out', () => {
		const rows = [cf('276', 'owned_gw', 2), cf('208', 'owned_gw', 3), cf('840', 'owned_gw', 4), cf('826', 'pipeline_gw', 9)];
		const r = regionShares('own', rows, { owned_gw: fig(10) })!;
		expect(r.EU).toBeCloseTo(0.5);
		expect(r['840']).toBeCloseTo(0.4);
		expect(r.R).toBeUndefined();
	});
	it('splits a consolidated owned figure by country like any other', () => {
		const rows = [cf('276', 'owned_gw', 2), cf('840', 'owned_gw', 4)];
		expect(regionShares('own', rows, { owned_gw: fig(10, 'consolidated') })).toEqual({ EU: 0.2, '840': 0.4 });
		expect(regionShares('own', rows, { owned_gw: fig(10, 'pro_rata') })).toEqual({ EU: 0.2, '840': 0.4 });
	});

	it('uses the figure look-through uses for the group, not another one', () => {
		// A wind maker reports owned capacity by country too; its headline figure is shipments.
		expect(regionShares('win', [cf('156', 'owned_gw', 1)], { owned_gw: fig(1), shipped_gw_per_year: fig(5) })).toBeNull();
		expect(regionShares('win', [cf('156', 'shipped_gw_per_year', 5)], { shipped_gw_per_year: fig(5) })).toEqual({ '156': 1 });
		expect(regionShares('sto', [cf('840', 'storage_gwh_per_year', 1)], { storage_gwh_per_year: fig(4) })).toEqual({ '840': 0.25 });
	});
	it('is null without a split, a total or a group figure', () => {
		expect(regionShares('own', [], { owned_gw: fig(1) })).toBeNull();
		expect(regionShares('own', [cf('840', 'owned_gw', 1)], {})).toBeNull();
		expect(regionShares('grid', [cf('840', 'owned_gw', 1)], { owned_gw: fig(1) })).toBeNull();
	});
	it('never adds up to more than 1, even with rounding in the report', () => {
		const r = regionShares('own', [cf('276', 'owned_gw', 5.004), cf('840', 'owned_gw', 5)], { owned_gw: fig(10) })!;
		expect(r.EU! + r['840']!).toBeCloseTo(1, 10);
	});
});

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
	it('sums the smaller countries beyond the row limit', () => {
		const rows = [5, 4, 3, 2, 1].map((v, i) => cf(String(100 + i), 'shipped_gw_per_year', v));
		const [s] = countrySplits(rows, { shipped_gw_per_year: fig(15) }, 3);
		expect(s.rows.map((r) => r.value)).toEqual([5, 4]);
		expect(s.others).toEqual({ isos: ['102', '103', '104'], value: 6 });
		expect(countrySplits(rows.slice(0, 3), { shipped_gw_per_year: fig(15) }, 3)[0].others.isos).toEqual([]);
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
