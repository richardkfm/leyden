// The user's mix across the five transition areas against the target mix they set.
// Amounts are by area, never by stock: this is a calculator for the user's own targets, not advice.
import { AREAS, type Area } from './areas.ts';

export const TARGET_STEP = 5;

/** Equal shares, shown until the user sets targets of their own. Neutral by design: not a recommendation. */
export const STARTING_TARGETS: Record<Area, number> = { sol: 20, win: 20, sto: 20, grid: 20, own: 20 };

/** The targets to show: the user's own, or the starting values when they have set none. */
export function shownTargets(targets: Record<Area, number> | null): Record<Area, number> {
	return targets ?? { ...STARTING_TARGETS };
}

export type MixStatus = 'on' | 'over' | 'under';

export interface MixRow {
	area: Area;
	/** Current share of the amount classified by area, percent. */
	currentPct: number;
	targetPct: number;
	/** Current minus target, percentage points. */
	deltaPts: number;
	/** Amount that would match the target: positive is short of it, negative is above it. Portfolio currency. */
	toMatch: number;
	status: MixStatus;
}

/** Within this many percentage points of the target counts as on target. */
export const ON_TARGET_PTS = 1;

export function targetSum(targets: Record<Area, number>): number {
	return AREAS.reduce((s, a) => s + targets[a], 0);
}

/**
 * Gaps and amounts to match are shown only against the user's own targets, and only when they add up to 100%: against
 * the starting values they would read as advice, and targets that do not add up cannot all be met.
 */
export function showsGaps(targets: Record<Area, number> | null): boolean {
	return targets !== null && targetSum(targets) === 100;
}

/**
 * Moves one target a step up or down, to the next multiple of the step, within 0..100. Starting from no targets of
 * the user's own, the step applies to the starting values, which then become the user's own.
 */
export function stepTarget(current: Record<Area, number> | null, area: Area, dir: 1 | -1): Record<Area, number> {
	const targets = shownTargets(current);
	const v = targets[area];
	const next = dir > 0 ? Math.floor(v / TARGET_STEP) * TARGET_STEP + TARGET_STEP : Math.ceil(v / TARGET_STEP) * TARGET_STEP - TARGET_STEP;
	return { ...targets, [area]: Math.max(0, Math.min(100, next)) };
}

/**
 * Compares the amount by area (in the portfolio currency) with the target shares. Shares are of the transition amount
 * less the part no area can be given to (`unclassified`, e.g. a fund's holdings outside Leyden's list), so the five
 * shares add up to 100% and the amounts to match add up to 0.
 */
export function compareMix(byArea: Record<Area, number>, transition: number, targets: Record<Area, number>, unclassified = 0): MixRow[] {
	const classified = Math.max(0, transition - unclassified);
	return AREAS.map((area) => {
		const amount = byArea[area];
		const currentPct = classified > 0 ? (amount / classified) * 100 : 0;
		const targetPct = targets[area];
		const deltaPts = currentPct - targetPct;
		const toMatch = (targetPct / 100) * classified - amount;
		const status: MixStatus = Math.abs(deltaPts) < ON_TARGET_PTS ? 'on' : deltaPts > 0 ? 'over' : 'under';
		return { area, currentPct, targetPct, deltaPts, toMatch, status };
	});
}
