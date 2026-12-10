// Edits to a list of holdings. Pure: each returns a new list.
// Amounts the user types are rounded to cents and capped at MAX_AMOUNT. Amounts derived from them (currency
// conversion) keep full precision and are rounded only for display, so switching back and forth loses nothing.
import { cents, MAX_AMOUNT, MAX_HOLDINGS } from '../portfolio.ts';
import type { DecimalStyle } from './brokercsv.ts';
import { convert, OTHER, type Currency, type Holding } from './lookthrough.ts';

export type AmountCheck =
	| { ok: true; amount: number; capped: boolean }
	| { ok: false; reason: 'invalid' | 'negative' | 'zero' };

/**
 * Checks an amount the user entered (null if the text could not be read as a number).
 * Rounds to cents; anything over MAX_AMOUNT is capped, and `capped` says so.
 * `allowZero` is for editing an existing row, where 0 is a valid amount.
 */
export function checkAmount(v: number | null, allowZero = false): AmountCheck {
	if (v === null || !Number.isFinite(v)) return { ok: false, reason: 'invalid' };
	if (v < 0) return { ok: false, reason: 'negative' };
	const amount = cents(v);
	if (amount === 0 && !allowZero) return { ok: false, reason: 'zero' };
	return amount > MAX_AMOUNT ? { ok: true, amount: MAX_AMOUNT, capped: true } : { ok: true, amount, capped: false };
}

/** Says why an amount was refused, e.g. "The smallest amount is €0.01." */
export function amountProblem(c: AmountCheck & { ok: false }, currency: Currency): string {
	if (c.reason === 'invalid') return 'Enter the amount as a number, for example 1500, 12,5 or 1.234,56.';
	if (c.reason === 'negative') return 'Amounts cannot be negative.';
	return `The smallest amount is ${currency === 'EUR' ? '€' : '$'}0.01.`;
}

/**
 * Adds a holding whose amount has passed checkAmount; a company already in the list gets the amount added to it,
 * up to MAX_AMOUNT (`capped` is then true). Other holdings stay separate.
 */
export function addHolding(list: Holding[], h: Holding): { list: Holding[]; capped: boolean } {
	if (!(h.amount > 0)) return { list, capped: false };
	const i = h.ticker === OTHER ? -1 : list.findIndex((x) => x.ticker === h.ticker);
	if (i < 0) return { list: [...list, h], capped: false };
	const sum = list[i].amount + h.amount;
	const capped = sum > MAX_AMOUNT;
	return { list: list.map((x, j) => (j === i ? { ...x, amount: capped ? MAX_AMOUNT : sum } : x)), capped };
}

/**
 * Adds imported holdings to a list, as addHolding would one by one. Holdings that would take the list past
 * MAX_HOLDINGS are left out and counted in `overLimit`; `capped` counts holdings that reached MAX_AMOUNT.
 */
export function mergeHoldings(list: Holding[], incoming: Holding[]): { list: Holding[]; capped: number; overLimit: number } {
	let out = list, capped = 0, overLimit = 0;
	for (const h of incoming) {
		const isNew = h.ticker === OTHER || !out.some((x) => x.ticker === h.ticker);
		if (isNew && out.length >= MAX_HOLDINGS) {
			overLimit++;
			continue;
		}
		const r = addHolding(out, h);
		out = r.list;
		if (r.capped) capped++;
	}
	return { list: out, capped, overLimit };
}

export function setAmount(list: Holding[], index: number, amount: number): Holding[] {
	return list.map((x, j) => (j === index ? { ...x, amount } : x));
}

export function removeHolding(list: Holding[], index: number): Holding[] {
	return list.filter((_, j) => j !== index);
}

/** Converts every amount to another currency with the ECB reference rates (units per euro), without rounding or capping. */
export function convertHoldings(list: Holding[], from: Currency, to: Currency, perEur: Record<string, number>): Holding[] {
	return list.map((h) => ({ ...h, amount: convert(h.amount, from, to, perEur) }));
}

/**
 * An amount as it shows in an input field: no grouping, and two decimals when it has cents ("2500,50" in the 'eu'
 * style the user typed, "2500.50" in 'us'), so it reads back as the same amount.
 */
export function amountText(v: number, style: DecimalStyle = 'us'): string {
	const c = cents(v);
	const s = Number.isInteger(c) ? String(c) : c.toFixed(2);
	return style === 'eu' ? s.replace('.', ',') : s;
}
