// The portfolio as the user owns it. Private: never part of any public response.
import { AREAS, type Area } from './domain/areas.ts';
import { OTHER, type Currency, type Holding } from './domain/lookthrough.ts';
import { STARTING_TARGETS } from './domain/targetmix.ts';

export interface Portfolio {
	/** Format version; copies without one come from earlier versions (see OLD_DEFAULT_TARGETS). */
	v?: typeof VERSION;
	currency: Currency;
	holdings: Holding[];
	/**
	 * The user's own target mix by area, in whole percent; should add up to 100. Null until the user sets one: the
	 * page then shows neutral starting values (STARTING_TARGETS) and no gap to them.
	 */
	targets: Record<Area, number> | null;
}

/**
 * Earlier versions stored these targets in every portfolio, whether or not the user chose them, so a copy from one
 * of them (no `v`) with exactly these reads as "not set". Copies with `v` keep them: a user may choose them.
 */
const OLD_DEFAULT_TARGETS: Record<Area, number> = { sol: 25, win: 20, sto: 20, grid: 15, own: 20 };
const VERSION = 2;
export const MAX_HOLDINGS = 200;
/** Largest amount a user can enter for one holding. */
export const MAX_AMOUNT = 1e9;
/** Longest label of a holding outside Leyden's list. */
export const MAX_LABEL = 60;
export const cents = (x: number) => Math.round(x * 100) / 100;
/**
 * Largest amount a stored holding may have. Above MAX_AMOUNT because converting a capped amount to another
 * currency is never capped again (that would lose money); twice the cap covers any EUR/USD rate.
 */
const MAX_STORED_AMOUNT = 2 * MAX_AMOUNT;

export function emptyPortfolio(): Portfolio {
	return { v: VERSION, currency: 'EUR', holdings: [], targets: null };
}

function parseHolding(h: unknown): Holding | null {
	if (!h || typeof h !== 'object') return null;
	const { ticker, amount, label } = h as Record<string, unknown>;
	if (typeof ticker !== 'string' || !/^[A-Z0-9.]{1,12}$/.test(ticker)) return null;
	if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > MAX_STORED_AMOUNT) return null;
	if (label !== undefined && (typeof label !== 'string' || label.length > MAX_LABEL)) return null;
	return label === undefined ? { ticker, amount } : { ticker, amount, label };
}

/**
 * Adds up holdings of the same company, so each ticker appears once (the page keys its rows by ticker). The sum is
 * capped at MAX_AMOUNT, or at the larger part when a converted amount is already above it. Holdings outside the list
 * (OTHER) stay apart.
 */
function mergeRepeated(list: Holding[]): Holding[] {
	const out: Holding[] = [];
	const at = new Map<string, number>();
	for (const h of list) {
		const i = h.ticker === OTHER ? undefined : at.get(h.ticker);
		if (i === undefined) {
			at.set(h.ticker, out.length);
			out.push(h);
			continue;
		}
		const prev = out[i].amount;
		out[i] = { ...out[i], amount: Math.min(prev + h.amount, Math.max(MAX_AMOUNT, prev, h.amount)) };
	}
	return out;
}

const isTarget = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100;
/**
 * Reads stored targets: null when none were set. `strict` rejects the whole input (undefined) on a bad value;
 * otherwise bad values are skipped. Areas left out take the starting value. `legacy`: from an earlier version.
 */
function parseTargets(v: unknown, strict: boolean, legacy: boolean): Record<Area, number> | null | undefined {
	if (v === undefined || v === null) return null;
	if (typeof v !== 'object' || Array.isArray(v)) return strict ? undefined : null;
	const t = v as Record<string, unknown>;
	const targets = { ...STARTING_TARGETS };
	let given = false;
	for (const a of AREAS) {
		if (t[a] === undefined) continue;
		if (!isTarget(t[a])) {
			if (strict) return undefined;
			continue;
		}
		targets[a] = t[a];
		given = true;
	}
	if (!given || (legacy && AREAS.every((a) => targets[a] === OLD_DEFAULT_TARGETS[a]))) return null;
	return targets;
}

const parseCurrency = (v: unknown): Currency | null => (v === 'USD' ? 'USD' : v === 'EUR' ? 'EUR' : null);

/** Parses untrusted input (localStorage, a request body) into a valid Portfolio, or returns null. */
export function parsePortfolio(input: unknown): Portfolio | null {
	if (!input || typeof input !== 'object') return null;
	const o = input as Record<string, unknown>;
	const currency = parseCurrency(o.currency);
	if (!currency || !Array.isArray(o.holdings) || o.holdings.length > MAX_HOLDINGS) return null;
	if (o.v !== undefined && o.v !== VERSION) return null;
	const holdings: Holding[] = [];
	for (const h of o.holdings) {
		const ok = parseHolding(h);
		if (!ok) return null;
		holdings.push(ok);
	}
	const targets = parseTargets(o.targets, true, o.v === undefined);
	if (targets === undefined) return null;
	return { v: VERSION, currency, holdings: mergeRepeated(holdings), targets };
}

export interface Salvaged {
	portfolio: Portfolio;
	/** Holdings that could not be read and were left out. */
	dropped: number;
}

/**
 * Lenient reading of a portfolio this browser stored earlier: keeps every valid holding and drops only the bad ones,
 * so one damaged field does not cost the whole portfolio. Returns null when nothing can be read.
 * Server input goes through the strict parsePortfolio instead.
 */
export function salvagePortfolio(input: unknown): Salvaged | null {
	if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
	const o = input as Record<string, unknown>;
	const currency = parseCurrency(o.currency);
	const list = Array.isArray(o.holdings) ? o.holdings : [];
	// Without a known currency the amounts cannot be trusted, so they count as unreadable.
	if (!currency) return list.length ? { portfolio: emptyPortfolio(), dropped: list.length } : null;
	const read = list.flatMap((h) => parseHolding(h) ?? []);
	const merged = mergeRepeated(read);
	const holdings = merged.slice(0, MAX_HOLDINGS);
	const targets = parseTargets(o.targets, false, o.v === undefined) ?? null;
	return { portfolio: { v: VERSION, currency, holdings, targets }, dropped: list.length - read.length + merged.length - holdings.length };
}

export const STORAGE_KEY = 'leyden-portfolio';
/** Where unreadable stored data is kept before it is overwritten. */
export const BACKUP_KEY = 'leyden-portfolio-backup';
