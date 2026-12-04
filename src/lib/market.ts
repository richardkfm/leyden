// Market data types shared by server and browser. Values come from a MarketDataProvider
// (see src/lib/server/market); the first provider is a deterministic mock.
import type { Group } from './data.ts';

export interface Consensus {
	analysts: number;
	buy: number;
	hold: number;
	sell: number;
	/** 12-month price targets, in the company's trading currency. */
	targetLow: number;
	targetMean: number;
	targetHigh: number;
}

/** Region keys used for look-through: China, United States, India, EU, rest of world. */
export type RegionKey = '156' | '840' | '356' | 'EU' | 'R';

export interface FundLookThrough {
	/** Holdings among the companies Leyden lists, by weight of the fund (0..1). */
	holdings: { ticker: string; weight: number }[];
	/** Share of the fund by area (0..1, sums to 1). */
	mix: Partial<Record<Exclude<Group, 'fund'>, number>>;
	/** Share of the fund by region (0..1, sums to 1). */
	regions: Partial<Record<RegionKey, number>>;
}

export interface CompanySnapshot {
	ticker: string;
	currency: string;
	price: number;
	/** Price one year ago, for the change shown in lists. */
	priceYearAgo: number;
	asOf: string;
	marketCapUsdBn: number;
	/** Clean capacity attributable to the company: owned capacity for builders and owners, yearly shipments for makers. GW. */
	builtGw: number;
	/** Project pipeline or order backlog. GW. */
	pipelineGw: number;
	/** Battery storage delivered a year. GWh. */
	storageGwhPerYear: number;
	/** Stated goal and delivery so far, for the company page's plan bar. GW. */
	plan: { goalGw: number; doneGw: number; kind: 'build-out' | 'production' } | null;
	consensus: Consensus | null;
	/** Projected total price gain to 2030, %. */
	gain2030Pct: number;
	fund: FundLookThrough | null;
}

export interface PricePoint {
	date: string;
	close: number;
}

export interface MarketInfo {
	provider: string;
	mock: boolean;
}
