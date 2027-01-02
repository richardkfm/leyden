import type { CapacityFigure, Company } from '#lib/data.ts';
import { builtMetric, companyCapacity } from '#lib/domain/capacity.ts';
import { shiftDays } from '#lib/domain/dates.ts';
import type { CompanySnapshot, FundLookThrough, PricePoint } from '#lib/market.ts';
import type { CapacityPart, MarketDataProvider } from './provider.ts';

/** Seeded PRNG (FNV-1a hash into mulberry32), so every ticker gets the same numbers every time. */
export function seeded(seed: string): () => number {
	let h = 2166136261;
	for (const ch of seed) {
		h ^= ch.charCodeAt(0);
		h = Math.imul(h, 16777619);
	}
	let a = h >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const between = (r: () => number, lo: number, hi: number) => lo + r() * (hi - lo);
const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

/** Rough price level per trading currency, so mock prices look plausible. */
const PRICE_LEVEL: Record<string, [number, number]> = {
	USD: [10, 250], EUR: [10, 120], DKK: [60, 900], CNY: [12, 280], HKD: [8, 120], INR: [500, 2000], KRW: [200_000, 450_000]
};

/**
 * Mock fundamentals per dollar of market value, as [low, high]: W of capacity (owned for owners, yearly shipments for
 * makers) and Wh of storage shipped a year. Rough real-world levels: utilities 0.2 to 0.4 W per dollar, module and
 * turbine makers 1 to 3 W (kept to the lower part, as yearly shipments are not capacity owned), storage makers 1 to 3 Wh a year.
 * Figures that do not apply to a group are then set to 0 by the same rule as real figures (companyCapacity).
 */
export const FUNDAMENTALS_PER_USD: Record<Company['group'], { w: [number, number]; wh: [number, number] }> = {
	own: { w: [0.2, 0.4], wh: [0, 0] },
	sol: { w: [1, 2], wh: [0, 0] },
	win: { w: [1, 1.5], wh: [0, 0] },
	sto: { w: [0, 0], wh: [1, 3] },
	grid: { w: [0, 0], wh: [0, 0] },
	fund: { w: [0, 0], wh: [0, 0] }
};

/** Generated mixes by kind of fund; a broad fund's covers only its small part in listed companies. */
const MIX: Record<'clean' | 'solar' | 'broad', FundLookThrough> = {
	clean: {
		holdings: [{ ticker: 'FSLR', weight: 0.08 }, { ticker: 'IBE', weight: 0.07 }, { ticker: 'VWS', weight: 0.05 }, { ticker: 'ENR', weight: 0.05 }, { ticker: 'ORSTED', weight: 0.04 }, { ticker: '300274', weight: 0.04 }, { ticker: 'NEE', weight: 0.03 }],
		mix: { sol: 0.3, win: 0.15, sto: 0.1, grid: 0.05, own: 0.4 },
		regions: { '840': 0.35, EU: 0.3, '156': 0.15, '356': 0.05, R: 0.15 },
		source: null
	},
	solar: {
		holdings: [{ ticker: 'FSLR', weight: 0.12 }, { ticker: '300274', weight: 0.06 }, { ticker: 'JKS', weight: 0.04 }, { ticker: '601012', weight: 0.04 }],
		mix: { sol: 0.88, sto: 0.07, own: 0.05 },
		regions: { '840': 0.4, '156': 0.3, EU: 0.15, '356': 0.05, R: 0.1 },
		source: null
	},
	broad: {
		holdings: [{ ticker: 'TSLA', weight: 0.012 }, { ticker: 'GEV', weight: 0.003 }, { ticker: 'NEE', weight: 0.003 }, { ticker: 'IBE', weight: 0.002 }],
		mix: { sto: 0.012, win: 0.003, own: 0.005 },
		regions: { '840': 0.65, EU: 0.1, '156': 0.03, '356': 0.02, R: 0.2 },
		source: null
	}
};
const mockFund = (c: Company) => (c.group !== 'fund' ? null : MIX[c.broad ? 'broad' : /solar/i.test(c.name) ? 'solar' : 'clean']);

export class MockProvider implements MarketDataProvider {
	readonly name = 'Mock data';
	readonly mock = true;
	readonly capacityMock = true;
	readonly priceInterval = 'day';
	readonly projection2030 = true;
	constructor(private readonly asOf: string) {}

	covers(): boolean {
		return true;
	}

	private closes(c: Company, n: number): number[] {
		const r = seeded('px:' + c.ticker);
		const [lo, hi] = PRICE_LEVEL[c.currency] ?? [10, 100];
		const last = between(r, lo, hi);
		const drift = (r() - 0.4) * 0.0014, vol = 0.011 + r() * 0.013;
		// Walk backwards from the last price so the series always ends at the snapshot price.
		const out = [last];
		for (let i = 1; i < n; i++) out.push(out[i - 1] / (1 + drift + (r() + r() + r() - 1.5) * vol));
		return out.reverse().map((v) => round(v, v >= 1000 ? 0 : 2));
	}

	async history(c: Company, tradingDays: number): Promise<PricePoint[]> {
		const closes = this.closes(c, tradingDays);
		const dates: string[] = [];
		for (let d = this.asOf; dates.length < tradingDays; d = shiftDays(d, -1)) {
			const wd = new Date(d).getUTCDay();
			if (wd !== 0 && wd !== 6) dates.push(d);
		}
		dates.reverse();
		return closes.map((close, i) => ({ date: dates[i], close }));
	}

	async snapshot(c: Company): Promise<CompanySnapshot> {
		const closes = this.closes(c, 253);
		const price = closes[closes.length - 1];
		const r = seeded('fund:' + c.ticker);
		const g = c.group;
		const cap = g === 'own' ? between(r, 10, 160) : g === 'sol' ? between(r, 2, 30) : g === 'win' ? between(r, 6, 40) : g === 'sto' ? between(r, 3, 160) : g === 'grid' ? between(r, 15, 40) : between(r, 2, 4);
		const n = Math.floor(between(r, 6, 36));
		const buy = Math.floor(n * between(r, 0.3, 0.8));
		const sell = Math.floor((n - buy) * r() * 0.5);
		const mean = price * between(r, 0.92, 1.42);
		const consensus = g === 'fund' ? null : { analysts: n, buy, hold: n - buy - sell, sell, targetLow: round(mean * between(r, 0.62, 0.82)), targetMean: round(mean), targetHigh: round(mean * between(r, 1.15, 1.5)) };
		return {
			ticker: c.ticker,
			currency: c.currency,
			price,
			priceYearAgo: closes[0],
			asOf: this.asOf,
			marketCapUsdBn: round(cap, 1),
			marketValueAsOf: this.asOf,
			marketValueTooOld: false,
			...mockCapacity(c, round(cap, 1)),
			consensus,
			gain2030Pct: Math.round(between(r, -10, 150)),
		};
	}
}

/** Generated capacity, pipeline, storage, plan and fund holdings for a company of the given market value. */
function mockCapacity(c: Company, capUsdBn: number): CapacityPart {
	const r = seeded('cap:' + c.ticker);
	const g = c.group;
	// Fundamentals scale with market value, so a stake buys a plausible share (see FUNDAMENTALS_PER_USD).
	const [wLo, wHi] = FUNDAMENTALS_PER_USD[g].w;
	const generated = capUsdBn * between(r, wLo, wHi);
	const [sLo, sHi] = FUNDAMENTALS_PER_USD[g].wh;
	const storage = capUsdBn * between(r, sLo, sHi);
	const metric = builtMetric(g);
	const fig = (v: number): CapacityFigure => ({ value: round(v, 1), asOf: '', sourceId: '', basis: null, note: '' });
	// The rule real figures follow decides which generated figures apply, e.g. no pipeline for grid or storage makers.
	// A fund has no figures of its own, as with real data: it is looked through to its holdings.
	const { builtGw, pipelineGw, storageGwhPerYear } = companyCapacity(
		c,
		g === 'fund' ? {} : { ...(metric ? { [metric]: fig(generated) } : {}), pipeline_gw: fig(generated * between(r, 0.6, 1.8)), storage_gwh_per_year: fig(storage) }
	);
	const goal = Math.round(Math.max(pipelineGw ?? 0, builtGw ?? 0) * between(r, 1.2, 2.2));
	return {
		builtGw,
		pipelineGw,
		storageGwhPerYear,
		plan: g === 'fund' || goal === 0 ? null : { goalGw: goal, doneGw: Math.round(goal * between(r, 0.3, 0.9)), kind: g === 'own' ? 'build-out' : 'production' },
		fund: mockFund(c),
		capacitySourceIds: []
	};
}
