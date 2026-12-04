// The public ranking: built watts per EUR 1,000. Only the allow-listed fields below ever leave the
// server; amounts, holdings, totals, currency, email and ids never do.
import { AREAS, type Area, type LookThrough } from './lookthrough.ts';

export interface PublicRankingEntry {
	handle: string;
	/** Rounded to whole watts. */
	wattsPer1000Eur: number;
	/** Share of the transition holdings by area, in whole percent adding up to 100, or null if kept private. */
	mix: Record<Area, number> | null;
}

/** Whole percents that add up to exactly 100 (largest remainder), or null if there is nothing to split. */
export function mixPercent(byArea: Record<Area, number>): Record<Area, number> | null {
	const sum = AREAS.reduce((s, a) => s + (byArea[a] > 0 ? byArea[a] : 0), 0);
	if (!(sum > 0)) return null;
	const exact = AREAS.map((a) => ((byArea[a] > 0 ? byArea[a] : 0) / sum) * 100);
	const out = exact.map(Math.floor);
	let left = 100 - out.reduce((s, v) => s + v, 0);
	const order = exact.map((v, i) => [v - Math.floor(v), i] as const).sort((x, y) => y[0] - x[0] || x[1] - y[1]);
	for (const [, i] of order) {
		if (left <= 0) break;
		out[i]++;
		left--;
	}
	return Object.fromEntries(AREAS.map((a, i) => [a, out[i]])) as Record<Area, number>;
}

/**
 * Builds the public entry. Copies only the allow-listed fields, so whatever else the inputs carry
 * (email, id, amounts) cannot reach a response.
 */
export function toPublicEntry(
	user: { handle: string; showMix: boolean },
	lt: Pick<LookThrough, 'wattsPer1000Eur' | 'byArea'>
): PublicRankingEntry {
	return {
		handle: String(user.handle),
		wattsPer1000Eur: Number.isFinite(lt.wattsPer1000Eur) ? Math.round(lt.wattsPer1000Eur) : 0,
		mix: user.showMix ? mixPercent(lt.byArea) : null
	};
}

/** Highest first; ties by handle so the order is stable. */
export function sortRanking(entries: PublicRankingEntry[]): PublicRankingEntry[] {
	return [...entries].sort((a, b) => b.wattsPer1000Eur - a.wattsPer1000Eur || a.handle.localeCompare(b.handle));
}

export interface Histogram {
	/** Upper edge of the last bin; values above it are counted in the last bin. */
	max: number;
	step: number;
	counts: number[];
}

/** Rounds up to 1, 2 or 5 times a power of ten, so axis ticks are readable. */
export function niceCeil(v: number): number {
	if (!(v > 0)) return 1;
	const p = 10 ** Math.floor(Math.log10(v));
	for (const m of [1, 2, 5, 10]) if (m * p >= v) return m * p;
	return 10 * p;
}

export function histogram(values: number[], bins = 20): Histogram {
	const max = niceCeil(Math.max(0, ...values));
	const step = max / bins;
	const counts = Array<number>(bins).fill(0);
	for (const v of values) counts[Math.min(bins - 1, Math.max(0, Math.floor(v / step)))]++;
	return { max, step, counts };
}

/** Ranks for values sorted from highest to lowest; equal values share a rank (1, 1, 3). */
export function competitionRanks(sortedDesc: number[]): number[] {
	return sortedDesc.map((v, i) => (i > 0 && sortedDesc[i - 1] === v ? -1 : i + 1)).map((r, i, all) => {
		let j = i;
		while (all[j] === -1) j--;
		return all[j];
	});
}

export interface Standing {
	rank: number;
	/** Other entries with exactly the same value. */
	tiedWith: number;
	/** Share of the other entries with a lower value, in whole percent; null when there are no others. */
	betterThanPct: number | null;
}

/** Where `value` stands among all values (its own included). */
export function standing(values: number[], value: number): Standing {
	const above = values.filter((v) => v > value).length;
	const below = values.filter((v) => v < value).length;
	const others = values.length - 1;
	return { rank: above + 1, tiedWith: Math.max(0, values.length - above - below - 1), betterThanPct: others > 0 ? Math.round((below / others) * 100) : null };
}
