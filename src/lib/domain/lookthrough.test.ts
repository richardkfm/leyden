import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDataset, type Company } from '../data.ts';
import type { CompanySnapshot } from '../market.ts';
import { regionOf } from './areas.ts';
import { fundLookThrough } from './capacity.ts';
import { horizon } from './horizon.ts';
import { compareMix, STARTING_TARGETS } from './targetmix.ts';
import { convert, fundLookedThrough, holdingLine, lookThrough, metricSum, perPersonW } from './lookthrough.ts';

const perEur = { EUR: 1, USD: 1.25 };
// format.ts joins numbers and units with a no-break space.
const sp = (s: string) => s.replace(/\u00a0/g, ' ');
const co = (ticker: string, group: Company['group'], countries: string[]): Company => ({ ticker, name: ticker, exchange: 'X', currency: 'USD', group, role: '', countries, sourceId: 's' });
const snap = (ticker: string, over: Partial<CompanySnapshot> = {}): CompanySnapshot => ({
	ticker, currency: 'USD', price: 100, priceYearAgo: 90, asOf: '2026-12-03', marketCapUsdBn: 10, marketValueAsOf: '2026-12-03', marketValueTooOld: false, builtGw: 20, pipelineGw: 40, storageGwhPerYear: 0, plan: null,
	consensus: { analysts: 10, buy: 5, hold: 4, sell: 1, targetLow: 80, targetMean: 105, targetHigh: 130 }, gain2030Pct: 30, fund: null, capacitySourceIds: [], ...over
});
const companies: Record<string, Company> = {
	A: co('A', 'own', ['840', '276']),
	F: co('F', 'fund', ['840']),
	M: co('M', 'sol', ['156']),
	G: co('G', 'grid', ['276']),
	N: co('N', 'own', ['208'])
};
const snaps: Record<string, CompanySnapshot> = {
	A: snap('A'),
	F: snap('F', { consensus: null, fund: { holdings: [{ ticker: 'A', weight: 0.5 }], mix: { own: 0.6, sol: 0.4 }, regions: { '840': 1 }, source: null } })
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
		expect(r.ownedW).toBeCloseTo(2500);
		expect(r.shippedWPerYear).toBe(0);
		expect(r.pipelineW).toBeCloseTo(5000);
		expect(r.wattsPer1000Eur).toBeCloseTo(2500);
		expect(r.perHolding).toEqual([{ kind: 'company', reason: null, ownedW: r.ownedW, shippedWPerYear: 0, pipelineW: r.pipelineW, storageWhPerYear: 0 }]);
	});
	it("keeps makers' yearly shipments apart from owned capacity and out of the ranking measure", () => {
		const m = { ...snaps, M: snap('M', { builtGw: 40 }) };
		const r = lookThrough([{ ticker: 'A', amount: 1000 }, { ticker: 'M', amount: 1000 }], 'EUR', companies, m, perEur);
		expect(r.ownedW).toBeCloseTo(2500);
		expect(r.shippedWPerYear).toBeCloseTo(5000);
		// Owned watts over the whole €2,000.
		expect(r.wattsPer1000Eur).toBeCloseTo(1250);
		expect(r.perHolding[1]).toMatchObject({ ownedW: 0, shippedWPerYear: 5000 });
	});
	it('looks through funds to their holdings, mix and regions', () => {
		const r = lookThrough([{ ticker: 'F', amount: 1000 }], 'EUR', companies, snaps, perEur);
		expect(r.ownedW).toBeCloseTo(1250);
		expect(r.perHolding[0]).toMatchObject({ kind: 'fund', reason: null, ownedW: 1250 });
		expect(r.byArea.own).toBeCloseTo(600);
		expect(r.byArea.sol).toBeCloseTo(400);
		expect(r.regions['840']).toBe(1);
	});
	it("splits a fund's holdings into owned and shipped by each holding's group", () => {
		const s = { ...snaps, M: snap('M'), F: snap('F', { fund: { holdings: [{ ticker: 'A', weight: 0.5 }, { ticker: 'M', weight: 0.5 }], mix: {}, regions: {}, source: null } }) };
		const r = lookThrough([{ ticker: 'F', amount: 1000 }], 'EUR', companies, s, perEur);
		expect(r.ownedW).toBeCloseTo(1250);
		expect(r.shippedWPerYear).toBeCloseTo(1250);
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
		expect(usd.ownedW).toBeCloseTo(eur.ownedW);
		expect(usd.wattsPer1000Eur).toBeCloseTo(eur.wattsPer1000Eur);
	});
	it('ignores negative and non-numeric amounts', () => {
		const r = lookThrough([{ ticker: 'A', amount: -5 }, { ticker: 'A', amount: NaN }], 'EUR', companies, snaps, perEur);
		expect(r.total).toBe(0);
		expect(r.wattsPer1000Eur).toBe(0);
		expect(r.perHolding).toHaveLength(2);
	});
});

describe('listed holdings without market data', () => {
	it('stay in the transition, the mix and the regions, add no watts and say why', () => {
		const s = { ...snaps, N: snap('N', { marketCapUsdBn: null }) };
		const r = lookThrough(
			[{ ticker: 'A', amount: 1000 }, { ticker: 'N', amount: 500 }, { ticker: 'G', amount: 250 }, { ticker: 'M', amount: 250 }],
			'EUR',
			companies,
			s,
			perEur,
			{ regionShares: { N: { EU: 1 } }, uncovered: ['M'] }
		);
		expect(r.transition).toBe(2000);
		expect(r.byArea).toEqual({ own: 1500, grid: 250, sol: 250, win: 0, sto: 0 });
		expect(r.regions.EU).toBeCloseTo(0.25);
		expect(r.perHolding.map((p) => p.reason)).toEqual([null, 'no-market-value', 'no-market-data', 'exchange-not-covered']);
		expect(r.noMarketValue).toEqual({ count: 3, amount: 1000, uncovered: { count: 1, amount: 250, exchanges: ['X'] } });
		// Without a snapshot there is no analyst cover: "Neither", not "Not in Leyden's list".
		expect(r.byHorizon).toEqual({ quick: 0, long: 0, steady: 2000, other: 0 });
		expect(r.ownedW).toBeCloseTo(2500);
	});
	it('a market value too old to use adds nothing, says so and counts as having no market value (I4-4)', () => {
		const s = { ...snaps, N: snap('N', { marketCapUsdBn: null, consensus: null, marketValueAsOf: '2026-09-01', marketValueTooOld: true }) };
		const r = lookThrough([{ ticker: 'A', amount: 1000 }, { ticker: 'N', amount: 500 }], 'EUR', companies, s, perEur);
		expect(r.perHolding[1]).toMatchObject({ reason: 'market-value-too-old', ownedW: 0 });
		expect(r.noMarketValue.count).toBe(1);
		expect(holdingLine(r.perHolding[1])).toBe('0 W: market data too old: the market value is more than 60 days old');
		// Only the market values used count in the range of dates.
		expect(r.marketValueDates).toEqual({ from: '2026-12-03', to: '2026-12-03' });
	});
	it('gives the range of market-value dates used, directly and through funds', () => {
		const s = { ...snaps, A: snap('A', { marketValueAsOf: '2026-11-27' }), M: snap('M', { marketValueAsOf: '2026-12-04' }), N: snap('N', { marketValueAsOf: '2026-01-01', marketCapUsdBn: null }) };
		expect(lookThrough([{ ticker: 'F', amount: 100 }, { ticker: 'M', amount: 100 }, { ticker: 'N', amount: 100 }], 'EUR', companies, s, perEur).marketValueDates).toEqual({
			from: '2026-11-27',
			to: '2026-12-04'
		});
		expect(lookThrough([{ ticker: 'N', amount: 100 }], 'EUR', companies, s, perEur).marketValueDates).toBeNull();
	});
	it('a listed fund without data adds nothing and is not split by country', () => {
		const r = lookThrough([{ ticker: 'F', amount: 100 }], 'EUR', companies, { A: snaps.A }, perEur);
		expect(r.perHolding[0]).toMatchObject({ kind: 'fund', reason: 'no-market-data' });
		expect(r.unsplit).toBe(1);
		expect(r.transition).toBe(100);
	});
});

describe('zero reasons', () => {
	const one = (ticker: string, s: Record<string, CompanySnapshot>) => lookThrough([{ ticker, amount: 100 }], 'EUR', companies, s, perEur).perHolding[0];
	it('names holdings outside the list', () => expect(one('OTHER', snaps)).toMatchObject({ kind: 'other', reason: 'not-in-list', ownedW: 0 }));
	it('tells a missing sourced figure from one that does not apply', () => {
		expect(one('A', { A: snap('A', { builtGw: null, pipelineGw: null }) }).reason).toBe('no-figure');
		expect(one('A', { A: snap('A', { builtGw: 0, pipelineGw: 0 }) }).reason).toBe('not-applicable');
		expect(one('G', { G: snap('G', { builtGw: 0, pipelineGw: 0, storageGwhPerYear: 0 }) }).reason).toBe('not-applicable');
		// A grid builder's capacity figure is never counted, whatever the snapshot holds.
		expect(one('G', { G: snap('G', { builtGw: 5, pipelineGw: 0 }) })).toMatchObject({ reason: 'not-applicable', ownedW: 0, shippedWPerYear: 0 });
	});
	it('says when no holding of a fund can be looked through', () => {
		const f = snap('F', { fund: { holdings: [{ ticker: 'Z', weight: 0.5 }], mix: {}, regions: {}, source: null } });
		expect(one('F', { F: f }).reason).toBe('fund-none');
		const g = snap('F', { fund: { holdings: [{ ticker: 'A', weight: 0.5 }], mix: {}, regions: {}, source: null } });
		expect(one('F', { F: g, A: snap('A', { builtGw: null, pipelineGw: null }) }).reason).toBe('no-figure');
	});
});

describe('figure bases', () => {
	const basis = { A: { owned_gw: 'consolidated' as const }, N: { owned_gw: 'pro_rata' as const, pipeline_gw: 'pro_rata' as const } };
	it('count consolidated owned capacity as reported, in owned watts and the ranking measure, and tag it', () => {
		const r = lookThrough([{ ticker: 'A', amount: 1000 }], 'EUR', companies, snaps, perEur, { basis });
		expect(r.ownedW).toBeCloseTo(2500);
		expect(r.wattsPer1000Eur).toBeCloseTo(2500);
		expect(r.pipelineW).toBeCloseTo(5000);
		expect(r.perHolding[0]).toMatchObject({ reason: null, bases: { owned_gw: { consolidated: r.ownedW } } });
		expect(sp(holdingLine(r.perHolding[0]))).toBe("2.50 kW owned (consolidated, includes partners' shares) · 5.00 kW pipeline");
	});
	it('give the same watts with or without bases', () => {
		const holdings = [{ ticker: 'A', amount: 1000 }, { ticker: 'F', amount: 1000 }, { ticker: 'N', amount: 500 }];
		const all = { ...snaps, N: snap('N') };
		const tagged = lookThrough(holdings, 'EUR', companies, all, perEur, { basis });
		const plain = lookThrough(holdings, 'EUR', companies, all, perEur);
		for (const k of ['ownedW', 'shippedWPerYear', 'pipelineW', 'storageWhPerYear', 'wattsPer1000Eur'] as const) expect(tagged[k]).toBe(plain[k]);
	});
	it("count a fund's consolidated holdings and tag the fund's line with them", () => {
		const r = lookThrough([{ ticker: 'F', amount: 1000 }], 'EUR', companies, snaps, perEur, { basis });
		expect(r.ownedW).toBeCloseTo(1250);
		expect(r.perHolding[0].bases).toEqual({ owned_gw: { consolidated: r.ownedW } });
		expect(sp(holdingLine(r.perHolding[0]))).toBe("1.25 kW owned (consolidated, includes partners' shares) · 2.50 kW pipeline");
	});
	it("say which part of a fund's watts comes from figures of each basis", () => {
		const fund = { holdings: [{ ticker: 'A', weight: 0.25 }, { ticker: 'N', weight: 0.25 }, { ticker: 'B', weight: 0.5 }], mix: {}, regions: {}, source: null };
		const all = { ...snaps, F: snap('F', { consensus: null, fund }), N: snap('N'), B: snap('B') };
		const r = lookThrough([{ ticker: 'F', amount: 1000 }], 'EUR', { ...companies, B: co('B', 'own', ['840']) }, all, perEur, { basis });
		expect(r.perHolding[0].bases?.owned_gw?.consolidated).toBeCloseTo(625);
		expect(sp(holdingLine(r.perHolding[0]))).toBe(
			"2.50 kW owned (partly consolidated, includes partners' shares; partly pro rata) · 5.00 kW pipeline (partly pro rata)"
		);
		// Mock figures carry no bases, so no tag.
		expect(lookThrough([{ ticker: 'F', amount: 1000 }], 'EUR', companies, snaps, perEur).perHolding[0].bases).toBeUndefined();
	});
	it('give the part of owned watts from consolidated figures, held directly or through a fund', () => {
		const all = { ...snaps, N: snap('N') };
		const r = lookThrough([{ ticker: 'A', amount: 1000 }, { ticker: 'F', amount: 1000 }, { ticker: 'N', amount: 1000 }], 'EUR', companies, all, perEur, { basis });
		// A directly (2,500 W) and half of F through A (1,250 W); N is pro rata.
		expect(r.ownedConsolidatedW).toBeCloseTo(3750);
		expect(r.ownedW).toBeCloseTo(6250);
		expect(lookThrough([{ ticker: 'N', amount: 1000 }], 'EUR', companies, all, perEur, { basis }).ownedConsolidatedW).toBe(0);
		expect(lookThrough([{ ticker: 'A', amount: 1000 }], 'EUR', companies, all, perEur).ownedConsolidatedW).toBe(0);
	});
	it('tag pro-rata figures', () => {
		const r = lookThrough([{ ticker: 'N', amount: 1000 }], 'EUR', companies, { N: snap('N') }, perEur, { basis });
		expect(r.ownedW).toBeCloseTo(2500);
		expect(sp(holdingLine(r.perHolding[0]))).toBe('2.50 kW owned (pro rata) · 5.00 kW pipeline (pro rata)');
	});
});

describe('holdingLine', () => {
	const z = { ownedW: 0, shippedWPerYear: 0, pipelineW: 0, storageWhPerYear: 0 };
	it('names what a holding adds, owned and shipped apart', () => {
		expect(sp(holdingLine({ kind: 'company', reason: null, ...z, ownedW: 420, pipelineW: 1100 }))).toBe('420 W owned · 1.10 kW pipeline');
		expect(sp(holdingLine({ kind: 'company', reason: null, ...z, shippedWPerYear: 2500, storageWhPerYear: 30 }))).toBe('2.50 kW shipped a year · 30 Wh storage a year');
		expect(sp(holdingLine({ kind: 'company', reason: null, ...z }))).toBe('0 W');
	});
	it('says why a holding adds nothing', () => {
		expect(holdingLine({ kind: 'company', reason: 'exchange-not-covered', ...z }, 'Copenhagen')).toBe('0 W: the market data provider does not cover Copenhagen listings');
		expect(holdingLine({ kind: 'other', reason: 'not-in-list', ...z })).toBe("0 W: not in Leyden's list");
		expect(holdingLine({ kind: 'company', reason: 'no-figure', ...z })).toBe('0 W: no sourced capacity figure');
	});
	it('tags figures with their basis, saying what consolidated means at its first tag only', () => {
		expect(sp(holdingLine({ kind: 'company', reason: null, ...z, storageWhPerYear: 30, bases: { storage_gwh_per_year: { lower_bound: 30 } } }))).toBe('30 Wh storage a year (lower bound)');
		const both = { owned_gw: { consolidated: 420 }, pipeline_gw: { consolidated: 1100 } };
		expect(sp(holdingLine({ kind: 'company', reason: null, ...z, ownedW: 420, pipelineW: 1100, bases: both }))).toBe(
			"420 W owned (consolidated, includes partners' shares) · 1.10 kW pipeline (consolidated)"
		);
		// A tag only follows a figure the holding adds.
		expect(sp(holdingLine({ kind: 'company', reason: null, ...z, pipelineW: 1100, bases: { owned_gw: { consolidated: 5 } } }))).toBe('1.10 kW pipeline');
	});
});

describe('regions', () => {
	it('weights companies by their split by country and keeps the rest apart as not split', () => {
		const r = lookThrough([{ ticker: 'A', amount: 1000 }, { ticker: 'N', amount: 1000 }], 'EUR', companies, snaps, perEur, {
			regionShares: { A: { '840': 0.6, EU: 0.3 } }
		});
		expect(r.regions['840']).toBeCloseTo(0.3);
		expect(r.regions.EU).toBeCloseTo(0.15);
		// A's unassigned 10% and all of N, which has no split.
		expect(r.unsplit).toBeCloseTo(0.55);
	});
	it('never splits a company equally across its countries', () => {
		const r = lookThrough([{ ticker: 'A', amount: 1000 }], 'EUR', companies, snaps, perEur);
		expect(r.regions).toEqual({ '156': 0, '840': 0, EU: 0, '356': 0, R: 0 });
		expect(r.unsplit).toBe(1);
	});
	it("takes funds from the issuer's country weights", () => {
		const r = lookThrough([{ ticker: 'F', amount: 1000 }], 'EUR', companies, snaps, perEur);
		expect(r.regions['840']).toBe(1);
		expect(r.unsplit).toBe(0);
	});
	it('is all zero with nothing in the transition', () => {
		const r = lookThrough([{ ticker: 'OTHER', amount: 10 }], 'EUR', companies, snaps, perEur);
		expect(r.unsplit).toBe(0);
	});
});

describe('area mix of funds (B4-1)', () => {
	const read = (f: string) => readFileSync(new URL(`../../../data/${f}`, import.meta.url), 'utf8');
	const ds = buildDataset({
		sources: read('sources.csv'), countries: read('countries.csv'), world: read('world.csv'), fx: read('fx.csv'), companies: read('companies.csv'),
		capacity: read('company-capacity.csv'), companyCountries: read('company-countries.csv'), fundHoldings: read('fund-holdings.csv'), fundCountries: read('fund-countries.csv')
	});
	const all = Object.fromEntries(ds.companies.map((c) => [c.ticker, c]));
	const icln = fundLookThrough(ds.funds.ICLN, all);
	const listed = Object.values(icln.mix).reduce((a, b) => a + b, 0);

	it("keeps the part of ICLN outside Leyden's list apart as not classified by area", () => {
		expect(listed).toBeGreaterThan(0.1);
		expect(listed).toBeLessThan(0.9);
		const r = lookThrough([{ ticker: 'ICLN', amount: 10_000 }], 'EUR', all, { ICLN: snap('ICLN', { fund: icln }) }, perEur);
		expect(r.unclassified).toBeCloseTo(10_000 * (1 - listed));
		const areas = Object.values(r.byArea).reduce((a, b) => a + b, 0);
		expect(areas + r.unclassified).toBeCloseTo(r.transition);
	});
	it('compares the mix with targets over the classified part only, so shares add up to 100% and amounts balance', () => {
		const r = lookThrough([{ ticker: 'ICLN', amount: 10_000 }], 'EUR', all, { ICLN: snap('ICLN', { fund: icln }) }, perEur);
		const rows = compareMix(r.byArea, r.transition, STARTING_TARGETS, r.unclassified);
		expect(rows.reduce((a, x) => a + x.currentPct, 0)).toBeCloseTo(100);
		expect(rows.reduce((a, x) => a + x.toMatch, 0)).toBeCloseTo(0);
		expect(rows.some((x) => x.status === 'over')).toBe(true);
	});
	it("uses the issuer's mix and regions without a snapshot of the fund, and the holdings' market values, so it needs no price of its own", () => {
		const r = lookThrough([{ ticker: 'ICLN', amount: 10_000 }], 'EUR', all, {}, perEur, { sourced: { ICLN: { fund: icln, pipelineGw: null, storageGwhPerYear: null } } });
		const priced = lookThrough([{ ticker: 'ICLN', amount: 10_000 }], 'EUR', all, { ICLN: snap('ICLN', { fund: icln }) }, perEur);
		expect(r.byArea).toEqual(priced.byArea);
		expect(r.regions).toEqual(priced.regions);
		expect(r.unsplit).toBeCloseTo(priced.unsplit);
		expect(r.unclassified).toBeCloseTo(priced.unclassified);
		expect(r.perHolding[0]).toMatchObject({ kind: 'fund', reason: 'fund-none', ownedW: 0 });
		const owner = { IBE: snap('IBE', { marketCapUsdBn: 100, builtGw: 40 }) };
		const unpriced = lookThrough([{ ticker: 'ICLN', amount: 10_000 }], 'EUR', all, owner, perEur, { sourced: { ICLN: { fund: icln, pipelineGw: null, storageGwhPerYear: null } } });
		const weight = icln.holdings.find((h) => h.ticker === 'IBE')!.weight;
		expect(unpriced.ownedW).toBeCloseTo(((convert(10_000, 'EUR', 'USD', perEur) * weight) / 100e9) * 40e9);
		expect(unpriced.perHolding[0].reason).toBeNull();
		expect(unpriced.noMarketValue.count).toBe(0);
	});
	describe('broad funds', () => {
		const sourced = (t: string) => ({ sourced: { [t]: { fund: fundLookThrough(ds.funds[t], all), pipelineGw: null, storageGwhPerYear: null } } });
		it('count as in the transition only with their part in listed companies', () => {
			const r = lookThrough([{ ticker: 'EUNL', amount: 10_000 }], 'EUR', all, {}, perEur, sourced('EUNL'));
			const part = ds.funds.EUNL.holdings.reduce((a, h) => a + h.weight, 0);
			expect(part).toBeLessThan(0.1);
			expect(r.total).toBe(10_000);
			expect(r.transition).toBeCloseTo(10_000 * part);
			expect(Object.values(r.byArea).reduce((a, b) => a + b, 0)).toBeCloseTo(r.transition);
			expect(r.unclassified).toBeCloseTo(0);
			expect(r.byHorizon.other).toBeCloseTo(10_000 * (1 - part));
			expect(Object.values(r.byHorizon).reduce((a, b) => a + b, 0)).toBeCloseTo(10_000);
		});
		it("take their regions from those companies, not from the whole fund's countries", () => {
			const r = lookThrough([{ ticker: 'EUNL', amount: 10_000 }], 'EUR', all, {}, perEur, { ...sourced('EUNL'), regionShares: { IBE: { EU: 0.5, '840': 0.25 } } });
			const ibe = ds.funds.EUNL.holdings.find((h) => h.ticker === 'IBE')!.weight;
			const part = ds.funds.EUNL.holdings.reduce((a, h) => a + h.weight, 0);
			expect(r.regions.EU).toBeCloseTo((ibe * 0.5) / part);
			expect(Object.values(r.regions).reduce((a, b) => a + b, 0) + r.unsplit).toBeCloseTo(1);
		});
	});
	it('a fund whose issuer gives no country weights takes its regions from its listed companies', () => {
		const fund = fundLookThrough(ds.funds.S0LR, all);
		expect(fund.regions).toEqual({});
		const r = lookThrough([{ ticker: 'S0LR', amount: 1000 }], 'EUR', all, {}, perEur, { sourced: { S0LR: { fund, pipelineGw: null, storageGwhPerYear: null } }, regionShares: { FSLR: { '840': 0.9 } } });
		expect(r.regions['840']).toBeCloseTo(fund.holdings.find((h) => h.ticker === 'FSLR')!.weight * 0.9);
		expect(r.transition).toBe(1000);
		expect(Object.values(r.regions).reduce((a, b) => a + b, 0) + r.unsplit).toBeCloseTo(1);
	});
	it('counts a fund without any holdings data as not classified by area', () => {
		const r = lookThrough([{ ticker: 'F', amount: 100 }, { ticker: 'A', amount: 100 }], 'EUR', companies, { A: snaps.A }, perEur);
		expect(r.unclassified).toBe(100);
		expect(r.byArea.own).toBe(100);
	});
	it('a mix that covers the whole fund leaves nothing unclassified', () => {
		expect(lookThrough([{ ticker: 'F', amount: 1000 }], 'EUR', companies, snaps, perEur).unclassified).toBeCloseTo(0);
	});
});

describe('pipeline and storage sums: unknown is not zero (I4-5)', () => {
	const S = co('S', 'sto', ['840']);
	const cos = { ...companies, S, T: co('T', 'sto', ['840']) };
	it('counts holdings with a figure and those of them that add to it, directly and through funds', () => {
		const s = { ...snaps, S: snap('S', { builtGw: 0, pipelineGw: 0, storageGwhPerYear: 5 }), T: snap('T', { marketCapUsdBn: null, pipelineGw: 0, storageGwhPerYear: 3 }) };
		const r = lookThrough([{ ticker: 'S', amount: 100 }, { ticker: 'T', amount: 100 }, { ticker: 'A', amount: 100 }, { ticker: 'F', amount: 100 }, { ticker: 'OTHER', amount: 100 }], 'EUR', cos, s, perEur);
		expect(r.cover.storage).toEqual({ holdings: 2, valued: 1 });
		// A directly and through F.
		expect(r.cover.pipeline).toEqual({ holdings: 2, valued: 2 });
	});
	it("uses the sourced figure of a holding the provider has no data for, so its storage is not read as none", () => {
		const r = lookThrough([{ ticker: 'S', amount: 100 }], 'EUR', cos, {}, perEur, { sourced: { S: { fund: null, pipelineGw: 0, storageGwhPerYear: 121 } } });
		expect(r.storageWhPerYear).toBe(0);
		expect(r.cover.storage).toEqual({ holdings: 1, valued: 0 });
		expect(r.cover.pipeline).toEqual({ holdings: 0, valued: 0 });
	});
	it('says "No data" when none adds, how many it comes from when some do, and nothing when all do or none has a figure', () => {
		expect(metricSum({ holdings: 3, valued: 0 }, 'a storage figure')).toEqual({ noData: true, note: '3 holdings with a storage figure have no market value.' });
		expect(metricSum({ holdings: 1, valued: 0 }, 'a storage figure').note).toBe('1 holding with a storage figure has no market value.');
		expect(metricSum({ holdings: 3, valued: 1 }, 'a pipeline figure')).toEqual({ noData: false, note: 'From 1 of 3 holdings with a pipeline figure; the rest have no market value.' });
		expect(metricSum({ holdings: 2, valued: 2 }, 'a storage figure')).toEqual({ noData: false, note: null });
		expect(metricSum({ holdings: 0, valued: 0 }, 'a storage figure')).toEqual({ noData: false, note: null });
	});
});

describe('fundLookedThrough', () => {
	const fund = (holdings: { ticker: string; weight: number }[]) => ({ holdings, mix: {}, regions: {}, source: null });
	it('sums the weights of holdings with a market value', () => {
		const s = { A: { marketCapUsdBn: 5 }, B: { marketCapUsdBn: 1 }, P: { marketCapUsdBn: null }, Q: { marketCapUsdBn: 0 } };
		const f = fund([{ ticker: 'A', weight: 0.2 }, { ticker: 'B', weight: 0.16 }, { ticker: 'P', weight: 0.1 }, { ticker: 'Q', weight: 0.1 }, { ticker: 'Z', weight: 0.3 }]);
		expect(fundLookedThrough(f, s)).toBeCloseTo(0.36);
	});
	it('is 0 without known holdings and never above 1', () => {
		expect(fundLookedThrough(fund([]), snaps)).toBe(0);
		expect(fundLookedThrough(fund([{ ticker: 'constructor', weight: 0.5 }]), snaps)).toBe(0);
		expect(fundLookedThrough(fund([{ ticker: 'A', weight: 0.7 }, { ticker: 'A', weight: 0.7 }]), snaps)).toBe(1);
		expect(fundLookedThrough(fund([{ ticker: 'A', weight: -0.2 }, { ticker: 'A', weight: NaN }]), snaps)).toBe(0);
	});
	it('agrees with the look-through: a holding with a price but no market value is not looked through', () => {
		const s = { ...snaps, F: snap('F', { fund: { holdings: [{ ticker: 'A', weight: 0.5 }, { ticker: 'N', weight: 0.2 }], mix: {}, regions: {}, source: null } }), N: snap('N', { marketCapUsdBn: null }) };
		const r = lookThrough([{ ticker: 'F', amount: 1000 }], 'EUR', companies, s, perEur);
		expect(r.funds).toEqual([{ ticker: 'F', coverage: 0.5, broad: false }]);
	});
	it('is reported once per fund held in the look-through', () => {
		const r = lookThrough([{ ticker: 'F', amount: 500 }, { ticker: 'A', amount: 100 }, { ticker: 'F', amount: 500 }], 'EUR', companies, snaps, perEur);
		expect(r.funds).toEqual([{ ticker: 'F', coverage: 0.5, broad: false }]);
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
