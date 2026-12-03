// Display formatting shared by charts and pages.

/** Price in its trading currency, e.g. "$123.45", "DKK 812.50", "₩312,000". */
export function money(v: number, currency: string): string {
	const digits = v >= 1000 ? 0 : 2;
	return new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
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

/** "3 Dec 2026" from an ISO date. */
export function day(iso: string): string {
	return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
