// Turns sourced company figures (data/company-capacity.csv) and fund holdings files into the figures
// look-through uses. Pure, so the rule of which figure counts for which kind of company lives in one place.
import { BASES, CAPACITY_METRICS, type Basis, type CapacityFigure, type CapacityMetric, type Company, type Dataset, type FundData, type Group } from '../data.ts';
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
	owned_gw: { label: 'Wind and solar owned', short: 'owned', caption: (w) => `Wind and solar owned on ${w}, by country` },
	shipped_gw_per_year: { label: 'Shipped a year', short: 'shipped a year', caption: (w) => `Shipped in the year to ${w}, by country` },
	pipeline_gw: { label: 'Pipeline or backlog', short: 'pipeline', caption: (w) => `Pipeline or backlog on ${w}, by country` },
	storage_gwh_per_year: { label: 'Storage a year', short: 'storage a year', caption: (w) => `Storage shipped in the year to ${w}, by country` }
};

/** The figure that best says what a company of this group builds: its capacity figure, else its storage. */
export function headlineMetric(group: Group): CapacityMetric | null {
	return BUILT[group] ?? (STORAGE[group] ? 'storage_gwh_per_year' : null);
}

const BASIS_TAG: Record<Basis, string> = { consolidated: 'consolidated', pro_rata: 'pro rata', lower_bound: 'lower bound' };

/**
 * The tag of a figure's basis after its value, e.g. "20 GW owned (pro rata)", or '' when the report states none.
 * Figures count as reported whatever their basis. `explain` says what consolidated means, where its tag first appears.
 */
export function basisLabel(basis: Basis | null | undefined, explain = false): string {
	if (!basis) return '';
	return explain && basis === 'consolidated' ? "consolidated, includes partners' shares" : BASIS_TAG[basis];
}

/** Bases of a company's figures that state one, by metric. */
export type Bases = Partial<Record<CapacityMetric, Basis>>;
/** Amounts by metric, e.g. a holding's watts or a company's figures. */
export type MetricAmounts = Partial<Record<CapacityMetric, number>>;
/** The part of each amount that comes from figures stating a basis, by metric and basis. */
export type BasisAmounts = Partial<Record<CapacityMetric, Partial<Record<Basis, number>>>>;

/** A company's figures that state a basis, by metric. */
export function companyBases(figs: Partial<Record<CapacityMetric, CapacityFigure>>): Bases {
	const out: Bases = {};
	for (const [m, f] of Object.entries(figs) as [CapacityMetric, CapacityFigure][]) if (f.basis) out[m] = f.basis;
	return out;
}

/** Each company's figures that state a basis, by ticker and metric, so holding lines can tag them. */
export function figureBases(capacity: Dataset['capacity']): Record<string, Bases> {
	const out: Record<string, Bases> = {};
	for (const [ticker, figs] of Object.entries(capacity)) {
		const b = companyBases(figs);
		if (Object.keys(b).length) out[ticker] = b;
	}
	return out;
}

/** Amounts that each come wholly from one figure, tagged with that figure's basis. */
export function basisAmounts(amounts: MetricAmounts, bases: Bases | undefined): BasisAmounts {
	const out: BasisAmounts = {};
	for (const [m, b] of Object.entries(bases ?? {}) as [CapacityMetric, Basis][]) {
		const v = amounts[m] ?? 0;
		if (v > 0) out[m] = { [b]: v };
	}
	return out;
}

/**
 * The basis tags of the amounts shown (above 0), by metric, e.g. "pro rata", or "partly pro rata" when only part of
 * the amount comes from figures of that basis (a fund's holdings). The first consolidated tag says what it means.
 */
export function basisTags(shown: MetricAmounts, parts: BasisAmounts | undefined): Partial<Record<CapacityMetric, string>> {
	const out: Partial<Record<CapacityMetric, string>> = {};
	let explained = false;
	for (const m of Object.keys(CAPACITY_METRICS) as CapacityMetric[]) {
		const total = shown[m] ?? 0;
		if (!(total > 0)) continue;
		const tags = BASES.flatMap((b) => {
			const v = parts?.[m]?.[b] ?? 0;
			if (!(v > 0)) return [];
			const text = basisLabel(b, !explained);
			explained ||= b === 'consolidated';
			// Rounding in a sum of parts is not a part left out.
			return [(v < total * (1 - 1e-9) ? 'partly ' : '') + text];
		});
		if (tags.length) out[m] = tags.join('; ');
	}
	return out;
}

/**
 * The figures a company page shows for this group: its capacity figure (BUILT), its pipeline and its storage where
 * they apply (companyCapacity gives 0 for the others). Funds show none: they are looked through to their holdings.
 */
export function groupMetrics(group: Group): CapacityMetric[] {
	const built = BUILT[group];
	return [
		...(built ? [built] : []),
		...(group === 'sto' || group === 'grid' || group === 'fund' ? [] : (['pipeline_gw'] as const)),
		...(STORAGE[group] ? (['storage_gwh_per_year'] as const) : [])
	];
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
 * through; regions come from the issuer's country weights and cover the whole fund (empty where it publishes none).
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
