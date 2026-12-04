import { describe, expect, it } from 'vitest';
import type { CapacityFigure, Company, FundData } from '../data.ts';
import { companyCapacity, fundLookThrough } from './capacity.ts';

const co = (ticker: string, group: Company['group']): Company => ({ ticker, name: ticker, exchange: 'X', currency: 'USD', group, role: '', countries: ['840'], sourceId: 's' });
const fig = (value: number, sourceId = 'r'): CapacityFigure => ({ value, asOf: '2025-12-31', sourceId, note: '' });

describe('companyCapacity', () => {
	it('counts owned capacity for owners and ignores shipments', () => {
		expect(companyCapacity(co('A', 'own'), { owned_gw: fig(40), shipped_gw_per_year: fig(9), pipeline_gw: fig(30, 'q') })).toEqual({
			builtGw: 40,
			pipelineGw: 30,
			storageGwhPerYear: 0,
			sourceIds: ['r', 'q']
		});
	});
	it('counts yearly shipments for makers (the open rule) and keeps owned capacity out', () => {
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
		expect(fundLookThrough(fund, companies)).toMatchObject({ asOf: '2026-12-02', sourceId: 'f', holdings: fund.holdings });
	});
});
