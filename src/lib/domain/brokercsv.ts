// Broker CSV import. Runs in the browser only: the file never leaves the user's device.
// Accepts a ticker or a name plus an amount, with ';', ',' or tab separators, an optional
// header row, quoted fields, European ("1.234,56") or US ("1,234.56") numbers and currency symbols.
import { MAX_AMOUNT, MAX_HOLDINGS } from '../portfolio.ts';
import { parseCsv } from './csv.ts';
import { OTHER, type Holding } from './lookthrough.ts';

export type DecimalStyle = 'eu' | 'us';

export interface BrokerImport {
	holdings: Holding[];
	/** Rows matched to a listed company or fund. */
	recognised: number;
	/** Rows with an amount but an unknown name; imported as holdings outside the transition. */
	notRecognised: number;
	/** Rows without a usable name and amount (header and blank lines not counted). */
	skipped: number;
}

export const NOT_RECOGNISED = ' (not recognised)';

const CURRENCY = /€|\$|£|¥|₹|\b(?:eur|usd|gbp|chf|dkk|sek|nok|jpy|cny|hkd|inr|krw)\b/gi;

/** Parses one amount cell, or returns null. `style` settles "1,234" and "1.234", which read differently in Europe and the US. */
export function parseAmount(raw: string, style: DecimalStyle): number | null {
	let s = raw.replace(CURRENCY, '').replace(/[\s\u00a0\u202f']/g, '');
	let neg = false;
	if (/^\(.*\)$/.test(s)) [neg, s] = [true, s.slice(1, -1)];
	if (s.startsWith('-')) [neg, s] = [true, s.slice(1)];
	else if (s.startsWith('+')) s = s.slice(1);
	if (!/^[\d.,]+$/.test(s) || !/^\d/.test(s)) return null;

	const dots = s.split('.').length - 1, commas = s.split(',').length - 1;
	let dec: '.' | ',' | null;
	if (dots && commas) dec = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ',';
	else if (!dots && !commas) dec = null;
	else {
		const ch = dots ? '.' : ',';
		// A leading 0 never starts a thousands group: "0,001" is a decimal.
		const grouped = new RegExp(`^[1-9]\\d{0,2}(\\${ch}\\d{3})+$`).test(s);
		if (dots + commas > 1) {
			if (!grouped) return null;
			dec = null;
		} else if (!grouped) dec = ch;
		else dec = (style === 'eu') === (ch === ',') ? ch : null;
	}
	let int = s, frac = '';
	if (dec) {
		const i = s.lastIndexOf(dec);
		[int, frac] = [s.slice(0, i), s.slice(i + 1)];
		if (!/^\d*$/.test(frac)) return null;
	}
	const thousands = dec === '.' ? ',' : dec === ',' ? '.' : s.includes('.') ? '.' : ',';
	if (int.includes(thousands) && !new RegExp(`^\\d{1,3}(\\${thousands}\\d{3})+$`).test(int)) return null;
	if (!/^[\d.,]*\d$/.test(int) && int !== '') return null;
	const n = Number(int.replaceAll(thousands, '') + (frac ? '.' + frac : ''));
	if (!Number.isFinite(n)) return null;
	return neg ? -n : n;
}

/**
 * Parses an amount typed into a form: "12,5", "12.5", "1.234,56" and "1,234.56" all work.
 * Money has no third decimal, so one separator followed by exactly three digits ("1,234", "1.234") groups thousands.
 * Returns null for text that is not a number.
 */
export function parseMoneyInput(raw: string): number | null {
	const s = raw.trim();
	if (!s) return null;
	return parseAmount(s, s.includes(',') ? 'us' : 'eu');
}

/** The decimal style an amount shows unambiguously, if any. */
function styleOf(raw: string): DecimalStyle | null {
	const s = raw.replace(CURRENCY, '').replace(/[\s\u00a0\u202f'()+-]/g, '');
	if (!/^\d[\d.,]*$/.test(s)) return null;
	const lastDot = s.lastIndexOf('.'), lastComma = s.lastIndexOf(',');
	if (lastDot >= 0 && lastComma >= 0) return lastDot > lastComma ? 'us' : 'eu';
	if (lastDot < 0 && lastComma < 0) return null;
	const ch = lastDot >= 0 ? '.' : ',';
	if (s.split(ch).length > 2) return ch === '.' ? 'eu' : 'us';
	if (/^\d{1,3}[.,]\d{3}$/.test(s)) return null;
	return ch === '.' ? 'us' : 'eu';
}

function countOutsideQuotes(line: string, ch: string): number {
	let n = 0, quoted = false;
	for (const c of line) {
		if (c === '"') quoted = !quoted;
		else if (c === ch && !quoted) n++;
	}
	return n;
}

export function detectSeparator(text: string): '\t' | ';' | ',' {
	const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 50);
	for (const sep of ['\t', ';'] as const) if (lines.some((l) => countOutsideQuotes(l, sep) > 0)) return sep;
	return ',';
}

const fold = (s: string) =>
	s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ø/gi, 'o').replace(/æ/gi, 'ae').toLowerCase().replace(/[^a-z0-9.]+/g, ' ').trim();

export interface Named {
	ticker: string;
	name: string;
}

/** Finds the company a cell names: by ticker (optionally with an exchange suffix such as ".DE"), full name, or a name inside a longer one. */
export function matchCompany<T extends Named>(cell: string, companies: T[]): T | null {
	const k = fold(cell);
	if (!k) return null;
	const base = /^([a-z0-9]+)\.[a-z]{1,4}$/.exec(k)?.[1];
	const list = companies.map((c) => ({ c, t: fold(c.ticker), n: fold(c.name) }));
	return (
		list.find((x) => x.t === k || x.t === base) ??
		list.find((x) => x.n === k) ??
		list.find((x) => (' ' + k + ' ').includes(' ' + x.n + ' ')) ??
		list.find((x) => k.length >= 4 && x.n.startsWith(k)) ??
		list.find((x) => k.startsWith(x.t + ' '))
	)?.c ?? null;
}

const KEY_HEADER = /^(ticker|symbol|name|instrument|security|product|description|holding|isin|wertpapier|bezeichnung|titel|produkt)/i;
const AMOUNT_HEADER = /(amount|value|total|betrag|wert|bedrag|valeur|importe)/i;
const TOTAL_ROW = /^(total|sum|summe|gesamt|totaal|totale)\b/i;
const NOT_AMOUNT_HEADER = /(date|datum|currency|ccy|price|kurs|quantity|qty|shares|units|anzahl|stuck|stück)/i;

export function parseBrokerCsv<T extends Named>(text: string, companies: T[]): BrokerImport {
	const sep = detectSeparator(text);
	const rows = parseCsv(text, sep)
		.map((r) => r.map((c) => c.trim()))
		.filter((r) => r.some(Boolean));

	const votes = { eu: 0, us: 0 };
	for (const r of rows) for (const c of r) {
		const st = styleOf(c);
		if (st) votes[st]++;
	}
	const style: DecimalStyle = votes.eu === votes.us ? (sep === ';' ? 'eu' : 'us') : votes.eu > votes.us ? 'eu' : 'us';
	const num = (c: string) => parseAmount(c, style);

	let keyCols: number[] | null = null, amountCol: number | null = null;
	if (rows.length && rows[0].every((c) => num(c) === null)) {
		const header = rows.shift()!;
		const keys = header.flatMap((h, i) => (KEY_HEADER.test(h) ? [i] : []));
		const amounts = header.flatMap((h, i) => (AMOUNT_HEADER.test(h) && !NOT_AMOUNT_HEADER.test(h) ? [i] : []));
		if (keys.length && amounts.length) [keyCols, amountCol] = [keys, amounts[amounts.length - 1]];
	}

	const res: BrokerImport = { holdings: [], recognised: 0, notRecognised: 0, skipped: 0 };
	const byTicker = new Map<string, Holding>();
	for (const r of rows) {
		let amount: number | null = null, keys: string[];
		if (keyCols && amountCol !== null) {
			amount = num(r[amountCol] ?? '');
			keys = keyCols.map((i) => r[i] ?? '').filter(Boolean);
		} else {
			let at = -1;
			for (let i = r.length - 1; i > 0 && at < 0; i--) if (num(r[i]) !== null) at = i;
			if (at > 0) amount = num(r[at]);
			keys = r.slice(0, Math.max(at, 0)).filter(Boolean);
		}
		if (amount === null || !(amount > 0) || amount > MAX_AMOUNT || !keys.length || TOTAL_ROW.test(keys[0])) {
			res.skipped++;
			continue;
		}
		amount = Math.round(amount * 100) / 100;
		let company: T | null = null;
		for (const k of keys) if ((company = matchCompany(k, companies))) break;
		if (company) {
			res.recognised++;
			const seen = byTicker.get(company.ticker);
			if (seen) {
				seen.amount = Math.min(MAX_AMOUNT, Math.round((seen.amount + amount) * 100) / 100);
				continue;
			}
		} else res.notRecognised++;
		if (res.holdings.length >= MAX_HOLDINGS) {
			res.skipped++;
			if (company) res.recognised--;
			else res.notRecognised--;
			continue;
		}
		const h: Holding = company
			? { ticker: company.ticker, amount }
			: { ticker: OTHER, amount, label: keys[0].replace(/\s+/g, ' ').slice(0, 40).trim() + NOT_RECOGNISED };
		if (company) byTicker.set(company.ticker, h);
		res.holdings.push(h);
	}
	return res;
}
