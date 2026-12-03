// Small helpers for the hand-written SVG charts: scales, axis ticks and path strings.

export type Scale = (v: number) => number;

/** Maps [d0, d1] onto [r0, r1]. */
export function linear([d0, d1]: [number, number], [r0, r1]: [number, number]): Scale {
	const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0);
	return (v) => r0 + (v - d0) * k;
}

/** Round tick values (steps of 1, 2 or 5 times a power of ten) covering [lo, hi]. */
export function niceTicks(lo: number, hi: number, count = 5): number[] {
	if (!(hi > lo)) return [lo];
	const raw = (hi - lo) / Math.max(1, count - 1);
	const p = 10 ** Math.floor(Math.log10(raw));
	const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw * 0.999) ?? 10 * p;
	const start = Math.floor(lo / step + 1e-9) * step;
	const out: number[] = [];
	for (let v = start; v < hi + step - 1e-9 * step; v += step) out.push(Number(v.toPrecision(12)));
	return out;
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
