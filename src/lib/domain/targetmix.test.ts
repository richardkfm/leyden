import { describe, expect, it } from 'vitest';
import { compareMix, shownTargets, showsGaps, STARTING_TARGETS, stepTarget, targetSum } from './targetmix.ts';

const DEFAULT_TARGETS = { sol: 25, win: 20, sto: 20, grid: 15, own: 20 };

const zero = { sol: 0, win: 0, sto: 0, grid: 0, own: 0 };

describe('targetSum', () => {
	it('adds the five targets', () => {
		expect(targetSum(DEFAULT_TARGETS)).toBe(100);
		expect(targetSum({ ...DEFAULT_TARGETS, sol: 30 })).toBe(105);
	});
});

describe('starting values', () => {
	it('are equal shares adding up to 100, shown until the user sets their own', () => {
		expect(STARTING_TARGETS).toEqual({ sol: 20, win: 20, sto: 20, grid: 20, own: 20 });
		expect(shownTargets(null)).toEqual(STARTING_TARGETS);
		expect(shownTargets(DEFAULT_TARGETS)).toBe(DEFAULT_TARGETS);
	});
	it('become the user\'s own with the first step', () => {
		expect(stepTarget(null, 'sol', 1)).toEqual({ ...STARTING_TARGETS, sol: 25 });
		expect(STARTING_TARGETS.sol).toBe(20);
	});
});

describe('showsGaps (U4-2)', () => {
	it("only against targets of the user's own that add up to 100%", () => {
		expect(showsGaps(null)).toBe(false);
		expect(showsGaps(DEFAULT_TARGETS)).toBe(true);
		// One step from the starting values: the user's own, but 105%.
		expect(showsGaps(stepTarget(null, 'sol', 1))).toBe(false);
		expect(showsGaps({ ...DEFAULT_TARGETS, sol: 20 })).toBe(false);
	});
});

describe('stepTarget', () => {
	it('moves in steps of 5 and leaves the others alone', () => {
		expect(stepTarget(DEFAULT_TARGETS, 'sol', 1)).toEqual({ ...DEFAULT_TARGETS, sol: 30 });
		expect(stepTarget(DEFAULT_TARGETS, 'grid', -1)).toEqual({ ...DEFAULT_TARGETS, grid: 10 });
	});
	it('stays within 0 and 100', () => {
		expect(stepTarget({ ...zero }, 'sol', -1).sol).toBe(0);
		expect(stepTarget({ ...zero, win: 100 }, 'win', 1).win).toBe(100);
	});
	it('snaps values off the grid to the next step', () => {
		expect(stepTarget({ ...zero, sol: 22 }, 'sol', 1).sol).toBe(25);
		expect(stepTarget({ ...zero, sol: 22 }, 'sol', -1).sol).toBe(20);
		expect(stepTarget({ ...zero, sol: 3 }, 'sol', -1).sol).toBe(0);
	});
	it('does not change its input', () => {
		const t = { ...DEFAULT_TARGETS };
		stepTarget(t, 'sol', 1);
		expect(t).toEqual(DEFAULT_TARGETS);
	});
});

describe('compareMix', () => {
	it('shows the current share and the amount by area that would match the target', () => {
		const rows = compareMix({ sol: 500, win: 0, sto: 200, grid: 150, own: 150 }, 1000, DEFAULT_TARGETS);
		const sol = rows.find((r) => r.area === 'sol')!;
		expect(sol).toMatchObject({ currentPct: 50, targetPct: 25, deltaPts: 25, toMatch: -250, status: 'over' });
		const win = rows.find((r) => r.area === 'win')!;
		expect(win).toMatchObject({ currentPct: 0, targetPct: 20, toMatch: 200, status: 'under' });
		expect(rows.find((r) => r.area === 'sto')!.status).toBe('on');
		expect(rows.map((r) => r.area)).toEqual(['sol', 'win', 'sto', 'grid', 'own']);
	});
	it('leaves the unclassified part out of the shares and the amounts to match (B4-1)', () => {
		// 700 of 1000 is in fund holdings no area can be given to; the 300 classified is split equally.
		const rows = compareMix({ sol: 60, win: 60, sto: 60, grid: 60, own: 60 }, 1000, STARTING_TARGETS, 700);
		expect(rows.every((r) => r.currentPct === 20 && r.status === 'on' && Math.abs(r.toMatch) < 1e-9)).toBe(true);
		expect(compareMix({ ...zero }, 100, STARTING_TARGETS, 100).every((r) => r.currentPct === 0 && r.toMatch === 0)).toBe(true);
	});
	it('counts less than one point away as on target', () => {
		const rows = compareMix({ sol: 255, win: 195, sto: 200, grid: 150, own: 200 }, 1000, DEFAULT_TARGETS);
		expect(rows.every((r) => r.status === 'on')).toBe(true);
	});
	it('the amounts to match sum to zero when the targets add up to 100', () => {
		const rows = compareMix({ sol: 700, win: 100, sto: 0, grid: 0, own: 200 }, 1000, DEFAULT_TARGETS);
		expect(rows.reduce((s, r) => s + r.toMatch, 0)).toBeCloseTo(0);
	});
	it('handles an empty portfolio', () => {
		const rows = compareMix(zero, 0, DEFAULT_TARGETS);
		expect(rows.every((r) => r.currentPct === 0 && r.toMatch === 0)).toBe(true);
	});
});
