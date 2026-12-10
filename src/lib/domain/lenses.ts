import { capacity, fixed, measure, NBSP, signedPct } from '../format.ts';

export type LensKey = 'built' | 'added' | 'planned' | 'batteries' | 'demand' | 'gap';
export type Rgb = [number, number, number];

export interface Lens {
	key: LensKey;
	label: string;
	/** Legend text. {y} is replaced with the data year, {p} with the year before. */
	desc: string;
	unit: 'GW' | '% a year' | '%';
	log: boolean;
	lo: Rgb;
	hi: Rgb;
}

export const LENSES: Lens[] = [
	{ key: 'built', label: 'Built', desc: 'Installed renewable capacity, end of {y}, GW', unit: 'GW', log: true, lo: [36, 58, 84], hi: [150, 205, 255] },
	{ key: 'added', label: 'Added', desc: 'Net renewable capacity added in {y}, GW', unit: 'GW', log: true, lo: [36, 58, 84], hi: [150, 205, 255] },
	{ key: 'planned', label: 'Planned', desc: 'Solar and wind pipeline: announced, permitted or under construction, GW', unit: 'GW', log: true, lo: [28, 66, 70], hi: [110, 232, 220] },
	{ key: 'batteries', label: 'Batteries', desc: 'Battery storage installed, end of {y}, GW', unit: 'GW', log: true, lo: [44, 68, 32], hi: [196, 236, 112] },
	{ key: 'demand', label: 'Demand', desc: 'Electricity demand growth, {y} against {p}, % a year', unit: '% a year', log: false, lo: [58, 42, 80], hi: [218, 176, 255] },
	{ key: 'gap', label: 'Gap', desc: 'Share of the national 2030 target still to be built, %', unit: '%', log: false, lo: [84, 44, 24], hi: [255, 156, 88] }
];

export const LENS_KEYS: LensKey[] = LENSES.map((l) => l.key);
const BY_KEY = Object.fromEntries(LENSES.map((l) => [l.key, l])) as Record<LensKey, Lens>;
export const lensOf = (key: LensKey): Lens => BY_KEY[key];

/**
 * Countries without a value on a layer: a neutral grey ground with 1 px diagonal lines in --night-rule, every
 * `step` px, so "no data" never reads as the low end of a ramp. The globe draws it as a pattern, the legend as a swatch.
 */
export const NO_DATA = { ground: '#333B45', line: '#5B7189', step: 6 } as const;
/** What fillFor returns for a country without a value; the globe fills it with the NO_DATA hatch. */
export const NO_DATA_FILL = 'no-data';
/** The same hatch in CSS, for the legend swatch: the lines' spacing across the stripes is step / √2. */
export const NO_DATA_CSS = `repeating-linear-gradient(135deg, ${NO_DATA.line} 0 1px, ${NO_DATA.ground} 1px ${(NO_DATA.step / Math.SQRT2).toFixed(2)}px)`;

/** Log lenses give every value at or below this (GW), negative ones included, the lowest colour. */
export const LOG_FLOOR = 0.1;

/** Position of `v` between the domain ends, 0..1. Log lenses clamp tiny and negative values. */
export function scale(v: number, min: number, max: number, log: boolean): number {
	const f = (x: number) => (log ? Math.log10(Math.max(x, LOG_FLOOR)) : x);
	const lo = f(min), hi = f(max);
	if (hi === lo) return 1;
	return Math.min(1, Math.max(0, (f(v) - lo) / (hi - lo)));
}

export function mix(lo: Rgb, hi: Rgb, t: number): string {
	return 'rgb(' + lo.map((v, i) => Math.round(v + (hi[i] - v) * t)).join(',') + ')';
}

/**
 * Domain for colouring, and the legend's end labels, so both are real data values.
 * Log lenses use the true min and max (scale() clamps values below 0.1 GW to the
 * lowest colour). Linear lenses use the 2nd and 98th percentile so a few outliers
 * (tiny grids with huge swings) do not wash out every other country.
 */
export function domain(values: number[], log: boolean): [number, number] {
	if (!values.length) return [0, 1];
	const s = [...values].sort((a, b) => a - b);
	if (log) return [s[0], s[s.length - 1]];
	const q = (p: number) => s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
	return [q(0.02), q(0.98)];
}

/** Decimals for a GW figure of this size: whole GW from 100, one decimal from 10, else two. */
const gwDigits = (a: number) => (a >= 99.95 ? 0 : a >= 9.995 ? 1 : 2);

/** A value of a lens with its unit; `digits` fixes the GW precision (see formatValues). */
export function formatValue(v: number, unit: Lens['unit'], digits?: number): string {
	if (unit === 'GW') {
		const a = Math.abs(v);
		// Below 1 GW in MW, as everywhere else on the site.
		if (a < 0.9995) return v === 0 ? '0' + NBSP + 'GW' : capacity(v);
		return measure(v, 'GW', digits ?? gwDigits(a));
	}
	if (unit === '% a year') return signedPct(v, Math.abs(v) < 0.1 ? 2 : 1) + ' a year';
	return fixed(v, 0) + '%';
}

/** The values of one list (bars, slices) with one precision, chosen from the largest: "440 GW", "46 GW", not "46.0 GW". */
export function formatValues(vs: number[], unit: Lens['unit']): string[] {
	const digits = gwDigits(Math.max(0, ...vs.map(Math.abs)));
	return vs.map((v) => formatValue(v, unit, digits));
}

export function describeLens(l: Lens, year: number | undefined): string {
	if (year === undefined) return l.desc.replace(/,? ?(end of |in )?\{y\}( against \{p\})?/, '');
	return l.desc.replace('{y}', String(year)).replace('{p}', String(year - 1));
}

/**
 * Legend end labels. Linear lenses are clipped to percentiles, so their ends say so. Log lenses label the low end
 * with the floor when the smallest value is below it, since everything up to the floor shares the lowest colour.
 */
export function legendEnds(dom: [number, number], l: Lens): [string, string] {
	const lo = formatValue(dom[0], l.unit), hi = formatValue(dom[1], l.unit);
	if (l.log) return [dom[0] < LOG_FLOOR ? '≤ ' + formatValue(LOG_FLOOR, l.unit) : lo, hi];
	return ['≤ ' + lo, '≥ ' + hi];
}
