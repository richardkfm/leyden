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

/** A sourced GW or GWh figure: one decimal from 1 up, more below so that a small figure never reads as 0. */
export function capacity(v: number): string {
	return num(v, v >= 1 || v === 0 ? 1 : v >= 0.1 ? 2 : 3);
}

/** "3 Dec 2026" from an ISO date. */
export function day(iso: string): string {
	return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
