// Scenario maths for the Pace chart: compound growth from the last built year to the target year.

export interface Point {
	year: number;
	value: number;
}

/** Growth from one value to the next, as a fraction (0.155 = 15.5%). */
export function growthRate(from: number, to: number): number {
	if (!(from > 0)) throw new Error('growthRate needs a positive starting value');
	return to / from - 1;
}

/** Growth of the latest year in a history sorted oldest first. */
export function latestGrowth(history: Point[]): number {
	if (history.length < 2) throw new Error('latestGrowth needs at least two years');
	const [a, b] = history.slice(-2);
	return growthRate(a.value, b.value);
}

/** capacity(y) = base x (1 + rate)^(y - baseYear), one point per year from baseYear to toYear. */
export function project(base: Point, rate: number, toYear: number): Point[] {
	const out: Point[] = [];
	for (let y = base.year; y <= toYear; y++) out.push({ year: y, value: base.value * (1 + rate) ** (y - base.year) });
	return out;
}

/** Constant yearly rate that takes `base` to `target` exactly in the target year. */
export function requiredRate(base: Point, target: Point): number {
	const n = target.year - base.year;
	if (n <= 0 || !(base.value > 0)) throw new Error('requiredRate needs a later target year and a positive base');
	return (target.value / base.value) ** (1 / n) - 1;
}

/** First whole year in which capacity reaches the target, or null if it never does. */
export function yearReached(base: Point, rate: number, target: number): number | null {
	if (base.value >= target) return base.year;
	if (rate <= 0) return null;
	// The small tolerance keeps an exact hit (e.g. the required rate itself) in its own year.
	return base.year + Math.ceil(Math.log(target / base.value) / Math.log(1 + rate) - 1e-9);
}

export interface Verdict {
	onTrack: boolean;
	/** Capacity in the target year at this rate. */
	atTargetYear: number;
	/** How far short of the target in the target year; 0 when on track. */
	shortfall: number;
	yearReached: number | null;
}

/** On track if capacity in the target year is at least the target. */
export function verdict(base: Point, rate: number, target: Point): Verdict {
	const atTargetYear = base.value * (1 + rate) ** (target.year - base.year);
	// Rounded so the required rate itself counts as on track despite floating point.
	const onTrack = Math.round((atTargetYear - target.value) * 1e9) >= 0;
	return { onTrack, atTargetYear, shortfall: onTrack ? 0 : target.value - atTargetYear, yearReached: yearReached(base, rate, target.value) };
}
