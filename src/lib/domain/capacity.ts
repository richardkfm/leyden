// Turns sourced company figures (data/company-capacity.csv) and fund holdings files into the figures
// look-through uses. Pure, so the rule of which figure counts for which kind of company lives in one place.
import type { Basis, CapacityFigure, CapacityMetric, Company, Dataset, FundData, Group } from '../data.ts';
import type { FundLookThrough, RegionKey } from '../market.ts';
import { AREAS, REGIONS, regionOf, type Area } from './areas.ts';

export interface CompanyCapacity {
	/**
	 * The company's capacity figure, as builtMetric(group) says: owned GW for builders and owners, GW shipped a year
	 * for makers. Null: no sourced figure. 0: does not apply to this kind of company.
	 */
	builtGw: number | null;
	pipelineGw: number | null;
	storageGwhPerYear: number | null;
	/** Source ids of the figures used. */
	sourceIds: string[];
}

/**
 * Which reported figure is a company's capacity figure, by group. Owners report capacity they own (GW standing);
 * makers report what they ship in a year (GW a year). The two are different measures and are never added together:
 * look-through shows them apart, and the ranking and the per-person benchmark use owned capacity only.
 */
const BUILT: Record<Group, CapacityMetric | null> = {
	own: 'owned_gw',
	sol: 'shipped_gw_per_year',
	win: 'shipped_gw_per_year',
	sto: null,
	grid: null,
	fund: null
};
/** Storage makers ship storage, not generation, and the grid group builds neither, so those figures are 0. */
const STORAGE: Record<Group, boolean> = { own: false, sol: true, win: false, sto: true, grid: false, fund: false };

/** The capacity figure of a company of this group (see BUILT), or null when it has none. */
export function builtMetric(group: Group): CapacityMetric | null {
	return BUILT[group];
}

/** Whether a group's capacity figure is capacity it owns or what it ships in a year. */
export function builtKind(group: Group): 'owned' | 'shipped' | null {
	const m = BUILT[group];
	return m === 'owned_gw' ? 'owned' : m ? 'shipped' : null;
}

/** How each figure is named: a label for a fact list, a short word after a value, a caption for a split by country. */
export const METRIC_TEXT: Record<CapacityMetric, { label: string; short: string; caption: (when: string) => string }> = {
	owned_gw: { label: 'Clean capacity owned', short: 'owned', caption: (w) => `Clean capacity owned on ${w}, by country` },
	shipped_gw_per_year: { label: 'Shipped a year', short: 'shipped a year', caption: (w) => `Shipped in the year to ${w}, by country` },
	pipeline_gw: { label: 'Pipeline or backlog', short: 'pipeline', caption: (w) => `Pipeline or backlog on ${w}, by country` },
	storage_gwh_per_year: { label: 'Storage a year', short: 'storage a year', caption: (w) => `Storage shipped in the year to ${w}, by country` }
};

/** The figure that best says what a company of this group builds: its capacity figure, else its storage. */
export function headlineMetric(group: Group): CapacityMetric | null {
	return BUILT[group] ?? (STORAGE[group] ? 'storage_gwh_per_year' : null);
}

/**
 * How each basis is named: `tag` after a value ("20 GW owned (pro rata)"), `text` where there is room to say what it
 * means. Consolidated owned capacity includes partners' shares, so it is left out of owned watts, the per-person
 * benchmark, the ranking and the regions until a pro-rata figure is sourced.
 */
export const BASIS_TEXT: Record<Basis, { tag: string; text: string }> = {
	consolidated: { tag: 'consolidated', text: "consolidated figure, includes partners' shares" },
	pro_rata: { tag: 'pro rata', text: "pro rata: the company's own share only" },
	lower_bound: { tag: 'lower bound', text: 'lower bound: the report says "more than"' }
};

/** The short tag of a figure's basis, e.g. "pro rata", or '' when the report states none. */
export function basisLabel(basis: Basis | null | undefined): string {
	return basis ? BASIS_TEXT[basis].tag : '';
}

/** Whether a figure is left out of owned watts, the benchmark, the ranking and the regions: consolidated owned capacity. */
export function leftOut(metric: CapacityMetric, basis: Basis | null | undefined): boolean {
	return metric === 'owned_gw' && basis === 'consolidated';
}

/** Each company's figures that state a basis, by ticker and metric, for look-through. */
export function figureBases(capacity: Dataset['capacity']): Record<string, Partial<Record<CapacityMetric, Basis>>> {
	const out: Record<string, Partial<Record<CapacityMetric, Basis>>> = {};
	for (const [ticker, figs] of Object.entries(capacity))
		for (const [m, f] of Object.entries(figs) as [CapacityMetric, CapacityFigure][]) if (f.basis) (out[ticker] ??= {})[m] = f.basis;
	return out;
}

export function companyCapacity(c: Company, figs: Partial<Record<CapacityMetric, CapacityFigure>> = {}): CompanyCapacity {
	const used: CapacityFigure[] = [];
	const take = (m: CapacityMetric) => {
		const f = figs[m];
		if (f) used.push(f);
		return f ? f.value : null;
	};
	const built = BUILT[c.group];
	const builtGw = built ? take(built) : 0;
	const pipelineGw = c.group === 'sto' || c.group === 'grid' ? 0 : take('pipeline_gw');
	const storageGwhPerYear = STORAGE[c.group] ? (take('storage_gwh_per_year') ?? (c.group === 'sol' ? 0 : null)) : 0;
	return { builtGw, pipelineGw, storageGwhPerYear, sourceIds: [...new Set(used.map((f) => f.sourceId))] };
}

/**
 * A fund's look-through from its issuer's holdings file. Holdings are the fund's positions in companies Leyden
 * lists. The area mix covers those holdings only (Leyden cannot classify the rest), so it sums to the share looked
 * through; regions come from the issuer's country weights and cover the whole fund.
 */
export function fundLookThrough(fund: FundData, companies: Record<string, Company>): FundLookThrough {
	const mix: Partial<Record<Area, number>> = {};
	for (const h of fund.holdings) {
		const g = companies[h.ticker]?.group;
		if (g && g !== 'fund') mix[g] = (mix[g] ?? 0) + h.weight;
	}
	const regions: Partial<Record<RegionKey, number>> = {};
	const total = fund.countries.reduce((s, c) => s + c.weight, 0);
	if (total > 0)
		for (const c of fund.countries) {
			const r = c.iso === 'other' ? 'R' : regionOf(c.iso);
			regions[r] = (regions[r] ?? 0) + c.weight / total;
		}
	return {
		holdings: fund.holdings.map((h) => ({ ...h })),
		mix: Object.fromEntries(AREAS.filter((a) => mix[a]).map((a) => [a, mix[a]!])),
		regions: Object.fromEntries(REGIONS.filter((r) => regions[r]).map((r) => [r, regions[r]!])),
		source: { asOf: fund.asOf, id: fund.sourceId }
	};
}
