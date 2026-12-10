import { describe, expect, it } from 'vitest';
import type { CapacityFigure, Company, FundData } from '../data.ts';
import { basisAmounts, basisLabel, basisTags, builtKind, builtMetric, companyCapacity, figureBases, fundLookThrough, groupMetrics, headlineMetric, METRIC_TEXT } from './capacity.ts';

const co = (ticker: string, group: Company['group']): Company => ({ ticker, name: ticker, exchange: 'X', currency: 'USD', group, role: '', countries: ['840'], sourceId: 's' });
const fig = (value: number, sourceId = 'r'): CapacityFigure => ({ value, asOf: '2025-12-31', sourceId, basis: null, note: '' });

describe('companyCapacity', () => {
	it('counts owned capacity for owners and ignores shipments', () => {
		expect(companyCapacity(co('A', 'own'), { owned_gw: fig(40), shipped_gw_per_year: fig(9), pipeline_gw: fig(30, 'q') })).toEqual({
			builtGw: 40,
			pipelineGw: 30,
			storageGwhPerYear: 0,
			sourceIds: ['r', 'q']
		});
	});
	it("gives makers' yearly shipments as their capacity figure and keeps owned capacity out", () => {
		expect(companyCapacity(co('W', 'win'), { owned_gw: fig(10), shipped_gw_per_year: fig(26) }).builtGw).toBe(26);
	});
	it('gives null for a missing figure and 0 where it does not apply', () => {
		expect(companyCapacity(co('A', 'own'))).toEqual({ builtGw: null, pipelineGw: null, storageGwhPerYear: 0, sourceIds: [] });
		expect(companyCapacity(co('S', 'sto'))).toEqual({ builtGw: 0, pipelineGw: 0, storageGwhPerYear: null, sourceIds: [] });
		expect(companyCapacity(co('G', 'grid'))).toEqual({ builtGw: 0, pipelineGw: 0, storageGwhPerYear: 0, sourceIds: [] });
		// Solar makers' storage is a side line: unreported means it does not apply.
		expect(companyCapacity(co('P', 'sol')).storageGwhPerYear).toBe(0);
	});
});

describe('builtMetric and builtKind', () => {
	it('say which figure is a group\'s capacity and whether it is owned or shipped', () => {
		expect(builtMetric('own')).toBe('owned_gw');
		expect(builtMetric('sol')).toBe('shipped_gw_per_year');
		expect(builtMetric('win')).toBe('shipped_gw_per_year');
		for (const g of ['sto', 'grid', 'fund'] as const) {
			expect(builtMetric(g)).toBeNull();
			expect(builtKind(g)).toBeNull();
		}
		expect(builtKind('own')).toBe('owned');
		expect(builtKind('sol')).toBe('shipped');
	});
	it("list the figures a company page shows: those that apply to the group, so a wind maker's own farms are not", () => {
		expect(groupMetrics('own')).toEqual(['owned_gw', 'pipeline_gw']);
		expect(groupMetrics('win')).toEqual(['shipped_gw_per_year', 'pipeline_gw']);
		expect(groupMetrics('sol')).toEqual(['shipped_gw_per_year', 'pipeline_gw', 'storage_gwh_per_year']);
		expect(groupMetrics('sto')).toEqual(['storage_gwh_per_year']);
		expect(groupMetrics('grid')).toEqual([]);
		expect(groupMetrics('fund')).toEqual([]);
		// The same figures companyCapacity does not set to 0.
		const all = { owned_gw: fig(1), shipped_gw_per_year: fig(1), pipeline_gw: fig(1), storage_gwh_per_year: fig(1) };
		for (const g of ['own', 'sol', 'win', 'sto', 'grid'] as const) {
			const c = companyCapacity(co('X', g), all);
			const nonzero = [builtMetric(g) && c.builtGw ? builtMetric(g) : null, c.pipelineGw ? 'pipeline_gw' : null, c.storageGwhPerYear ? 'storage_gwh_per_year' : null];
			expect(groupMetrics(g)).toEqual(nonzero.filter(Boolean));
		}
	});
	it('name every metric', () => {
		expect(METRIC_TEXT.owned_gw.short).toBe('owned');
		// Owned figures are wind and solar only (data/company-capacity.csv): hydro is left out, so the label says so.
		expect(METRIC_TEXT.owned_gw.label).toBe('Wind and solar owned');
		expect(METRIC_TEXT.shipped_gw_per_year.label).toBe('Shipped a year');
		expect(METRIC_TEXT.pipeline_gw.caption('31 Dec 2025')).toBe('Pipeline or backlog on 31 Dec 2025, by country');
	});
});

describe('bases', () => {
	it('collect the figures that state a basis, by ticker and metric', () => {
		const c = { A: { owned_gw: { ...fig(9), basis: 'consolidated' as const }, pipeline_gw: fig(2) }, B: { pipeline_gw: fig(1) } };
		expect(figureBases(c)).toEqual({ A: { owned_gw: 'consolidated' } });
	});
	it('have short tags for company pages and holding lines', () => {
		expect(basisLabel('pro_rata')).toBe('pro rata');
		expect(basisLabel('lower_bound')).toBe('lower bound');
		expect(basisLabel(null)).toBe('');
		expect(basisLabel('consolidated')).toBe('consolidated');
	});
	it('say what consolidated means where asked to explain, and only for consolidated', () => {
		expect(basisLabel('consolidated', true)).toBe("consolidated, includes partners' shares");
		expect(basisLabel('pro_rata', true)).toBe('pro rata');
	});
	it('tag the amounts shown, explaining consolidated at its first tag only', () => {
		const bases = { owned_gw: 'consolidated', pipeline_gw: 'consolidated', storage_gwh_per_year: 'lower_bound' } as const;
		const shown = { owned_gw: 9, pipeline_gw: 2, storage_gwh_per_year: 0 };
		expect(basisAmounts(shown, bases)).toEqual({ owned_gw: { consolidated: 9 }, pipeline_gw: { consolidated: 2 } });
		expect(basisTags(shown, basisAmounts(shown, bases))).toEqual({ owned_gw: "consolidated, includes partners' shares", pipeline_gw: 'consolidated' });
		// Nothing shown, nothing tagged; a figure without a basis has no tag.
		expect(basisTags({ owned_gw: 0, pipeline_gw: 2 }, basisAmounts({ owned_gw: 0, pipeline_gw: 2 }, { owned_gw: 'consolidated' }))).toEqual({});
	});
	it('say "partly" when only part of an amount comes from figures of that basis', () => {
		const parts = { owned_gw: { consolidated: 3, pro_rata: 1 }, pipeline_gw: { pro_rata: 2 } };
		expect(basisTags({ owned_gw: 10, pipeline_gw: 2 }, parts)).toEqual({
			owned_gw: "partly consolidated, includes partners' shares; partly pro rata",
			pipeline_gw: 'pro rata'
		});
	});
	it('do not change the figure companyCapacity counts', () => {
		const owned = { ...fig(30), basis: 'consolidated' as const };
		expect(companyCapacity(co('B', 'own'), { owned_gw: owned }).builtGw).toBe(30);
	});
});

describe('fundLookThrough', () => {
	const companies = { A: co('A', 'sol'), B: co('B', 'own') };
	const fund: FundData = {
		asOf: '2026-12-02',
		countriesAsOf: '2026-11-30',
		sourceId: 'f',
		holdings: [{ ticker: 'A', weight: 0.08 }, { ticker: 'B', weight: 0.02 }],
		countries: [{ iso: '840', weight: 0.5 }, { iso: '276', weight: 0.2 }, { iso: '208', weight: 0.2 }, { iso: 'other', weight: 0.08 }]
	};
	it('splits the listed holdings by area, leaving the rest unassigned', () => {
		expect(fundLookThrough(fund, companies).mix).toEqual({ sol: 0.08, own: 0.02 });
	});
	it('groups issuer country weights into regions that sum to 1', () => {
		const r = fundLookThrough(fund, companies).regions;
		expect(r['840']).toBeCloseTo(0.5 / 0.98);
		expect(r.EU).toBeCloseTo(0.4 / 0.98);
		expect(r.R).toBeCloseTo(0.08 / 0.98);
		expect(Object.values(r).reduce((s, v) => s + v!, 0)).toBeCloseTo(1);
	});
	it('keeps the date and source', () => {
		expect(fundLookThrough(fund, companies)).toMatchObject({ source: { asOf: '2026-12-02', id: 'f' }, holdings: fund.holdings });
	});
});

describe('headlineMetric', () => {
	it("is a group's capacity figure, else its storage, else none", () => {
		expect(headlineMetric('own')).toBe('owned_gw');
		expect(headlineMetric('sol')).toBe('shipped_gw_per_year');
		expect(headlineMetric('win')).toBe('shipped_gw_per_year');
		expect(headlineMetric('sto')).toBe('storage_gwh_per_year');
		expect(headlineMetric('grid')).toBeNull();
		expect(headlineMetric('fund')).toBeNull();
	});
});
