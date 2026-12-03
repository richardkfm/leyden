export type LensKey = 'built' | 'added' | 'planned' | 'batteries' | 'demand' | 'gap';
export type Rgb = [number, number, number];

export interface Lens {
	key: LensKey;
	label: string;
	desc: string;
	unit: 'GW' | '% a year' | '%';
	log: boolean;
	lo: Rgb;
	hi: Rgb;
}

export const LENSES: Lens[] = [
	{ key: 'built', label: 'Built', desc: 'Installed renewable capacity, end of 2025, GW', unit: 'GW', log: true, lo: [36, 58, 84], hi: [150, 205, 255] },
	{ key: 'added', label: 'Added', desc: 'Net renewable capacity added in 2025, GW', unit: 'GW', log: true, lo: [36, 58, 84], hi: [150, 205, 255] },
	{ key: 'planned', label: 'Planned', desc: 'Solar and wind pipeline: announced, permitted or under construction, GW', unit: 'GW', log: true, lo: [28, 66, 70], hi: [110, 232, 220] },
	{ key: 'batteries', label: 'Batteries', desc: 'Battery storage installed, end of 2025, GW', unit: 'GW', log: true, lo: [44, 68, 32], hi: [196, 236, 112] },
	{ key: 'demand', label: 'Demand', desc: 'Electricity demand growth, 2025 against 2024, % a year', unit: '% a year', log: false, lo: [58, 42, 80], hi: [218, 176, 255] },
	{ key: 'gap', label: 'Gap', desc: 'Share of the national 2030 target still to be built, %', unit: '%', log: false, lo: [84, 44, 24], hi: [255, 156, 88] }
];

export const NO_DATA_FILL = '#2B3A4A';

/** Position of `v` between the domain ends, 0..1. Log lenses clamp tiny and negative values. */
export function scale(v: number, min: number, max: number, log: boolean): number {
	const f = (x: number) => (log ? Math.log10(Math.max(x, 0.1)) : x);
	const lo = f(min), hi = f(max);
	if (hi === lo) return 1;
	return Math.min(1, Math.max(0, (f(v) - lo) / (hi - lo)));
}

export function mix(lo: Rgb, hi: Rgb, t: number): string {
	return 'rgb(' + lo.map((v, i) => Math.round(v + (hi[i] - v) * t)).join(',') + ')';
}

/**
 * Domain for colouring. Linear lenses use the 2nd and 98th percentile so a few
 * outliers (tiny grids with huge swings) do not wash out every other country.
 */
export function domain(values: number[], log: boolean): [number, number] {
	if (!values.length) return [0, 1];
	const s = [...values].sort((a, b) => a - b);
	if (log) return [Math.max(s[0], 0.1), s[s.length - 1]];
	const q = (p: number) => s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
	return [q(0.02), q(0.98)];
}

export function formatValue(v: number, unit: Lens['unit']): string {
	if (unit === 'GW') {
		const a = Math.abs(v);
		const n = a >= 100 ? Math.round(v).toLocaleString('en-US') : a >= 10 ? v.toFixed(1) : a >= 1 ? v.toFixed(2) : v.toFixed(3);
		return n + ' GW';
	}
	if (unit === '% a year') return (v > 0 ? '+' : '') + v.toFixed(1) + '% a year';
	return v.toFixed(0) + '%';
}
