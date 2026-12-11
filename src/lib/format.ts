// Display formatting shared by charts and pages.

/** Price in its trading currency, e.g. "$123.45", "DKK 812.50", "₩312,000"; with `whole`, always without cents ("€15,300"). */
export function money(v: number, currency: string, whole = false): string {
	const digits = whole || v >= 1000 ? 0 : 2;
	return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
}

/** An amount a user entered, with cents only when it has them: "€2,500", "€2,500.50", "€0.49". */
export function moneyEntered(v: number, currency: string): string {
	const c = Math.round(v * 100) / 100;
	const digits = Number.isInteger(c) ? 0 : 2;
	return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(c);
}

/** The fewest decimals (0 to 2) that show every tick exactly, so all labels of an axis share one precision. */
export function tickDecimals(ticks: number[]): number {
	const decimals = (v: number) => [0, 1, 2].find((d) => Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) < 1e-6) ?? 2;
	return Math.max(0, ...ticks.map(decimals));
}

/**
 * Short axis labels for prices: "DKK 500", "$12.5", "₩400k". All labels get the same number of decimals, and only as
 * many as the ticks need; values from 10,000 up are compact.
 */
export function axisMoney(ticks: number[], currency: string): string[] {
	const d = tickDecimals(ticks.filter((t) => Math.abs(t) < 10_000));
	return ticks.map((t) =>
		Math.abs(t) >= 10_000
			? new Intl.NumberFormat('en-US', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 2 }).format(t).replace(/K$/, 'k')
			: new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: d, maximumFractionDigits: d }).format(t)
	);
}

/** `x.toFixed(d)`, but never "-0.0". */
export function fixed(x: number, d: number): string {
	const s = x.toFixed(d);
	return Number(s) === 0 ? (0).toFixed(d) : s;
}

/** The typographic minus sign (U+2212): as wide as "+" in tabular figures, read as "minus" by screen readers. */
export const MINUS = '\u2212';
const minus = (s: string) => s.replace(/^-/, MINUS);

/** Percentage with a sign, e.g. "+12.3%", "−4.0%". */
export function signedPct(v: number, digits = 1): string {
	const s = fixed(v, digits);
	return (Number(s) > 0 ? '+' : '') + minus(s) + '%';
}

/** A yearly rate given as a fraction, e.g. 0.168 → "16.8%". */
export const rate = (v: number, digits = 1) => minus(fixed(v * 100, digits)) + '%';

/** A number with a fixed precision and its unit, e.g. "11.2 TW", "8.2 billion". */
export const measure = (v: number, unit: string, digits = 1) => minus(num(Number(v.toFixed(digits)) || 0, digits)) + NBSP + unit;

/** Share 0..1 as a whole percent. */
export const share = (v: number) => Math.round(v * 100) + '%';

/** Joins a number and its unit, so a line never breaks between them. */
export const NBSP = '\u00a0';

/** "1 holding", "3 holdings". */
export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const nHoldings = (n: number) => count(n, 'holding', 'holdings');

function scaled(v: number, unit: string): string {
	const a = Math.abs(v);
	// Thresholds sit just below each step so rounding never shows "1000 W" or "1000 kW".
	if (a < 999.5) return Math.round(v) + NBSP + unit;
	const [d, p] = a < 999_500 ? [1e3, 'k'] : a < 999_500_000 ? [1e6, 'M'] : [1e9, 'G'];
	// Three significant figures. Decimals are chosen again after rounding, so 9.999 shows as "10.0", not "10.00".
	const digits = (x: number) => (Math.abs(x) < 10 ? 2 : Math.abs(x) < 100 ? 1 : 0);
	const x = v / d, r = Number(x.toFixed(digits(x)));
	return r.toFixed(digits(r)) + NBSP + p + unit;
}

/** Power in W, kW, MW or GW, e.g. look-through watts. */
export const power = (w: number) => scaled(w, 'W');
/** Energy in Wh, kWh, MWh or GWh. */
export const energy = (wh: number) => scaled(wh, 'Wh');

export function num(v: number, digits = 0): string {
	return v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/**
 * A sourced capacity figure with its unit: from 1 GW (GWh) up in GW with one decimal, below that in whole MW (MWh),
 * so a small figure reads "32 MW" rather than "0.032 GW" and every figure of a unit has the same precision.
 */
export function capacity(v: number, unit: 'GW' | 'GWh' = 'GW'): string {
	const mw = Math.round(v * 1000);
	if (v === 0 || Math.abs(mw) >= 1000) return minus(num(v, 1)) + NBSP + unit;
	const small = unit === 'GW' ? 'MW' : 'MWh';
	return (mw === 0 ? '<' + NBSP + '1' : minus(num(mw))) + NBSP + small;
}

/**
 * Shares (0..1) of one list as percentages with one precision: whole percent, or one decimal for all when a share
 * under 1% would say something with it (0.05% or more). A share above zero never reads as 0: below what the list's
 * precision shows it reads "<1%" (or "<0.1%").
 */
export function percents(shares: number[]): string[] {
	const d = shares.some((s) => s >= 0.0005 && s < 0.005) ? 1 : 0;
	const least = d ? 0.0005 : 0.005;
	return shares.map((s) => (s > 0 && s < least ? `<${d ? '0.1' : '1'}%` : num(s * 100, d) + '%'));
}

/** A market value in billions of US dollars, e.g. "$15.9 bn"; below $0.1 bn with two decimals, so it does not read "$0.0 bn". */
export function usdBn(v: number): string {
	return '$' + num(v, v > 0 && v < 0.095 ? 2 : 1) + NBSP + 'bn';
}

/** "3 Dec 2026" from an ISO date. */
export function day(iso: string): string {
	return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** "27 Nov to 4 Dec 2026", "30 Dec 2026 to 2 Jan 2027", or one day when both are the same, from ISO dates. */
export function dayRange(from: string, to: string): string {
	if (from === to) return day(from);
	if (from.slice(0, 4) !== to.slice(0, 4)) return `${day(from)} to ${day(to)}`;
	const short = new Date(from + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
	return `${short} to ${day(to)}`;
}
