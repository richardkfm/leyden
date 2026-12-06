// Small helpers for the hand-written SVG charts: scales, axis ticks and path strings.

export type Scale = (v: number) => number;

/** Maps [d0, d1] onto [r0, r1]. */
export function linear([d0, d1]: [number, number], [r0, r1]: [number, number]): Scale {
	const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0);
	return (v) => r0 + (v - d0) * k;
}

/** Multipliers of a power of ten that make round axis values. Every chart picks its steps and ends from this list. */
export const NICE_STEPS = [1, 2, 2.5, 3, 5, 10];

/** The smallest m × 10^k at or above `v`, with m from `steps`: 11.5 becomes 20, 2,069 becomes 2,500. */
export function niceCeil(v: number, steps: number[] = NICE_STEPS): number {
	if (!(v > 0)) return 1;
	const p = 10 ** Math.floor(Math.log10(v));
	return Number(((steps.find((m) => m * p >= v * (1 - 1e-9)) ?? 10) * p).toPrecision(12));
}

/** Round tick values, `count` or a few fewer, covering [lo, hi]. */
export function niceTicks(lo: number, hi: number, count = 5): number[] {
	if (!(hi > lo)) return [lo];
	const step = niceCeil((hi - lo) / Math.max(1, count - 1));
	const start = Math.floor(lo / step + 1e-9) * step;
	const out: number[] = [];
	for (let v = start; v < hi + step - 1e-9 * step; v += step) out.push(Number(v.toPrecision(12)));
	return out;
}

/** Ticks from 0 to the lowest round value at or above `top`, with `min` to `max` ticks, so 11.5 ends at 12 (step 3), not 15. */
export function ticksUpTo(top: number, min = 4, max = 6): number[] {
	if (!(top > 0)) return [0];
	const k = Math.floor(Math.log10(top));
	let best: { step: number; n: number } | null = null;
	for (const p of [10 ** (k - 1), 10 ** k])
		for (const m of NICE_STEPS) {
			const step = m * p, n = Math.ceil(top / step - 1e-9);
			if (n + 1 < min || n + 1 > max) continue;
			// Lowest end wins; on a tie, fewer ticks.
			if (!best || n * step < best.n * best.step - 1e-9 || (Math.abs(n * step - best.n * best.step) < 1e-9 && n < best.n)) best = { step, n };
		}
	if (!best) return niceTicks(0, top, max);
	const { step, n } = best;
	return Array.from({ length: n + 1 }, (_, i) => Number((i * step).toPrecision(12)));
}

/** Round ticks that lie inside [lo, hi], for an axis whose domain is fitted to the data rather than to the ticks. */
export function innerTicks(lo: number, hi: number, count = 5): number[] {
	const inside = niceTicks(lo, hi, count).filter((t) => t >= lo - 1e-9 && t <= hi + 1e-9);
	return inside.length >= 2 ? inside : niceTicks(lo, hi, count * 2).filter((t) => t >= lo - 1e-9 && t <= hi + 1e-9);
}

/** SVG path through points, as "M x y L x y ...". */
export function linePath(points: [number, number][]): string {
	return points.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join(' ');
}

/** Ring segment of a donut centred on (cx, cy), from angle a0 to a1 (radians, 0 = 12 o'clock, clockwise). */
export function arcPath(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): string {
	// A full circle cannot be drawn with one arc, so stop just short of it.
	const end = a1 - a0 >= Math.PI * 2 ? a0 + Math.PI * 2 - 1e-4 : a1;
	const pt = (r: number, a: number) => (cx + r * Math.sin(a)).toFixed(2) + ' ' + (cy - r * Math.cos(a)).toFixed(2);
	const large = end - a0 > Math.PI ? 1 : 0;
	return `M${pt(r1, a0)} A${r1} ${r1} 0 ${large} 1 ${pt(r1, end)} L${pt(r0, end)} A${r0} ${r0} 0 ${large} 0 ${pt(r0, a0)} Z`;
}

/** Every n-th value, always keeping the last, so long series draw quickly. */
export function thin<T>(values: T[], max: number): T[] {
	if (values.length <= max) return values;
	const step = Math.ceil(values.length / max);
	const out = values.filter((_, i) => i % step === 0);
	if (out.at(-1) !== values.at(-1)) out.push(values.at(-1)!);
	return out;
}

/** Index of the point nearest to a fraction (0..1) along a series of n points. */
export function nearestIndex(fraction: number, n: number): number {
	return Math.round(Math.min(1, Math.max(0, fraction)) * (n - 1));
}

/** Maps [0, max] onto [r0, r1] by square root, so a few large values do not squeeze the rest into one corner. */
export function sqrtScale(max: number, [r0, r1]: [number, number]): Scale {
	return (v) => r0 + (max > 0 ? Math.sqrt(Math.max(0, v) / max) : 0) * (r1 - r0);
}

/**
 * Ticks for a square-root axis from 0 to `max`: 0, then round values (1, 2 or 5 times a power of ten) and `max`,
 * leaving out any that would sit closer than `minGap` (in range units) to the one before.
 */
export function sqrtTicks(max: number, scale: Scale, minGap: number): number[] {
	const out = [0];
	const round: number[] = [];
	for (let p = 1e-3; p < max; p *= 10) for (const m of [1, 2, 5]) if (m * p < max) round.push(Number((m * p).toPrecision(6)));
	for (const t of [...round, max]) {
		if (scale(t) - scale(out[out.length - 1]) < minGap) {
			// The end of the axis always shows; it replaces a round value too close to it.
			if (t === max && out.length > 1) out[out.length - 1] = max;
			continue;
		}
		out.push(t);
	}
	return out;
}
