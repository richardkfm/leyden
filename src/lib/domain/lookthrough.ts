// Look-through watts: a holder's share of the wind and solar capacity the companies they hold own, ship and plan.
// Pure functions, used in the browser (signed-out portfolios) and on the server (ranking).
import type { Basis, CapacityMetric, Company } from '../data.ts';
import { MARKET_VALUE_MAX_AGE_DAYS, type CompanySnapshot, type FundLookThrough, type RegionKey } from '../market.ts';
import { own } from '../own.ts';
import { AREAS, REGIONS, type Area } from './areas.ts';
import { basisAmounts, basisTags, builtKind, type Bases, type BasisAmounts, type MetricAmounts } from './capacity.ts';
import { horizon, type Horizon } from './horizon.ts';
import { energy, nHoldings, power } from '../format.ts';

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
 * - market-value-too-old: the provider's market value is older than MARKET_VALUE_MAX_AGE_DAYS, so it is not used.
 * - no-figure: no sourced capacity, pipeline or storage figure.
 * - not-applicable: its kind of company builds no generation or storage (the grid group).
 * - fund-none: a fund none of whose holdings can be looked through.
 */
export type ZeroReason =
	| 'not-in-list'
	| 'exchange-not-covered'
	| 'no-market-data'
	| 'no-market-value'
	| 'market-value-too-old'
	| 'no-figure'
	| 'not-applicable'
	| 'fund-none';

export interface HoldingLook extends Contribution {
	kind: 'company' | 'fund' | 'other';
	/** Why the holding adds nothing; null when it adds something. */
	reason: ZeroReason | null;
	/**
	 * The part of its watts that comes from figures stating a basis (a fund's: its holdings' figures), so its line can tag
	 * them; absent when none.
	 */
	bases?: BasisAmounts;
}

export interface LookThrough extends Contribution {
	/** Everything entered, in the portfolio currency. */
	total: number;
	/**
	 * Amount in listed transition companies and funds, in the portfolio currency, with or without market data. Of a
	 * broad fund, only the part in listed companies.
	 */
	transition: number;
	/** Amount by area, in the portfolio currency. Funds are split by their own mix. */
	byArea: Record<Area, number>;
	/**
	 * Amount in the transition that no area can be given to, in the portfolio currency: the part of a fund outside the
	 * holdings Leyden lists, or a whole fund without holdings data. byArea plus this add up to the transition amount.
	 */
	unclassified: number;
	/** Share of the transition amount by region, 0..1. */
	regions: Record<RegionKey, number>;
	/** Share of the transition amount not split by country, 0..1; regions plus this add up to 1. */
	unsplit: number;
	/** Amount by horizon label, in the portfolio currency; 'other' is outside the transition. */
	byHorizon: Record<Horizon | 'other', number>;
	/**
	 * The part of ownedW that comes from consolidated figures (which include partners' shares), from companies held
	 * directly or through funds; 0 without bases.
	 */
	ownedConsolidatedW: number;
	/** Earliest and latest day of the market values the watts use, directly or through funds; null when none is used. */
	marketValueDates: { from: string; to: string } | null;
	/** Owned watts per 1,000 euros of the whole portfolio: the ranking measure. Makers' shipments do not count. */
	wattsPer1000Eur: number;
	/**
	 * For the pipeline and storage sums: holdings with a figure for each, and how many of them have a market value and
	 * add to it. None added while some have a figure means the sum is unknown, not zero (metricSum).
	 */
	cover: { pipeline: MetricCover; storage: MetricCover };
	/** Each fund held, once, with the share of its weight that is looked through (0..1), and whether it is broad. */
	funds: { ticker: string; coverage: number; broad: boolean }[];
	/** One entry per holding, in the order given. */
	perHolding: HoldingLook[];
	/**
	 * Listed holdings the provider gives no market value for: they add no watts but count in the transition. Of them,
	 * `uncovered` are on exchanges the provider does not cover at all (named in `exchanges`); the rest may get one later.
	 */
	noMarketValue: { count: number; amount: number; uncovered: { count: number; amount: number; exchanges: string[] } };
}

/** Figures from data/ for a listing the provider has no snapshot for (real providers). */
export type SourcedFigures = Pick<CompanySnapshot, 'fund' | 'pipelineGw' | 'storageGwhPerYear'>;

/** Holdings with a figure above 0 for a metric (directly or through a fund), and how many of them add to it. */
export interface MetricCover {
	holdings: number;
	valued: number;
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
	 * Bases of the sourced figures, by ticker (capacity.ts figureBases), so holding lines can tag them; they count as
	 * reported. Omit when the figures are not sourced (mock provider).
	 */
	basis?: Record<string, Bases>;
	/**
	 * Sourced figures from data/ by ticker (real providers), for listings the provider has no snapshot for: a fund's area
	 * mix and regions come from its issuer's files and need no price, and a holding's pipeline and storage figures tell
	 * an unknown sum from a zero one (`cover`).
	 */
	sourced?: Record<string, SourcedFigures>;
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

/**
 * Whether a fund's regions come from its listed companies' own splits by country: for a broad fund, of which only
 * those companies count, and for one whose issuer gives no country weights (which would cover the whole fund).
 */
export const usesHoldingRegions = (c: Company, fund: FundLookThrough) => !!c.broad || !REGIONS.some((r) => fund.regions[r]);

const zeros = <K extends string>(keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
const zero = (): Contribution => ({ ownedW: 0, shippedWPerYear: 0, pipelineW: 0, storageWhPerYear: 0 });
const adds = (c: Contribution) => c.ownedW > 0 || c.shippedWPerYear > 0 || c.pipelineW > 0 || c.storageWhPerYear > 0;
/** A contribution by the metric of the figure each part comes from. */
const byMetric = (c: Contribution): MetricAmounts => ({
	owned_gw: c.ownedW,
	shipped_gw_per_year: c.shippedWPerYear,
	pipeline_gw: c.pipelineW,
	storage_gwh_per_year: c.storageWhPerYear
});

/**
 * A stake of `amountUsd` in one company, added to `into`; the part from figures stating a basis (`bases`, the
 * company's) is added to `tagged`. Without a market value the stake is unknown and adds nothing. Returns whether the
 * market value was used.
 */
function stakeIn(c: Company, s: CompanySnapshot, amountUsd: number, into: Contribution, tagged: BasisAmounts, bases: Bases | undefined): boolean {
	if (!hasMarketValue(s)) return false;
	const f = (amountUsd / (s.marketCapUsdBn! * 1e9)) * 1e9;
	// A figure without a sourced value (null) adds nothing.
	const kind = builtKind(c.group);
	const d: Contribution = {
		ownedW: kind === 'owned' ? f * (s.builtGw ?? 0) : 0,
		shippedWPerYear: kind === 'shipped' ? f * (s.builtGw ?? 0) : 0,
		pipelineW: f * (s.pipelineGw ?? 0),
		storageWhPerYear: f * (s.storageGwhPerYear ?? 0)
	};
	for (const k of Object.keys(d) as (keyof Contribution)[]) into[k] += d[k];
	for (const [m, parts] of Object.entries(basisAmounts(byMetric(d), bases)) as [CapacityMetric, Partial<Record<Basis, number>>][])
		for (const [b, v] of Object.entries(parts) as [Basis, number][]) (tagged[m] ??= {})[b] = (tagged[m]?.[b] ?? 0) + v;
	return true;
}

/** Why a company with a market value adds nothing: a figure is missing, or none applies to its kind. */
function companyZero(c: Company, s: CompanySnapshot): ZeroReason {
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
		unclassified: 0,
		regions: zeros(REGIONS),
		unsplit: 0,
		byHorizon: { quick: 0, long: 0, steady: 0, other: 0 },
		ownedConsolidatedW: 0,
		marketValueDates: null,
		wattsPer1000Eur: 0,
		cover: { pipeline: { holdings: 0, valued: 0 }, storage: { holdings: 0, valued: 0 } },
		funds: [],
		perHolding: [],
		noMarketValue: { count: 0, amount: 0, uncovered: { count: 0, amount: 0, exchanges: [] } }
	};
	const regionAmt = zeros(REGIONS);
	let unsplitAmt = 0;
	const uncovered = new Set(opts.uncovered ?? []);
	const sourced = opts.sourced ?? {};
	const figures = (t: string): SourcedFigures | undefined => own(snaps, t) ?? own(sourced, t);
	const bases = opts.basis ?? {};
	const valued = (s: CompanySnapshot) => {
		const d = s.marketValueAsOf;
		if (!d) return;
		const r = res.marketValueDates;
		res.marketValueDates = r ? { from: d < r.from ? d : r.from, to: d > r.to ? d : r.to } : { from: d, to: d };
	};

	for (const h of holdings) {
		const amount = Number.isFinite(h.amount) && h.amount > 0 ? h.amount : 0;
		res.total += amount;
		const c = own(companies, h.ticker), s = own(snaps, h.ticker);
		if (!c) {
			res.byHorizon.other += amount;
			res.perHolding.push({ kind: 'other', reason: 'not-in-list', ...zero() });
			continue;
		}
		// Listed: counts in the transition, the mix and the regions, which need only the amount and the company. A broad
		// fund counts only with its part in listed companies.
		let inTransition = amount;
		const usd = convert(amount, currency, 'USD', perEur);
		const mine = zero();
		const tagged: BasisAmounts = {};
		let reason: ZeroReason | null = null;
		if (c.group === 'fund') {
			// Needs only the issuer's files and the holdings' market values, not the provider's data for the fund itself.
			const fund = s?.fund ?? own(sourced, h.ticker)?.fund ?? null;
			let classified = 0, assigned = 0;
			if (fund) {
				for (const a of AREAS) {
					res.byArea[a] += amount * (fund.mix[a] ?? 0);
					classified += fund.mix[a] ?? 0;
				}
				const parts = usesHoldingRegions(c, fund)
					? fund.holdings.map((x) => ({ weight: x.weight, regions: own(opts.regionShares ?? {}, x.ticker) ?? {} }))
					: [{ weight: 1, regions: fund.regions }];
				for (const p of parts)
					for (const r of REGIONS) {
						regionAmt[r] += amount * p.weight * (p.regions[r] ?? 0);
						assigned += p.weight * (p.regions[r] ?? 0);
					}
			}
			const counted = c.broad ? Math.min(1, classified) : 1;
			inTransition = amount * counted;
			res.unclassified += amount * Math.max(0, counted - classified);
			unsplitAmt += amount * Math.max(0, counted - assigned);
			if (fund) {
				for (const { ticker, weight } of fund.holdings) {
					const hc = own(companies, ticker), hs = own(snaps, ticker);
					if (hc && hs && stakeIn(hc, hs, usd * weight, mine, tagged, own(bases, ticker))) valued(hs);
				}
				const coverage = fundLookedThrough(fund, snaps);
				if (!res.funds.some((f) => f.ticker === h.ticker)) res.funds.push({ ticker: h.ticker, coverage, broad: !!c.broad });
				if (!adds(mine)) reason = coverage > 0 ? 'no-figure' : 'fund-none';
			} else {
				reason = s ? 'fund-none' : uncovered.has(h.ticker) ? 'exchange-not-covered' : 'no-market-data';
			}
		} else {
			res.byArea[c.group] += amount;
			const shares = opts.regionShares?.[c.ticker] ?? null;
			let assigned = 0;
			if (shares)
				for (const r of REGIONS) {
					regionAmt[r] += amount * (shares[r] ?? 0);
					assigned += shares[r] ?? 0;
				}
			unsplitAmt += amount * Math.max(0, 1 - assigned);
			if (!s) reason = uncovered.has(h.ticker) ? 'exchange-not-covered' : 'no-market-data';
			else if (!hasMarketValue(s)) reason = s.marketValueTooOld ? 'market-value-too-old' : 'no-market-value';
			else {
				if (stakeIn(c, s, usd, mine, tagged, own(bases, c.ticker))) valued(s);
				if (!adds(mine)) reason = companyZero(c, s);
			}
		}
		res.transition += inTransition;
		res.byHorizon[s ? horizon(s) : 'steady'] += inTransition;
		res.byHorizon.other += amount - inTransition;
		if (reason === 'exchange-not-covered' || reason === 'no-market-data' || reason === 'no-market-value' || reason === 'market-value-too-old') {
			res.noMarketValue.count++;
			res.noMarketValue.amount += amount;
		}
		if (reason === 'exchange-not-covered') {
			const u = res.noMarketValue.uncovered;
			u.count++;
			u.amount += amount;
			if (!u.exchanges.includes(c.exchange)) u.exchanges.push(c.exchange);
		}
		const parts = c.group === 'fund' ? (figures(h.ticker)?.fund?.holdings.map((x) => x.ticker) ?? []) : [c.ticker];
		const has = (k: 'pipelineGw' | 'storageGwhPerYear') => parts.some((t) => (figures(t)?.[k] ?? 0) > 0);
		for (const [m, k, w] of [['pipeline', 'pipelineGw', mine.pipelineW], ['storage', 'storageGwhPerYear', mine.storageWhPerYear]] as const)
			if (has(k)) {
				res.cover[m].holdings++;
				if (w > 0) res.cover[m].valued++;
			}
		res.ownedW += mine.ownedW;
		res.shippedWPerYear += mine.shippedWPerYear;
		res.pipelineW += mine.pipelineW;
		res.storageWhPerYear += mine.storageWhPerYear;
		res.ownedConsolidatedW += tagged.owned_gw?.consolidated ?? 0;
		res.perHolding.push({ kind: c.group === 'fund' ? 'fund' : 'company', reason, ...mine, ...(Object.keys(tagged).length && { bases: tagged }) });
	}
	if (res.transition > 0) {
		for (const r of REGIONS) res.regions[r] = regionAmt[r] / res.transition;
		res.unsplit = unsplitAmt / res.transition;
	}
	const totalEur = convert(res.total, currency, 'EUR', perEur);
	res.wattsPer1000Eur = totalEur > 0 ? res.ownedW / (totalEur / 1000) : 0;
	return res;
}

/**
 * One line saying what a holding adds, e.g. "420 W owned (pro rata) · 1.10 kW pipeline", or why it adds nothing,
 * e.g. "0 W: no sourced capacity figure". Figures are tagged with their basis; the first consolidated tag says what
 * consolidated means. `exchange` names the listing for exchange-not-covered.
 */
export function holdingLine(h: HoldingLook, exchange = ''): string {
	if (h.reason) {
		const why: Record<ZeroReason, string> = {
			'not-in-list': NOT_IN_LIST_TEXT,
			'exchange-not-covered': `the market data provider does not cover ${exchange || 'this exchange'} listings`,
			'no-market-data': 'no market data from the market data provider yet',
			'no-market-value': 'no market value from the market data provider',
			'market-value-too-old': `market data too old: the market value is more than ${MARKET_VALUE_MAX_AGE_DAYS} days old`,
			'no-figure': 'no sourced capacity figure',
			'not-applicable': 'builds no generation or storage of its own',
			'fund-none': 'none of its holdings can be looked through'
		};
		return '0 W: ' + why[h.reason];
	}
	const tags = basisTags(byMetric(h), h.bases);
	const tag = (m: CapacityMetric) => (tags[m] ? ` (${tags[m]})` : '');
	const parts = [
		h.ownedW > 0 && `${power(h.ownedW)} owned${tag('owned_gw')}`,
		h.shippedWPerYear > 0 && `${power(h.shippedWPerYear)} shipped a year${tag('shipped_gw_per_year')}`,
		h.pipelineW > 0 && `${power(h.pipelineW)} pipeline${tag('pipeline_gw')}`,
		h.storageWhPerYear > 0 && `${energy(h.storageWhPerYear)} storage a year${tag('storage_gwh_per_year')}`
	].filter(Boolean);
	return parts.length ? parts.join(' · ') : '0 W';
}

/**
 * How the pipeline or storage sum is given. When holdings have a figure for it but none of them has a market value,
 * the sum is unknown, not zero: "No data", with the count. When only some have one, the note says how many it comes
 * from. `what` names the figure, e.g. "a storage figure".
 */
export function metricSum(c: MetricCover, what: string): { noData: boolean; note: string | null } {
	if (!c.holdings || c.valued >= c.holdings) return { noData: false, note: null };
	if (!c.valued) return { noData: true, note: `${nHoldings(c.holdings)} with ${what} ${c.holdings === 1 ? 'has' : 'have'} no market value.` };
	return { noData: false, note: `From ${c.valued} of ${c.holdings} holdings with ${what}; the rest have no market value.` };
}

/** Share of the 2030 target per person, e.g. 11.2 TW / 8.2 billion people ≈ 1.37 kW. */
export function perPersonW(targetTw: number, population: number): number {
	return (targetTw * 1e12) / population;
}
