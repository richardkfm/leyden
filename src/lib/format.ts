// Display formatting shared by charts and pages.

/** Price in its trading currency, e.g. "$123.45", "DKK 812.50", "₩312,000". */
export function money(v: number, currency: string): string {
	const digits = v >= 1000 ? 0 : 2;
	return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
}

/**
 * Short axis labels for prices: "DKK 500", "$12.5", "₩400k". All labels get the same number of decimals, and only as
 * many as the ticks need; values from 10,000 up are compact.
 */
export function axisMoney(ticks: number[], currency: string): string[] {
	const decimals = (v: number) => [0, 1, 2].find((d) => Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) < 1e-6) ?? 2;
	const plain = ticks.filter((t) => Math.abs(t) < 10_000);
	const d = Math.max(0, ...plain.map(decimals));
	return ticks.map((t) =>
		Math.abs(t) >= 10_000
			? new Intl.NumberFormat('en-US', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 2 }).format(t).replace(/K$/, 'k')
			: new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: d, maximumFractionDigits: d }).format(t)
	);
}

/** Percentage with a sign, e.g. "+12.3%", "-4.0%". */
export function signedPct(v: number, digits = 1): string {
	const s = v.toFixed(digits);
	if (Number(s) === 0) return (0).toFixed(digits) + '%';
	return (Number(s) > 0 ? '+' : '') + s + '%';
}

export function num(v: number, digits = 0): string {
	return v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/**
 * A sourced capacity figure with its unit: from 1 GW (GWh) up in GW with one decimal, below that in whole MW (MWh),
 * so a small figure reads "32 MW" rather than "0.032 GW" and every figure of a unit has the same precision.
 */
export function capacity(v: number, unit: 'GW' | 'GWh' = 'GW'): string {
	const mw = Math.round(v * 1000);
	if (v === 0 || Math.abs(mw) >= 1000) return `${num(v, 1)} ${unit}`;
	const small = unit === 'GW' ? 'MW' : 'MWh';
	return mw === 0 ? `< 1 ${small}` : `${num(mw)} ${small}`;
}

/** Shares (0..1) of one list as percentages with one precision: whole percent, or one decimal for all when a share would read as 0%. */
export function percents(shares: number[]): string[] {
	const d = shares.some((s) => s > 0 && s < 0.005) ? 1 : 0;
	return shares.map((s) => num(s * 100, d) + '%');
}

/** A market value in billions of US dollars, e.g. "$15.9 bn". */
export function usdBn(v: number): string {
	return `$${num(v, 1)} bn`;
}

/** "3 Dec 2026" from an ISO date. */
export function day(iso: string): string {
	return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
