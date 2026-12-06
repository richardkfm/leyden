// Look-through watts: a holder's share of the clean capacity the companies they hold own, ship and plan.
// Pure functions, used in the browser (signed-out portfolios) and on the server (ranking).
import type { Basis, CapacityMetric, Company } from '../data.ts';
import type { CompanySnapshot, FundLookThrough, RegionKey } from '../market.ts';
import { own } from '../own.ts';
import { AREAS, REGIONS, type Area } from './areas.ts';
import { BASIS_TEXT, builtKind, builtMetric, leftOut } from './capacity.ts';
import { horizon, type Horizon } from './horizon.ts';
import { energy, power } from '../format.ts';

export type Currency = 'EUR' | 'USD';

/** How a holding outside Leyden's list is described in running text; NOT_IN_LIST_NAME starts a label or badge. */
export const NOT_IN_LIST_TEXT = "not in Leyden's list";
export const NOT_IN_LIST_NAME = 'N' + NOT_IN_LIST_TEXT.slice(1);

/** Ticker of a holding outside the transition (anything not in the company list). */
export const OTHER = 'OTHER';

/** A position as the user enters it. ticker 'OTHER' is a holding outside the transition. */
export interface Holding {
	ticker: string;
	amount: number;
	label?: string;
}

/** Converts between euros and dollars with ECB reference rates (units per euro). */
export function convert(amount: number, from: string, to: string, perEur: Record<string, number>): number {
	if (from === to) return amount;
	const a = perEur[from], b = perEur[to];
	if (!a || !b) throw new Error(`No exchange rate for ${from} or ${to}`);
	return (amount / a) * b;
}

/**
 * A stake's share of what companies own, ship, plan and store. Owned capacity (W standing) and makers' yearly
 * shipments (W a year) are different measures and are never added together.
 */
export interface Contribution {
	ownedW: number;
	shippedWPerYear: number;
	pipelineW: number;
	storageWhPerYear: number;
}

/**
 * Why a holding adds no watts.
 * - not-in-list: not one of the companies and funds Leyden lists.
 * - exchange-not-covered: the market data provider does not cover the exchange it is listed on.
 * - no-market-data: listed, but the provider has no data for it (yet).
 * - no-market-value: the provider has a price but no market value, so the stake is unknown.
 * - no-figure: no sourced capacity, pipeline or storage figure.
 * - consolidated: its owned capacity is a consolidated figure (partners' shares included), which is not counted.
 * - not-applicable: its kind of company builds no generation or storage (the grid group).
 * - fund-none: a fund none of whose holdings can be looked through.
 */
export type ZeroReason =
	| 'not-in-list'
	| 'exchange-not-covered'
	| 'no-market-data'
	| 'no-market-value'
	| 'no-figure'
	| 'consolidated'
	| 'not-applicable'
	| 'fund-none';

/** Bases of a company's figures that state one, by metric (capacity.ts figureBases). */
export type Bases = Partial<Record<CapacityMetric, Basis>>;

export interface HoldingLook extends Contribution {
	kind: 'company' | 'fund' | 'other';
	/** Why the holding adds nothing; null when it adds something. */
	reason: ZeroReason | null;
	/** A company's figures that state a basis, so its line can tag them; absent when none does. */
	basis?: Bases;
}

export interface LookThrough extends Contribution {
	/** Everything entered, in the portfolio currency. */
	total: number;
	/** Amount in listed transition companies and funds, in the portfolio currency, with or without market data. */
	transition: number;
	/** Amount by area, in the portfolio currency. Funds are split by their own mix. */
	byArea: Record<Area, number>;
	/** Share of the transition amount by region, 0..1. */
	regions: Record<RegionKey, number>;
	/** Share of the transition amount not split by country, 0..1; regions plus this add up to 1. */
	unsplit: number;
	/** Amount by horizon label, in the portfolio currency; 'other' is outside the transition. */
	byHorizon: Record<Horizon | 'other', number>;
	/** Owned watts per 1,000 euros of the whole portfolio: the ranking measure. Makers' shipments do not count. */
	wattsPer1000Eur: number;
	/** Each fund held, once, with the share of its weight that is looked through (0..1). */
	funds: { ticker: string; coverage: number }[];
	/** One entry per holding, in the order given. */
	perHolding: HoldingLook[];
	/**
	 * Listed holdings the provider gives no market value for: they add no watts but count in the transition. Of them,
	 * `uncovered` are on exchanges the provider does not cover at all (named in `exchanges`); the rest may get one later.
	 */
	noMarketValue: { count: number; amount: number; uncovered: { count: number; amount: number; exchanges: string[] } };
}

export interface LookThroughOptions {
	/**
	 * Each company's figure split into regions (countrysplit.regionShares), by ticker. Missing or null: the company
	 * is not split by country. Shares may add up to less than 1; the rest is not split by country either.
	 */
	regionShares?: Record<string, Partial<Record<RegionKey, number>> | null>;
	/** Tickers listed on an exchange the market data provider does not cover. */
	uncovered?: readonly string[];
	/**
	 * Bases of the sourced figures, by ticker (capacity.ts figureBases); consolidated owned capacity is left out. Omit
	 * when the figures are not sourced (mock provider).
	 */
	basis?: Record<string, Bases>;
}

/** True when a snapshot gives a market value, so a stake in the company can be computed. */
const hasMarketValue = (s: Pick<CompanySnapshot, 'marketCapUsdBn'> | undefined | null) => !!s && typeof s.marketCapUsdBn === 'number' && s.marketCapUsdBn > 0;

/**
 * Share of a fund's weight that look-through counts: the weights of its holdings that have a market value in
 * `snaps`, 0..1. The rest of the fund adds no watts. Used by the portfolio and the fund's company page alike.
 */
export function fundLookedThrough(fund: Pick<FundLookThrough, 'holdings'>, snaps: Record<string, Pick<CompanySnapshot, 'marketCapUsdBn'>>): number {
	let w = 0;
	for (const { ticker, weight } of fund.holdings) if (hasMarketValue(own(snaps, ticker)) && Number.isFinite(weight) && weight > 0) w += weight;
	return Math.min(1, w);
}

const zeros = <K extends string>(keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
const zero = (): Contribution => ({ ownedW: 0, shippedWPerYear: 0, pipelineW: 0, storageWhPerYear: 0 });
const adds = (c: Contribution) => c.ownedW > 0 || c.shippedWPerYear > 0 || c.pipelineW > 0 || c.storageWhPerYear > 0;

/** True when the company's capacity figure is left out (capacity.ts leftOut). */
function builtLeftOut(c: Company, b: Bases | undefined): boolean {
	const m = builtMetric(c.group);
	return !!m && leftOut(m, b?.[m]);
}

/** A stake of `amountUsd` in one company. Without a market value the stake is unknown and adds nothing. */
function stakeIn(c: Company, s: CompanySnapshot, amountUsd: number, into: Contribution, b: Bases | undefined): void {
	if (!hasMarketValue(s)) return;
	const f = (amountUsd / (s.marketCapUsdBn! * 1e9)) * 1e9;
	// A figure without a sourced value (null) adds nothing.
	const built = builtLeftOut(c, b) ? 0 : (s.builtGw ?? 0);
	const kind = builtKind(c.group);
	if (kind === 'owned') into.ownedW += f * built;
	if (kind === 'shipped') into.shippedWPerYear += f * built;
	into.pipelineW += f * (s.pipelineGw ?? 0);
	into.storageWhPerYear += f * (s.storageGwhPerYear ?? 0);
}

/** Why a company with a market value adds nothing: its capacity figure is left out, a figure is missing, or none applies. */
function companyZero(c: Company, s: CompanySnapshot, b: Bases | undefined): ZeroReason {
	if (builtLeftOut(c, b) && (s.builtGw ?? 0) > 0) return 'consolidated';
	const figures = [builtKind(c.group) ? s.builtGw : 0, s.pipelineGw, s.storageGwhPerYear];
	return figures.some((v) => v === null) ? 'no-figure' : 'not-applicable';
}

export function lookThrough(
	holdings: Holding[],
	currency: Currency,
	companies: Record<string, Company>,
	snaps: Record<string, CompanySnapshot>,
	perEur: Record<string, number>,
	opts: LookThroughOptions = {}
): LookThrough {
	const res: LookThrough = {
		total: 0, transition: 0, ...zero(),
		byArea: zeros(AREAS),
		regions: zeros(REGIONS),
		unsplit: 0,
		byHorizon: { quick: 0, long: 0, steady: 0, other: 0 },
		wattsPer1000Eur: 0,
		funds: [],
		perHolding: [],
		noMarketValue: { count: 0, amount: 0, uncovered: { count: 0, amount: 0, exchanges: [] } }
	};
	const regionAmt = zeros(REGIONS);
	let unsplitAmt = 0;
	const uncovered = new Set(opts.uncovered ?? []);
	const bases = opts.basis ?? {};

	for (const h of holdings) {
		const amount = Number.isFinite(h.amount) && h.amount > 0 ? h.amount : 0;
		res.total += amount;
		const c = own(companies, h.ticker), s = own(snaps, h.ticker);
		if (!c) {
			res.byHorizon.other += amount;
			res.perHolding.push({ kind: 'other', reason: 'not-in-list', ...zero() });
			continue;
		}
		// Listed: counts in the transition, the mix and the regions, which need only the amount and the company.
		res.transition += amount;
		res.byHorizon[s ? horizon(s) : 'steady'] += amount;
		const usd = convert(amount, currency, 'USD', perEur);
		const mine = zero();
		let reason: ZeroReason | null = null;
		let basis: Bases | undefined;
		if (c.group === 'fund') {
			if (s?.fund) {
				for (const { ticker, weight } of s.fund.holdings) {
					const hc = own(companies, ticker), hs = own(snaps, ticker);
					if (hc && hs) stakeIn(hc, hs, usd * weight, mine, own(bases, ticker));
				}
				for (const a of AREAS) res.byArea[a] += amount * (s.fund.mix[a] ?? 0);
				let assigned = 0;
				for (const r of REGIONS) {
					regionAmt[r] += amount * (s.fund.regions[r] ?? 0);
					assigned += s.fund.regions[r] ?? 0;
				}
				unsplitAmt += amount * Math.max(0, 1 - assigned);
				const coverage = fundLookedThrough(s.fund, snaps);
				if (!res.funds.some((f) => f.ticker === h.ticker)) res.funds.push({ ticker: h.ticker, coverage });
				if (!adds(mine)) reason = coverage > 0 ? 'no-figure' : 'fund-none';
			} else {
				unsplitAmt += amount;
				reason = s ? 'fund-none' : uncovered.has(h.ticker) ? 'exchange-not-covered' : 'no-market-data';
			}
		} else {
			res.byArea[c.group] += amount;
			basis = own(bases, c.ticker);
			const shares = opts.regionShares?.[c.ticker] ?? null;
			let assigned = 0;
			if (shares)
				for (const r of REGIONS) {
					regionAmt[r] += amount * (shares[r] ?? 0);
					assigned += shares[r] ?? 0;
				}
			unsplitAmt += amount * Math.max(0, 1 - assigned);
			if (!s) reason = uncovered.has(h.ticker) ? 'exchange-not-covered' : 'no-market-data';
			else if (!hasMarketValue(s)) reason = 'no-market-value';
			else {
				stakeIn(c, s, usd, mine, basis);
				if (!adds(mine)) reason = companyZero(c, s, basis);
			}
		}
		if (reason === 'exchange-not-covered' || reason === 'no-market-data' || reason === 'no-market-value') {
			res.noMarketValue.count++;
			res.noMarketValue.amount += amount;
		}
		if (reason === 'exchange-not-covered') {
			const u = res.noMarketValue.uncovered;
			u.count++;
			u.amount += amount;
			if (!u.exchanges.includes(c.exchange)) u.exchanges.push(c.exchange);
		}
		res.ownedW += mine.ownedW;
		res.shippedWPerYear += mine.shippedWPerYear;
		res.pipelineW += mine.pipelineW;
		res.storageWhPerYear += mine.storageWhPerYear;
		res.perHolding.push({ kind: c.group === 'fund' ? 'fund' : 'company', reason, ...mine, ...(basis && { basis }) });
	}
	if (res.transition > 0) {
		for (const r of REGIONS) res.regions[r] = regionAmt[r] / res.transition;
		res.unsplit = unsplitAmt / res.transition;
	}
	const totalEur = convert(res.total, currency, 'EUR', perEur);
	res.wattsPer1000Eur = totalEur > 0 ? res.ownedW / (totalEur / 1000) : 0;
	return res;
}

const NOT_COUNTED = `${BASIS_TEXT.consolidated.text}; not counted`;

/**
 * One line saying what a holding adds, e.g. "420 W owned (pro rata) · 1.10 kW pipeline", or why it adds nothing,
 * e.g. "0 W: no sourced capacity figure". Figures are tagged with their basis, and consolidated owned capacity is
 * named as not counted. `exchange` names the listing for exchange-not-covered.
 */
export function holdingLine(h: HoldingLook, exchange = ''): string {
	if (h.reason) {
		const why: Record<ZeroReason, string> = {
			'not-in-list': NOT_IN_LIST_TEXT,
			'exchange-not-covered': `the market data provider does not cover ${exchange || 'this exchange'} listings`,
			'no-market-data': 'no market data from the market data provider yet',
			'no-market-value': 'no market value from the market data provider',
			'no-figure': 'no sourced capacity figure',
			consolidated: NOT_COUNTED,
			'not-applicable': 'builds no generation or storage of its own',
			'fund-none': 'none of its holdings can be looked through'
		};
		return '0 W: ' + why[h.reason];
	}
	const tag = (m: CapacityMetric) => {
		const b = h.basis?.[m];
		return b ? ` (${BASIS_TEXT[b].tag})` : '';
	};
	const parts = [
		h.ownedW > 0 && `${power(h.ownedW)} owned${tag('owned_gw')}`,
		h.shippedWPerYear > 0 && `${power(h.shippedWPerYear)} shipped a year${tag('shipped_gw_per_year')}`,
		h.pipelineW > 0 && `${power(h.pipelineW)} pipeline${tag('pipeline_gw')}`,
		h.storageWhPerYear > 0 && `${energy(h.storageWhPerYear)} storage a year${tag('storage_gwh_per_year')}`,
		leftOut('owned_gw', h.basis?.owned_gw) && `owned: ${NOT_COUNTED}`
	].filter(Boolean);
	return parts.length ? parts.join(' · ') : '0 W';
}

/** Share of the 2030 target per person, e.g. 11.2 TW / 8.2 billion people ≈ 1.37 kW. */
export function perPersonW(targetTw: number, population: number): number {
	return (targetTw * 1e12) / population;
}
