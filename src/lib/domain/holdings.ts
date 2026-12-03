// Edits to a list of holdings. Pure: each returns a new list.
import { MAX_AMOUNT } from '../portfolio.ts';
import { convert, OTHER, type Currency, type Holding } from './lookthrough.ts';

/** Rounds to cents and keeps amounts within 0..MAX_AMOUNT; anything that is not a number becomes 0. */
export function cleanAmount(v: number): number {
	if (!Number.isFinite(v) || v <= 0) return 0;
	return Math.min(MAX_AMOUNT, Math.round(v * 100) / 100);
}

/** Adds a holding; a company already in the list gets the amount added to it. Other holdings stay separate. */
export function addHolding(list: Holding[], h: Holding): Holding[] {
	const amount = cleanAmount(h.amount);
	if (!amount) return list;
	const i = h.ticker === OTHER ? -1 : list.findIndex((x) => x.ticker === h.ticker);
	if (i < 0) return [...list, { ...h, amount }];
	return list.map((x, j) => (j === i ? { ...x, amount: cleanAmount(x.amount + amount) } : x));
}

export function setAmount(list: Holding[], index: number, amount: number): Holding[] {
	return list.map((x, j) => (j === index ? { ...x, amount: cleanAmount(amount) } : x));
}

export function removeHolding(list: Holding[], index: number): Holding[] {
	return list.filter((_, j) => j !== index);
}

/** Converts every amount to another currency with the ECB reference rates (units per euro). */
export function convertHoldings(list: Holding[], from: Currency, to: Currency, perEur: Record<string, number>): Holding[] {
	return list.map((h) => ({ ...h, amount: cleanAmount(convert(h.amount, from, to, perEur)) }));
}
