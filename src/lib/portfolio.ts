// The portfolio as the user owns it. Private: never part of any public response.
import { AREAS, type Area, type Currency, type Holding } from './domain/lookthrough.ts';

export interface Portfolio {
	currency: Currency;
	holdings: Holding[];
	/** Target mix by area, in whole percent; should add up to 100. */
	targets: Record<Area, number>;
}

export const DEFAULT_TARGETS: Record<Area, number> = { sol: 25, win: 20, sto: 20, grid: 15, own: 20 };
export const MAX_HOLDINGS = 200;
export const MAX_AMOUNT = 1e9;

export function emptyPortfolio(): Portfolio {
	return { currency: 'EUR', holdings: [], targets: { ...DEFAULT_TARGETS } };
}

/** Parses untrusted input (localStorage, a request body) into a valid Portfolio, or returns null. */
export function parsePortfolio(input: unknown): Portfolio | null {
	if (!input || typeof input !== 'object') return null;
	const o = input as Record<string, unknown>;
	const currency = o.currency === 'USD' ? 'USD' : o.currency === 'EUR' ? 'EUR' : null;
	if (!currency || !Array.isArray(o.holdings) || o.holdings.length > MAX_HOLDINGS) return null;
	const holdings: Holding[] = [];
	for (const h of o.holdings) {
		if (!h || typeof h !== 'object') return null;
		const { ticker, amount, label } = h as Record<string, unknown>;
		if (typeof ticker !== 'string' || !/^[A-Z0-9.]{1,12}$/.test(ticker)) return null;
		if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > MAX_AMOUNT) return null;
		if (label !== undefined && (typeof label !== 'string' || label.length > 60)) return null;
		holdings.push(label === undefined ? { ticker, amount } : { ticker, amount, label });
	}
	const t = (o.targets ?? {}) as Record<string, unknown>;
	const targets = { ...DEFAULT_TARGETS };
	for (const a of AREAS) {
		const v = t[a];
		if (v === undefined) continue;
		if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 100) return null;
		targets[a] = v;
	}
	return { currency, holdings, targets };
}

export const STORAGE_KEY = 'leyden-portfolio';
