// The user's mix across the five transition areas against the target mix they set.
// Amounts are by area, never by stock: this is a calculator for the user's own targets, not advice.
import { AREAS, type Area } from './lookthrough.ts';

export const TARGET_STEP = 5;

export const AREA_LABELS: Record<Area, string> = {
	sol: 'Solar',
	win: 'Wind',
	sto: 'Batteries and storage',
	grid: 'Grid',
	own: 'Builders and owners'
};

export type MixStatus = 'on' | 'over' | 'under';

export interface MixRow {
	area: Area;
	/** Current share of the transition amount, percent. */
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

/** Moves one target a step up or down, to the next multiple of the step, within 0..100. */
export function stepTarget(targets: Record<Area, number>, area: Area, dir: 1 | -1): Record<Area, number> {
	const v = targets[area];
	const next = dir > 0 ? Math.floor(v / TARGET_STEP) * TARGET_STEP + TARGET_STEP : Math.ceil(v / TARGET_STEP) * TARGET_STEP - TARGET_STEP;
	return { ...targets, [area]: Math.max(0, Math.min(100, next)) };
}

/** Compares the amount by area (in the portfolio currency) with the target shares of the transition amount. */
export function compareMix(byArea: Record<Area, number>, transition: number, targets: Record<Area, number>): MixRow[] {
	return AREAS.map((area) => {
		const amount = byArea[area];
		const currentPct = transition > 0 ? (amount / transition) * 100 : 0;
		const targetPct = targets[area];
		const deltaPts = currentPct - targetPct;
		const toMatch = (targetPct / 100) * transition - amount;
		const status: MixStatus = Math.abs(deltaPts) < ON_TARGET_PTS ? 'on' : deltaPts > 0 ? 'over' : 'under';
		return { area, currentPct, targetPct, deltaPts, toMatch, status };
	});
}
