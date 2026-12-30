// Market data types shared by server and browser. Values come from a MarketDataProvider
// (see src/lib/server/market); the first provider is a deterministic mock.
import type { Group } from './data.ts';

export interface Consensus {
	analysts: number;
	buy: number;
	hold: number;
	sell: number;
	/** 12-month price targets, in the company's trading currency. Low and high are null when the provider gives only the mean. */
	targetLow: number | null;
	targetMean: number;
	targetHigh: number | null;
}

/** Region keys used for look-through: China, United States, India, EU, rest of world. */
export type RegionKey = '156' | '840' | '356' | 'EU' | 'R';

export interface FundLookThrough {
	/** Holdings among the companies Leyden lists, by weight of the fund (0..1). */
	holdings: { ticker: string; weight: number }[];
	/** Share of the fund by area (0..1). With sourced holdings it covers the listed holdings only, so it sums to less than 1. */
	mix: Partial<Record<Exclude<Group, 'fund'>, number>>;
	/** Share of the fund by region (0..1, sums to 1). */
	regions: Partial<Record<RegionKey, number>>;
	/** Date and source id of the issuer's holdings file; null for mock holdings. */
	source: { asOf: string; id: string } | null;
}

/**
 * Market values and analyst figures older than this many days are not used: a holding then adds no watts and says why,
 * rather than count against a value from months ago (a lapsed key, a symbol that keeps failing).
 */
export const MARKET_VALUE_MAX_AGE_DAYS = 60;

export interface CompanySnapshot {
	ticker: string;
	currency: string;
	price: number;
	/** Price one year ago, for the change shown in lists. Null without a price history. */
	priceYearAgo: number | null;
	asOf: string;
	/** Null when the provider has no market value; look-through then counts no watts for the company. */
	marketCapUsdBn: number | null;
	/** Day the market value and analyst figures are from; null when the provider has neither. */
	marketValueAsOf: string | null;
	/** They are older than MARKET_VALUE_MAX_AGE_DAYS, so neither is given (marketCapUsdBn and consensus are null). */
	marketValueTooOld: boolean;
	/**
	 * Set when the market value is worked out as shares issued (data/company-shares.csv) times the price, because the
	 * provider gives none.
	 */
	marketValueShares?: { count: number; asOf: string; sourceId: string } | null;
	/** Day the provider's analyst figures are from, and whether they are too old to show. */
	consensusAsOf?: string | null;
	consensusTooOld?: boolean;
	/** The price comes from an iShares holdings file, not from the provider; there is no price history then. */
	priceFromFile?: boolean;
	/**
	 * Clean capacity attributable to the company: owned capacity for builders and owners, yearly shipments for makers. GW.
	 * For this and the next two: null means no sourced figure, 0 that the figure does not apply.
	 */
	builtGw: number | null;
	/** Project pipeline or order backlog. GW. */
	pipelineGw: number | null;
	/** Battery storage delivered a year. GWh. */
	storageGwhPerYear: number | null;
	/** Source ids (data/sources.csv) of the capacity, pipeline, storage and fund figures; empty for mock figures. */
	capacitySourceIds: string[];
	/** Stated goal and delivery so far, for the company page's plan bar. GW. */
	plan: { goalGw: number; doneGw: number; kind: 'build-out' | 'production' } | null;
	consensus: Consensus | null;
	/** Projected total price gain to 2030, %. Null when the provider has none (the "2030 ≥60%" label is then not used). */
	gain2030Pct: number | null;
	fund: FundLookThrough | null;
}

export interface PricePoint {
	date: string;
	close: number;
}

export interface MarketInfo {
	provider: string;
	/** Prices, market values and analyst figures are generated. */
	mock: boolean;
	/** Capacity, pipeline, storage, plans and fund holdings are generated (mock provider); otherwise they come from data/. */
	capacityMock: boolean;
	/** Spacing of price history points. */
	priceInterval: 'day' | 'week';
	/** The provider gives projected gains to 2030, so the "2030 projection ≥60%" label can be used. */
	projection2030: boolean;
}
