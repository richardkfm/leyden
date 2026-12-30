import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Company } from '#lib/data.ts';
import { MARKET_VALUE_MAX_AGE_DAYS } from '#lib/market.ts';
import { AlphaVantageProvider, type CacheFile, parseOverview, parseWeekly, symbolFor, toConsensus } from './alphavantage.ts';

const co = (ticker: string, exchange: string, over: Partial<Company> = {}): Company => ({ ticker, name: ticker, exchange, currency: 'USD', group: 'sol', role: '', countries: ['840'], sourceId: 's', ...over });

const weeklyJson = (closes: Record<string, number>) => ({
	'Meta Data': { '2. Symbol': 'X' },
	'Weekly Time Series': Object.fromEntries(Object.entries(closes).map(([d, c]) => [d, { '1. open': '1', '4. close': String(c) }]))
});
const overviewJson = {
	Symbol: 'FSLR', Currency: 'USD', MarketCapitalization: '20000000000', AnalystTargetPrice: '260.31',
	AnalystRatingStrongBuy: '3', AnalystRatingBuy: '10', AnalystRatingHold: '11', AnalystRatingSell: '1', AnalystRatingStrongSell: '1'
};

describe('Alpha Vantage parsing', () => {
	it('maps exchanges to symbols and leaves uncovered ones out', () => {
		expect(symbolFor(co('FSLR', 'Nasdaq'))).toBe('FSLR');
		expect(symbolFor(co('ENR', 'Xetra'))).toBe('ENR.DEX');
		expect(symbolFor(co('300750', 'Shenzhen'))).toBe('300750.SHZ');
		expect(symbolFor(co('VWS', 'Copenhagen'))).toBeNull();
	});
	it('reads weekly closes oldest first and drops bad rows', () => {
		const p = parseWeekly(weeklyJson({ '2026-12-03': 274.67, '2026-11-27': 248.08, bad: 1, '2026-11-20': 0 }));
		expect(p).toEqual([{ date: '2026-11-27', close: 248.08 }, { date: '2026-12-03', close: 274.67 }]);
		expect(parseWeekly({ 'Error Message': 'Invalid API call' })).toBeNull();
	});
	it('tells the daily limit from other notices', () => {
		expect(() => parseWeekly({ Information: 'We have detected your API key and our standard API rate limit is 25 requests per day.' })).toThrow(/rate limit/);
		expect(() => parseOverview({ Information: 'This is a premium endpoint.' })).toThrow(/premium/);
	});
	it('reads market value and groups ratings into buy, hold and sell', () => {
		const ov = parseOverview(overviewJson)!;
		expect(ov.marketCap).toBe(2e10);
		expect(toConsensus(ov, 'USD')).toEqual({ analysts: 26, buy: 13, hold: 11, sell: 2, targetLow: null, targetMean: 260.31, targetHigh: null });
		// A target in another currency than the price (e.g. a listing abroad) is not compared.
		expect(toConsensus(ov, 'EUR')).toBeNull();
		expect(parseOverview({})).toBeNull();
		const none = parseOverview({ ...overviewJson, AnalystTargetPrice: 'None', MarketCapitalization: 'None' })!;
		expect(none.marketCap).toBeNull();
		expect(toConsensus(none, 'USD')).toBeNull();
	});
});

describe('AlphaVantageProvider', () => {
	const companies = [co('FSLR', 'Nasdaq'), co('ENR', 'Xetra', { currency: 'EUR' }), co('VWS', 'Copenhagen', { currency: 'DKK' })];
	const perEur = { EUR: 1, USD: 1.1, DKK: 7.5 };

	function setup(respond: (url: URL) => unknown) {
		const calls: string[] = [];
		let now = new Date('2026-12-04T10:00:00Z');
		const cacheFile = join(mkdtempSync(join(tmpdir(), 'leyden-av-')), 'market.json');
		const opts = {
			apiKey: 'KEY',
			cacheFile,
			perEur,
			dailyCalls: 3,
			capacity: () => ({ builtGw: 1, pipelineGw: 2, storageGwhPerYear: 0, plan: null, fund: null, capacitySourceIds: ['s'] }),
			now: () => now,
			log: () => {},
			fetch: (async (input: string | URL | Request) => {
				const url = new URL(String(input));
				calls.push(`${url.searchParams.get('function')} ${url.searchParams.get('symbol')}`);
				const body = respond(url);
				return body instanceof Response ? body : new Response(JSON.stringify(body));
			}) as typeof fetch
		};
		const p = new AlphaVantageProvider(companies, opts);
		const cache = () => JSON.parse(readFileSync(cacheFile, 'utf8')) as CacheFile;
		return { p, calls, cacheFile, cache, opts, advance: (h: number) => (now = new Date(now.getTime() + h * 3_600_000)) };
	}

	it('covers the listings it has a symbol for', () => {
		const { p } = setup(() => ({}));
		expect(companies.map((c) => p.covers(c))).toEqual([true, true, false]);
	});

	const closes = { '2025-11-28': 100, '2025-12-05': 110, '2026-11-27': 120, '2026-12-03': 150 };
	const respond = (url: URL) => (url.searchParams.get('function') === 'OVERVIEW' ? (url.searchParams.get('symbol') === 'FSLR' ? overviewJson : {}) : weeklyJson(closes));

	it('shows no data before the first fetch and never calls for uncovered exchanges', async () => {
		const { p, calls } = setup(respond);
		expect(await p.snapshot(companies[0])).toBeNull();
		expect(await p.history(companies[0], 253)).toEqual([]);
		while (await p.refreshOne());
		expect(calls).toHaveLength(3);
		expect(calls.every((c) => !c.includes('VWS'))).toBe(true);
		expect(await p.snapshot(companies[2])).toBeNull();
	});

	it('keeps to the daily budget, fetches prices first, and resets the next day', async () => {
		const { p, calls, advance } = setup(respond);
		while (await p.refreshOne());
		expect(calls).toEqual(['TIME_SERIES_WEEKLY FSLR', 'TIME_SERIES_WEEKLY ENR.DEX', 'OVERVIEW FSLR']);
		advance(16);
		while (await p.refreshOne());
		// Next UTC day: the last overview, then nothing is due until the prices are 20 hours old.
		expect(calls.slice(3)).toEqual(['OVERVIEW ENR.DEX']);
	});

	it('builds a snapshot from cached prices and overview, and persists the cache', async () => {
		const { p, cacheFile, opts } = setup(respond);
		while (await p.refreshOne());
		const s = (await p.snapshot(companies[0]))!;
		expect(s).toMatchObject({ price: 150, priceYearAgo: 100, asOf: '2026-12-03', marketCapUsdBn: 20, gain2030Pct: null, builtGw: 1, capacitySourceIds: ['s'] });
		expect(s.consensus?.targetMean).toBe(260.31);
		expect((await p.history(companies[0], 21)).map((x) => x.close)).toEqual([120, 150]);
		expect(readFileSync(cacheFile, 'utf8')).not.toContain('KEY');
		// A restarted server reads the same cache without calling.
		const again = new AlphaVantageProvider(companies, { ...opts, dailyCalls: 0 });
		expect(await again.snapshot(companies[0])).toEqual(s);
	});

	it('dates the market value and leaves out an overview older than the set age, with the reason (I4-4)', async () => {
		const { p, advance } = setup(respond);
		while (await p.refreshOne());
		expect(await p.snapshot(companies[0])).toMatchObject({ marketCapUsdBn: 20, marketValueAsOf: '2026-12-04', marketValueTooOld: false });
		// No refresh in between, as with a lapsed key: the cached overview ages past the limit, and then gives no market
		// value and no analyst figures, while the price is still shown.
		advance(MARKET_VALUE_MAX_AGE_DAYS * 24 - 1);
		expect(await p.snapshot(companies[0])).toMatchObject({ marketCapUsdBn: 20, marketValueTooOld: false });
		advance(12);
		const old = (await p.snapshot(companies[0]))!;
		expect(old).toMatchObject({ price: 150, marketCapUsdBn: null, consensus: null, marketValueAsOf: '2026-12-04', marketValueTooOld: true });
	});

	it('converts the market value to dollars, and leaves it out without an exchange rate', async () => {
		const cap = async (currency: string) => {
			const { p } = setup((url) => (url.searchParams.get('function') === 'OVERVIEW' ? { ...overviewJson, Currency: currency } : weeklyJson(closes)));
			while (await p.refreshOne());
			return (await p.snapshot(companies[0]))?.marketCapUsdBn;
		};
		expect(await cap('EUR')).toBe(22);
		expect(await cap('XYZ')).toBeNull();
	});

	it('keeps the market value unrounded, so the stake is exact and a small company keeps its value (B4-4)', async () => {
		const cap = async (marketCap: string) => {
			const { p } = setup((url) => (url.searchParams.get('function') === 'OVERVIEW' ? { ...overviewJson, MarketCapitalization: marketCap } : weeklyJson(closes)));
			while (await p.refreshOne());
			return (await p.snapshot(companies[0]))?.marketCapUsdBn;
		};
		expect(await cap('1249000000')).toBeCloseTo(1.249, 9);
		expect(await cap('40000000')).toBeCloseTo(0.04, 9);
	});

	it('stops for the day when the API reports its limit', async () => {
		const { p, calls } = setup(() => ({ Information: 'Our standard API rate limit is 25 requests per day.' }));
		while (await p.refreshOne());
		expect(calls).toHaveLength(1);
		expect(await p.snapshot(companies[0])).toBeNull();
	});

	it('backs off a failing symbol so it cannot use up the budget of the others', async () => {
		const { p, calls, cache, advance } = setup((url) =>
			url.searchParams.get('symbol') === 'FSLR' ? new Response('<html>Bad gateway</html>', { status: 502 }) : respond(url)
		);
		while (await p.refreshOne());
		// FSLR failed once and waits; the budget went to ENR.DEX.
		expect(calls).toEqual(['TIME_SERIES_WEEKLY FSLR', 'TIME_SERIES_WEEKLY ENR.DEX', 'OVERVIEW FSLR']);
		expect(await p.snapshot(companies[1])).not.toBeNull();
		expect(cache().failed).toMatchObject({ 'weekly FSLR': { count: 1 }, 'overview FSLR': { count: 1 } });
		// A day later (budget reset), FSLR is retried once per job; the waits then double.
		advance(24);
		while (await p.refreshOne());
		expect(calls.slice(3)).toEqual(['TIME_SERIES_WEEKLY FSLR', 'OVERVIEW FSLR', 'OVERVIEW ENR.DEX']);
		expect(cache().failed?.['weekly FSLR']?.count).toBe(2);
	});

	it('clears the failure once the symbol answers again, and does not count network errors as calls', async () => {
		let down = true;
		const { p, calls, cache, advance } = setup((url) => {
			if (down) throw new TypeError('fetch failed');
			return respond(url);
		});
		expect(await p.refreshOne()).toBe(true);
		expect(cache()).toMatchObject({ calls: 0, failed: { 'weekly FSLR': { count: 1 } } });
		down = false;
		advance(1);
		while (await p.refreshOne());
		expect(calls.filter((c) => c === 'TIME_SERIES_WEEKLY FSLR')).toHaveLength(2);
		expect(cache().failed?.['weekly FSLR']).toBeUndefined();
		expect(await p.snapshot(companies[0])).not.toBeNull();
	});

	it('spreads a free key over 27 symbols: prices refreshed about every 30 hours, overviews about every 10 days', async () => {
		const many = Array.from({ length: 27 }, (_, i) => co(`S${i}`, 'NYSE'));
		let now = new Date('2026-12-04T00:00:00Z');
		const cacheFile = join(mkdtempSync(join(tmpdir(), 'leyden-av-')), 'market.json');
		const perDay: Record<string, number> = {};
		const p = new AlphaVantageProvider(many, {
			apiKey: 'KEY',
			cacheFile,
			perEur,
			dailyCalls: 25,
			capacity: () => ({ builtGw: null, pipelineGw: null, storageGwhPerYear: null, plan: null, fund: null, capacitySourceIds: [] }),
			now: () => now,
			log: () => {},
			fetch: (async (input: string | URL | Request) => {
				const day = now.toISOString().slice(0, 10);
				perDay[day] = (perDay[day] ?? 0) + 1;
				return new Response(JSON.stringify(new URL(String(input)).searchParams.get('function') === 'OVERVIEW' ? overviewJson : weeklyJson(closes)));
			}) as typeof fetch
		});
		const oldest = { weekly: 0, overview: 0 };
		const HOUR = 3_600_000;
		// 40 days, one tick a minute; ages are measured hourly over the last 10, once the first fetches have spread out
		// (in the first weeks of a fresh cache they reach about 37 hours and 13 days).
		for (let minute = 0; minute < 60 * 24 * 40; minute++) {
			await p.refreshOne();
			now = new Date(now.getTime() + 60_000);
			if (minute < 60 * 24 * 30 || minute % 60) continue;
			const c = JSON.parse(readFileSync(cacheFile, 'utf8')) as CacheFile;
			for (const kind of ['weekly', 'overview'] as const)
				for (const e of Object.values(c[kind])) oldest[kind] = Math.max(oldest[kind], now.getTime() - Date.parse(e.at));
		}
		expect(Math.max(...Object.values(perDay))).toBe(25);
		expect(oldest.weekly).toBeLessThanOrEqual(32 * HOUR);
		expect(oldest.overview).toBeLessThanOrEqual(11 * 24 * HOUR);
	});
});

describe('market value from shares issued (roadmap 5.1)', () => {
	const NOW = '2026-12-04T10:00:00Z';
	const enr = co('ENR', 'Xetra', { currency: 'EUR' }), vws = co('VWS', 'Copenhagen', { currency: 'DKK' }), fslr = co('FSLR', 'Nasdaq');
	const share = (count: number) => ({ count, asOf: '2025-12-31', sourceId: 'ar', note: '' });
	const at = '2026-12-01T06:00:00Z';

	function provider(cache: Partial<CacheFile>, files: Record<string, { price: number; usd: number; asOf: string }> = {}) {
		const cacheFile = join(mkdtempSync(join(tmpdir(), 'leyden-av-')), 'market.json');
		writeFileSync(cacheFile, JSON.stringify({ day: '', calls: 0, weekly: {}, overview: {}, ...cache }));
		return new AlphaVantageProvider([enr, vws, fslr], {
			apiKey: '', cacheFile, dailyCalls: 0, perEur: { EUR: 1, USD: 1.25, DKK: 7.5 }, now: () => new Date(NOW),
			capacity: () => ({ builtGw: 1, pipelineGw: 2, storageGwhPerYear: 0, plan: null, fund: null, capacitySourceIds: [] }),
			shares: { ENR: share(800_000_000), VWS: share(1_000_000_000), FSLR: share(1) },
			prices: { get: (t) => files[t] }
		});
	}
	const weekly = (date: string, close: number) => ({ at, data: [{ date, close }] });

	it('multiplies the shares by the last weekly close when there is no overview, dated by the price', async () => {
		const s = await provider({ weekly: { 'ENR.DEX': weekly('2026-11-27', 100) }, overview: { 'ENR.DEX': { at, data: null } } }).snapshot(enr);
		// 800 million x EUR 100 at 1.25 dollars a euro.
		expect(s).toMatchObject({ marketCapUsdBn: 100, marketValueAsOf: '2026-11-27', marketValueTooOld: false, marketValueShares: { count: 800_000_000, asOf: '2025-12-31', sourceId: 'ar' }, priceFromFile: false });
	});
	it("keeps the provider's own market value when it has one", async () => {
		const overview = { FSLR: { at, data: { currency: 'USD', marketCap: 2e10, targetMean: null, ratings: null } } };
		const s = await provider({ weekly: { FSLR: weekly('2026-11-27', 200) }, overview }).snapshot(fslr);
		expect(s).toMatchObject({ marketCapUsdBn: 20, marketValueShares: null, marketValueAsOf: '2026-12-01' });
	});
	it('uses a price file where the exchange is not covered, without a history', async () => {
		const p = provider({}, { VWS: { price: 140, usd: 20, asOf: '2026-11-30' } });
		expect(p.covers(vws)).toBe(true);
		expect(await p.snapshot(vws)).toMatchObject({ price: 140, currency: 'DKK', priceYearAgo: null, marketCapUsdBn: 20, marketValueAsOf: '2026-11-30', priceFromFile: true, consensus: null });
		expect(await p.history(vws, 253)).toEqual([]);
		expect(provider({}).covers(vws)).toBe(false);
	});
	it('does not use a price more than 60 days old', async () => {
		const s = await provider({}, { VWS: { price: 140, usd: 20, asOf: '2026-09-30' } }).snapshot(vws);
		expect(s).toMatchObject({ marketCapUsdBn: null, marketValueTooOld: true, marketValueAsOf: '2026-09-30', marketValueShares: null });
	});
	it('takes a newer price file when the weekly prices have stopped, and dates the analyst figures by the overview', async () => {
		const overview = { 'ENR.DEX': { at: '2026-11-10T06:00:00Z', data: { currency: 'EUR', marketCap: null, targetMean: 120, ratings: { strongBuy: 0, buy: 1, hold: 1, sell: 0, strongSell: 0 } } } };
		const cache = { weekly: { 'ENR.DEX': weekly('2026-08-28', 100) }, overview } as unknown as Partial<CacheFile>;
		const s = await provider(cache, { ENR: { price: 110, usd: 125, asOf: '2026-11-30' } }).snapshot(enr);
		expect(s).toMatchObject({ price: 110, priceFromFile: true, marketCapUsdBn: 100, marketValueAsOf: '2026-11-30', consensusAsOf: '2026-11-10', consensusTooOld: false });
		// An older file does not replace the weekly price, too old as it is.
		expect(await provider(cache, { ENR: { price: 90, usd: 100, asOf: '2026-08-01' } }).snapshot(enr)).toMatchObject({ price: 100, priceFromFile: false, marketValueTooOld: true });
		// A price file alone says nothing about analyst figures.
		expect(await provider({}, { VWS: { price: 140, usd: 20, asOf: '2026-09-30' } }).snapshot(vws)).toMatchObject({ marketValueTooOld: true, consensusTooOld: false, consensusAsOf: null });
	});
});
