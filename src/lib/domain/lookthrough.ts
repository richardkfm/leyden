// Look-through watts: a holder's share of the clean capacity the companies they own build.
// Pure functions, used in the browser (signed-out portfolios) and on the server (ranking).
import type { Company, Group } from '../data.ts';
import type { CompanySnapshot, FundLookThrough, RegionKey } from '../market.ts';
import { own } from '../own.ts';

export type Currency = 'EUR' | 'USD';
export type Area = Exclude<Group, 'fund'>;
export type Horizon = 'quick' | 'long' | 'steady';

/** Ticker of a holding outside the transition (anything not in the company list). */
export const OTHER = 'OTHER';

/** A position as the user enters it. ticker 'OTHER' is a holding outside the transition. */
export interface Holding {
	ticker: string;
	amount: number;
	label?: string;
}

export const AREAS: Area[] = ['sol', 'win', 'sto', 'grid', 'own'];
export const REGIONS: RegionKey[] = ['156', '840', 'EU', '356', 'R'];
/** EU member states among the countries companies report activity in (ISO numeric). */
const EU = new Set(['040', '056', '100', '191', '196', '203', '208', '233', '246', '250', '276', '300', '348', '372', '380', '428', '440', '442', '470', '528', '616', '620', '642', '703', '705', '724', '752']);

export function regionOf(isoNum: string): RegionKey {
	if (isoNum === '156' || isoNum === '840' || isoNum === '356') return isoNum;
	return EU.has(isoNum) ? 'EU' : 'R';
}

/** Converts between euros and dollars with ECB reference rates (units per euro). */
export function convert(amount: number, from: string, to: string, perEur: Record<string, number>): number {
	if (from === to) return amount;
	const a = perEur[from], b = perEur[to];
	if (!a || !b) throw new Error(`No exchange rate for ${from} or ${to}`);
	return (amount / a) * b;
}

/**
 * quick ("Analyst target ≥15% above price"): mean 12-month analyst target at least 15% above the price.
 * long ("2030 projection ≥60%"): otherwise, a projected gain to 2030 of 60% or more. Otherwise steady ("Neither").
 * These describe projections, which are often wrong; they are not advice.
 */
export function horizon(s: CompanySnapshot): Horizon {
	// Rounded so a target exactly 15% above the price counts despite floating point.
	if (s.consensus && Math.round((s.consensus.targetMean / s.price - 1) * 1e6) >= 0.15e6) return 'quick';
	if (s.gain2030Pct !== null && s.gain2030Pct >= 60) return 'long';
	return 'steady';
}

export interface LookThrough {
	/** Everything entered, in the portfolio currency. */
	total: number;
	/** Amount in listed transition companies and funds, in the portfolio currency. */
	transition: number;
	builtW: number;
	pipelineW: number;
	storageWhPerYear: number;
	/** Amount by area, in the portfolio currency. Funds are split by their own mix. */
	byArea: Record<Area, number>;
	/** Share of the transition amount by region, 0..1. */
	regions: Record<RegionKey, number>;
	/** Amount by horizon label, in the portfolio currency; 'other' is outside the transition. */
	byHorizon: Record<Horizon | 'other', number>;
	/** Built watts per 1,000 euros of the whole portfolio. The ranking measure. */
	wattsPer1000Eur: number;
	/** Each fund held, once, with the share of its weight that is looked through (0..1). */
	funds: { ticker: string; coverage: number }[];
}

/**
 * Share of a fund's weight that look-through counts: the weights of its holdings that have
 * market data (`known`), 0..1. The rest of the fund adds no watts.
 */
export function fundCoverage(fund: FundLookThrough, known: Record<string, unknown>): number {
	let w = 0;
	for (const { ticker, weight } of fund.holdings) if (own(known, ticker) && Number.isFinite(weight) && weight > 0) w += weight;
	return Math.min(1, w);
}

export function lookThrough(
	holdings: Holding[],
	currency: Currency,
	companies: Record<string, Company>,
	snaps: Record<string, CompanySnapshot>,
	perEur: Record<string, number>
): LookThrough {
	const res: LookThrough = {
		total: 0, transition: 0, builtW: 0, pipelineW: 0, storageWhPerYear: 0,
		byArea: { sol: 0, win: 0, sto: 0, grid: 0, own: 0 },
		regions: { '156': 0, '840': 0, EU: 0, '356': 0, R: 0 },
		byHorizon: { quick: 0, long: 0, steady: 0, other: 0 },
		wattsPer1000Eur: 0,
		funds: []
	};
	const regionAmt: Record<RegionKey, number> = { '156': 0, '840': 0, EU: 0, '356': 0, R: 0 };

	const stake = (s: CompanySnapshot, amountUsd: number) => {
		// Without a market value the stake is unknown, so the holding adds no watts.
		if (!s.marketCapUsdBn) return;
		const f = amountUsd / (s.marketCapUsdBn * 1e9);
		// A figure without a sourced value adds nothing.
		res.builtW += f * (s.builtGw ?? 0) * 1e9;
		res.pipelineW += f * (s.pipelineGw ?? 0) * 1e9;
		res.storageWhPerYear += f * (s.storageGwhPerYear ?? 0) * 1e9;
	};

	for (const h of holdings) {
		const amount = Number.isFinite(h.amount) && h.amount > 0 ? h.amount : 0;
		res.total += amount;
		const c = own(companies, h.ticker), s = own(snaps, h.ticker);
		if (!c || !s) {
			res.byHorizon.other += amount;
			continue;
		}
		res.transition += amount;
		res.byHorizon[horizon(s)] += amount;
		const usd = convert(amount, currency, 'USD', perEur);
		if (s.fund) {
			for (const { ticker, weight } of s.fund.holdings) {
				const held = own(snaps, ticker);
				if (held) stake(held, usd * weight);
			}
			for (const a of AREAS) res.byArea[a] += amount * (s.fund.mix[a] ?? 0);
			for (const r of REGIONS) regionAmt[r] += amount * (s.fund.regions[r] ?? 0);
			if (!res.funds.some((f) => f.ticker === h.ticker)) res.funds.push({ ticker: h.ticker, coverage: fundCoverage(s.fund, snaps) });
		} else {
			stake(s, usd);
			if (c.group !== 'fund') res.byArea[c.group] += amount;
			for (const iso of c.countries) regionAmt[regionOf(iso)] += amount / c.countries.length;
		}
	}
	for (const r of REGIONS) res.regions[r] = res.transition ? regionAmt[r] / res.transition : 0;
	const totalEur = convert(res.total, currency, 'EUR', perEur);
	res.wattsPer1000Eur = totalEur > 0 ? res.builtW / (totalEur / 1000) : 0;
	return res;
}

/** Share of the 2030 target per person, e.g. 11.2 TW / 8.2 billion people ≈ 1.37 kW. */
export function perPersonW(targetTw: number, population: number): number {
	return (targetTw * 1e12) / population;
}
