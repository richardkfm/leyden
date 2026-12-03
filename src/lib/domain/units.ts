// Display formatting for power, energy, money and shares.
import type { Currency } from './lookthrough.ts';

function scaled(v: number, unit: string): string {
	const a = Math.abs(v);
	// Thresholds sit just below each step so rounding never shows "1000 W" or "1000 kW".
	if (a < 999.5) return Math.round(v) + ' ' + unit;
	const [d, p] = a < 999_500 ? [1e3, 'k'] : a < 999_500_000 ? [1e6, 'M'] : [1e9, 'G'];
	// Three significant figures. Decimals are chosen again after rounding, so 9.999 shows as "10.0", not "10.00".
	const digits = (x: number) => (Math.abs(x) < 10 ? 2 : Math.abs(x) < 100 ? 1 : 0);
	const x = v / d, r = Number(x.toFixed(digits(x)));
	return r.toFixed(digits(r)) + ' ' + p + unit;
}

/** Power in W, kW, MW or GW. */
export const formatPower = (w: number) => scaled(w, 'W');
/** Energy in Wh, kWh, MWh or GWh. */
export const formatEnergy = (wh: number) => scaled(wh, 'Wh');

export function formatMoney(amount: number, currency: Currency): string {
	return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(amount);
}

/** Share 0..1 as a whole percent. */
export const formatShare = (share: number) => Math.round(share * 100) + '%';
