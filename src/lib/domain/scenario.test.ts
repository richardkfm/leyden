import { describe, expect, it } from 'vitest';
import { growthRate, latestGrowth, project, requiredRate, verdict, yearReached } from './scenario.ts';

const base = { year: 2025, value: 5.155 };
const target = { year: 2030, value: 11.2 };

describe('growth', () => {
	it('computes the rate between two values', () => {
		expect(growthRate(4.462, 5.155)).toBeCloseTo(0.1553, 4);
		expect(() => growthRate(0, 1)).toThrow();
	});
	it('takes the last two years of a history', () => {
		expect(latestGrowth([{ year: 2023, value: 1 }, { year: 2024, value: 2 }, { year: 2025, value: 3 }])).toBeCloseTo(0.5);
		expect(() => latestGrowth([base])).toThrow();
	});
});

describe('project', () => {
	it('compounds from the base year', () => {
		const p = project({ year: 2025, value: 100 }, 0.1, 2027);
		expect(p.map((x) => x.year)).toEqual([2025, 2026, 2027]);
		expect(p[2].value).toBeCloseTo(121);
	});
});

describe('requiredRate', () => {
	it('reaches the target exactly in the target year', () => {
		const r = requiredRate(base, target);
		expect(r).toBeCloseTo(0.1679, 4);
		expect(project(base, r, 2030).at(-1)!.value).toBeCloseTo(11.2, 9);
	});
	it('rejects a target year not after the base', () => {
		expect(() => requiredRate(base, { year: 2025, value: 11.2 })).toThrow();
	});
});

describe('yearReached', () => {
	it('is the first whole year at or above the target', () => {
		expect(yearReached(base, 0.2, 11.2)).toBe(2030);
		expect(yearReached(base, 0.25, 11.2)).toBe(2029);
		expect(yearReached(base, 0.155, 11.2)).toBe(2031);
	});
	it('counts the required rate in the target year', () => {
		expect(yearReached(base, requiredRate(base, target), 11.2)).toBe(2030);
	});
	it('handles no growth and a target already met', () => {
		expect(yearReached(base, 0, 11.2)).toBeNull();
		expect(yearReached(base, -0.1, 11.2)).toBeNull();
		expect(yearReached({ year: 2025, value: 12 }, 0, 11.2)).toBe(2025);
	});
});

describe('verdict', () => {
	it('is off track below the required rate, with the shortfall', () => {
		const v = verdict(base, 0.155, target);
		expect(v.onTrack).toBe(false);
		expect(v.atTargetYear).toBeCloseTo(10.596, 3);
		expect(v.shortfall).toBeCloseTo(0.604, 3);
		expect(v.yearReached).toBe(2031);
	});
	it('is on track at or above the required rate', () => {
		expect(verdict(base, requiredRate(base, target), target).onTrack).toBe(true);
		const v = verdict(base, 0.2, target);
		expect(v).toMatchObject({ onTrack: true, shortfall: 0, yearReached: 2030 });
	});
});
