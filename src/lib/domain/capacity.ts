// Turns sourced company figures (data/company-capacity.csv) and fund holdings files into the figures
// look-through uses. Pure, so the open rule about makers lives in one place.
import type { CapacityFigure, CapacityMetric, Company, FundData, Group } from '../data.ts';
import type { FundLookThrough, RegionKey } from '../market.ts';
import { AREAS, REGIONS, regionOf, type Area } from './lookthrough.ts';

export interface CompanyCapacity {
	/** Null: no sourced figure. 0: does not apply to this kind of company. */
	builtGw: number | null;
	pipelineGw: number | null;
	storageGwhPerYear: number | null;
	/** Source ids of the figures used. */
	sourceIds: string[];
}

/**
 * Which reported figure counts as "capacity built" by group. Owners count capacity they own; makers count what
 * they ship in a year. That makers' rule is an open decision (it double-counts with owners); change it here.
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

/** The figure that best says what a company of this group builds: what counts as built, else its storage. */
export function headlineMetric(group: Group): CapacityMetric | null {
	return BUILT[group] ?? (STORAGE[group] ? 'storage_gwh_per_year' : null);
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
		asOf: fund.asOf,
		sourceId: fund.sourceId
	};
}
