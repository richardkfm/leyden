import { describe, expect, it } from 'vitest';
import type { Company } from '../data.ts';
import type { CompanySnapshot } from '../market.ts';
import { convert, fundCoverage, horizon, lookThrough, perPersonW, regionOf } from './lookthrough.ts';

const perEur = { EUR: 1, USD: 1.25 };
const co = (ticker: string, group: Company['group'], countries: string[]): Company => ({ ticker, name: ticker, exchange: 'X', currency: 'USD', group, role: '', countries, sourceId: 's' });
const snap = (ticker: string, over: Partial<CompanySnapshot> = {}): CompanySnapshot => ({
	ticker, currency: 'USD', price: 100, priceYearAgo: 90, asOf: '2026-12-03', marketCapUsdBn: 10, builtGw: 20, pipelineGw: 40, storageGwhPerYear: 0, plan: null,
	consensus: { analysts: 10, buy: 5, hold: 4, sell: 1, targetLow: 80, targetMean: 105, targetHigh: 130 }, gain2030Pct: 30, fund: null, capacitySourceIds: [], ...over
});
const companies = { A: co('A', 'own', ['840', '276']), F: co('F', 'fund', ['840']) };
const snaps = {
	A: snap('A'),
	F: snap('F', { consensus: null, fund: { holdings: [{ ticker: 'A', weight: 0.5 }], mix: { own: 0.6, sol: 0.4 }, regions: { '840': 1 } } })
};

describe('lookThrough', () => {
	it('treats tickers that are Object.prototype keys as holdings outside the transition', () => {
		const r = lookThrough([{ ticker: 'constructor', amount: 100 }, { ticker: 'toString', amount: 50 }], 'EUR', companies, snaps, perEur);
		expect(r.byHorizon.other).toBe(150);
		expect(r.transition).toBe(0);
	});
	it('owns a share of capacity in proportion to the stake', () => {
		// $1,250 of a $10 bn company with 20 GW: 1.25e-7 x 20e9 W = 2,500 W.
		const r = lookThrough([{ ticker: 'A', amount: 1000 }], 'EUR', companies, snaps, perEur);
		expect(r.builtW).toBeCloseTo(2500);
		expect(r.pipelineW).toBeCloseTo(5000);
		expect(r.wattsPer1000Eur).toBeCloseTo(2500);
		expect(r.regions['840']).toBeCloseTo(0.5);
		expect(r.regions.EU).toBeCloseTo(0.5);
	});
	it('looks through funds to their holdings, mix and regions', () => {
		const r = lookThrough([{ ticker: 'F', amount: 1000 }], 'EUR', companies, snaps, perEur);
		expect(r.builtW).toBeCloseTo(1250);
		expect(r.byArea.own).toBeCloseTo(600);
		expect(r.byArea.sol).toBeCloseTo(400);
		expect(r.regions['840']).toBe(1);
	});
	it('counts unknown holdings as outside the transition and dilutes the ranking measure', () => {
		const r = lookThrough([{ ticker: 'A', amount: 1000 }, { ticker: 'OTHER', amount: 1000 }], 'EUR', companies, snaps, perEur);
		expect(r.total).toBe(2000);
		expect(r.transition).toBe(1000);
		expect(r.byHorizon.other).toBe(1000);
		expect(r.wattsPer1000Eur).toBeCloseTo(1250);
	});
	it('treats dollar portfolios the same as the equivalent in euros', () => {
		const eur = lookThrough([{ ticker: 'A', amount: 1000 }], 'EUR', companies, snaps, perEur);
		const usd = lookThrough([{ ticker: 'A', amount: 1250 }], 'USD', companies, snaps, perEur);
		expect(usd.builtW).toBeCloseTo(eur.builtW);
		expect(usd.wattsPer1000Eur).toBeCloseTo(eur.wattsPer1000Eur);
	});
	it('ignores negative and non-numeric amounts', () => {
		const r = lookThrough([{ ticker: 'A', amount: -5 }, { ticker: 'A', amount: NaN }], 'EUR', companies, snaps, perEur);
		expect(r.total).toBe(0);
		expect(r.wattsPer1000Eur).toBe(0);
	});
});

describe('fundCoverage', () => {
	const fund = (holdings: { ticker: string; weight: number }[]) => ({ holdings, mix: {}, regions: {} });
	it('sums the weights of holdings with market data', () => {
		expect(fundCoverage(fund([{ ticker: 'A', weight: 0.2 }, { ticker: 'B', weight: 0.16 }, { ticker: 'Z', weight: 0.3 }]), { A: 1, B: 1 })).toBeCloseTo(0.36);
	});
	it('is 0 without known holdings and never above 1', () => {
		expect(fundCoverage(fund([]), snaps)).toBe(0);
		expect(fundCoverage(fund([{ ticker: 'constructor', weight: 0.5 }]), snaps)).toBe(0);
		expect(fundCoverage(fund([{ ticker: 'A', weight: 0.7 }, { ticker: 'A', weight: 0.7 }]), snaps)).toBe(1);
		expect(fundCoverage(fund([{ ticker: 'A', weight: -0.2 }, { ticker: 'A', weight: NaN }]), snaps)).toBe(0);
	});
	it('is reported once per fund held in the look-through', () => {
		const r = lookThrough([{ ticker: 'F', amount: 500 }, { ticker: 'A', amount: 100 }, { ticker: 'F', amount: 500 }], 'EUR', companies, snaps, perEur);
		expect(r.funds).toEqual([{ ticker: 'F', coverage: 0.5 }]);
	});
});

describe('horizon, conversion and regions', () => {
	it('labels by analyst upside first, then 2030 projection', () => {
		expect(horizon(snap('A', { consensus: { ...snap('A').consensus!, targetMean: 115 } }))).toBe('quick');
		expect(horizon(snap('A', { gain2030Pct: 60 }))).toBe('long');
		expect(horizon(snap('A'))).toBe('steady');
	});
	it('converts through the euro', () => {
		expect(convert(125, 'USD', 'EUR', perEur)).toBeCloseTo(100);
		expect(() => convert(1, 'XXX', 'EUR', perEur)).toThrow();
	});
	it('maps countries to regions', () => {
		expect(regionOf('276')).toBe('EU');
		expect(regionOf('826')).toBe('R');
		expect(regionOf('356')).toBe('356');
	});
	it('computes the per-person share of the target', () => {
		expect(perPersonW(11.2, 8.2e9)).toBeCloseTo(1365.85, 1);
	});
});
