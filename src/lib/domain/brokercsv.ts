// Broker CSV import. Runs in the browser only: the file never leaves the user's device.
// Accepts a ticker or a name plus an amount, with ';', ',' or tab separators, an optional
// header row, quoted fields, European ("1.234,56") or US ("1,234.56") numbers and currency symbols.
import { count, nHoldings } from '../format.ts';
import { cents, MAX_AMOUNT, MAX_HOLDINGS, MAX_LABEL } from '../portfolio.ts';
import { parseCsv } from './csv.ts';
import { addHolding } from './holdings.ts';
import { isinOf } from './isin.ts';
import { convert, NOT_IN_LIST_NAME, NOT_IN_LIST_TEXT, OTHER, type Currency, type Holding } from './lookthrough.ts';

export type DecimalStyle = 'eu' | 'us';

export interface BrokerImport {
	holdings: Holding[];
	/** Holdings matched to a listed company or fund. */
	recognised: number;
	/** Holdings with an unknown name, imported as holdings outside the transition. */
	notRecognised: number;
	/** Rows for a company already imported; their amounts were added to it. */
	merged: number;
	/** Holdings whose added-up amount reached MAX_AMOUNT and was capped. */
	capped: number;
	/** Rows with an amount of zero or less, left out. */
	notPositive: number;
	/** Rows with an amount above MAX_AMOUNT, left out. */
	overCap: number;
	/** Rows beyond MAX_HOLDINGS, left out. */
	overLimit: number;
	/** Total lines, left out. */
	totals: number;
	/** Rows without a usable name and amount (header and blank lines not counted). */
	skipped: number;
	/** Lines such as "VWS 1500" with no column separator. Spaces also group thousands ("1 500"), so they are not read. */
	unseparated: number;
	/** Why nothing could be read at all, when the file says so on its face; nothing is imported then. */
	problem?: ImportProblem;
	/** Currencies converted into the portfolio currency, with the number of rows each. */
	converted: Record<string, number>;
	/** Rows in a currency there is no exchange rate for, left out. */
	noRate: Record<string, number>;
}

/**
 * empty: no text. notCsv: binary (an Excel or PDF file named .csv). headerOnly: a header row and nothing under it.
 * noValueColumn: a header with share counts or prices but no value column.
 */
export type ImportProblem = 'empty' | 'notCsv' | 'headerOnly' | 'noValueColumn';

const PROBLEM_TEXT: Record<ImportProblem, string> = {
	empty: 'The file is empty. Nothing was changed.',
	notCsv: 'This does not look like a CSV file. Export your positions from your broker as CSV, not as Excel or PDF. Nothing was changed.',
	headerOnly: 'The file has a header row but no holdings. Nothing was changed.',
	noValueColumn:
		'This file lists share counts or prices but no position values, so nothing was imported. Export your positions with their market value, or add a column named Value with the amount of each holding.'
};

/** Control characters a text file may hold: tab, line ends, vertical tab, form feed and the old end-of-file mark. */
const TEXT_CONTROLS = new Set([9, 10, 11, 12, 13, 26]);
/** True for text with control characters no text file holds, such as an Excel or PDF file named .csv. */
function binary(text: string): boolean {
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i);
		if (c < 32 && !TEXT_CONTROLS.has(c)) return true;
	}
	return false;
}

export interface ImportOptions {
	/** The portfolio currency; amounts in another currency are converted into it. */
	currency: Currency;
	/** ECB reference rates, units per euro. */
	perEur: Record<string, number>;
}

/** Earlier imports appended this to unknown names. Saved portfolios may still carry it; it is not shown. */
const LEGACY_NOT_RECOGNISED = ' (not recognised)';

/** The name shown for a holding outside Leyden's list. */
export function otherLabel(label: string | undefined): string {
	const l = label?.endsWith(LEGACY_NOT_RECOGNISED) ? label.slice(0, -LEGACY_NOT_RECOGNISED.length) : label;
	return l?.trim() || 'Other holding';
}

/** The badge of a holding outside Leyden's list, long and short. */
export const NOT_IN_LIST = [`${NOT_IN_LIST_NAME}: counted as 0 W`, 'Not in list: 0 W'] as const;

const CURRENCY_NAMES = String.raw`€|\$|£|₹|₩|\b(?:eur|usd|gbp|chf|dkk|sek|nok|jpy|cny|hkd|inr|krw)\b`;
/** Currency marks stripped from an amount, ¥ included. */
const CURRENCY = new RegExp(CURRENCY_NAMES + '|¥', 'gi');
const CELL_CURRENCY = new RegExp(CURRENCY_NAMES, 'i');
const SYMBOLS: Record<string, string> = { '€': 'EUR', $: 'USD', '£': 'GBP', '₹': 'INR', '₩': 'KRW' };

/** The currency an amount cell names, if it names one ("$1,800.00", "1.500 DKK"). ¥ is left out: yen or yuan. */
export function cellCurrency(raw: string): string | null {
	const m = raw.match(CELL_CURRENCY);
	return m ? (SYMBOLS[m[0]] ?? m[0].toUpperCase()) : null;
}

/** Parses one amount cell, or returns null. `style` settles "1,234" and "1.234", which read differently in Europe and the US. */
export function parseAmount(raw: string, style: DecimalStyle): number | null {
	let s = raw.replace(CURRENCY, '').replace(/[\s\u00a0\u202f']/g, '');
	let neg = false;
	if (/^\(.*\)$/.test(s)) [neg, s] = [true, s.slice(1, -1)];
	if (s.startsWith('-')) [neg, s] = [true, s.slice(1)];
	else if (s.startsWith('+')) s = s.slice(1);
	if (!/^[\d.,]+$/.test(s) || !/\d/.test(s) || /^,/.test(s)) return null;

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

/** The decimal style an amount shows unambiguously, if any: "2.500,50" and "0,49" are 'eu', "1,234.5" is 'us', "1.234" neither. */
export function decimalStyleOf(raw: string): DecimalStyle | null {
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
	/** Further names a broker may use, such as the legal name. */
	aliases?: string[];
	isins?: string[];
	/** "fund" for a fund. */
	group?: string;
}

type MatchKind = 'ticker' | 'name';

/**
 * Words that may follow a company's name in a broker's description without naming another business: legal forms,
 * share classes and listing words, plus the words of the listed companies' full names ("Vestas Wind Systems A/S",
 * "Sungrow Power Supply Co Ltd"). A country or any other word means a different company: "Enel Chile", "Siemens
 * Energy India", "BYD Electronic", "Canadian Solar Infrastructure Fund", an "iShares ... UCITS ETF".
 */
const NAME_TAIL = new Set(
	('ag se sa nv spa plc inc corp corporation co company ltd limited llc lp a s as asa ab oyj holding holdings group ' +
		'class cl b c h com common ord ordinary shares shs reg registered na inh on adr ads gdr sponsored spon etf ' +
		'energy power supply solar wind systems science technology technologies').split(' ')
);
/** Exchange codes after a ticker, as in "VWS DC" or "ENEL IM Equity". */
const TICKER_TAIL = /^([a-z]{2}|[a-z]\d)( equity)?$/;

const tailOk = (rest: string) => rest.split(' ').every((w) => NAME_TAIL.has(w.replaceAll('.', '')));

/** Finds the company a cell names: by ticker (optionally with an exchange suffix such as ".DE"), or by name, and how. */
export function matchWith<T extends Named>(cell: string, companies: T[]): { c: T; by: MatchKind } | null {
	const k = fold(cell).replace(/^the /, '');
	if (!k) return null;
	const base = /^([a-z0-9]+)\.[a-z]{1,4}$/.exec(k)?.[1];
	const list = companies.map((c) => ({ c, t: fold(c.ticker) }));
	const names = companies.flatMap((c) => [c.name, ...(c.aliases ?? [])].map((n) => ({ c, n: fold(n) })));
	const byTicker = list.find((x) => x.t === k || x.t === base);
	if (byTicker) return { c: byTicker.c, by: 'ticker' };
	// The full name, the name followed only by NAME_TAIL words, or the first two or more words of exactly one name.
	const longer = names.filter((x) => k.startsWith(x.n + ' ') && tailOk(k.slice(x.n.length + 1)));
	const shorter = [...new Set(k.includes(' ') ? names.filter((x) => x.n.startsWith(k + ' ')).map((x) => x.c) : [])];
	const byName = (names.find((x) => x.n === k) ?? longer.sort((a, b) => b.n.length - a.n.length)[0])?.c ?? (shorter.length === 1 ? shorter[0] : undefined);
	if (byName) return { c: byName, by: 'name' };
	const tickerAndMore = list.find((x) => k.startsWith(x.t + ' ') && (tailOk(k.slice(x.t.length + 1)) || TICKER_TAIL.test(k.slice(x.t.length + 1))));
	return tickerAndMore ? { c: tickerAndMore.c, by: 'ticker' } : null;
}

/** A cell that reads as a company name rather than a code: words with letters. */
const isNameCell = (cell: string) => /[a-z]/i.test(cell) && /\s/.test(cell.trim()) && !isinOf(cell);

/**
 * Finds the company a row's key cells (ticker, name, ISIN...) point to. An ISIN settles it; then a name match wins (another
 * ISIN beside it may be a depositary receipt). A ticker match counts only when no other cell names something else, by
 * name or by ISIN: "ENR, ENERGIZER HOLDINGS INC" is not Siemens Energy (ENR).
 */
function matchRow<T extends Named>(keys: string[], companies: T[]): T | null {
	const isins = keys.flatMap((k) => isinOf(k) ?? []);
	const byIsin = companies.find((c) => c.isins?.some((i) => isins.includes(i)));
	if (byIsin) return byIsin;
	const hits = keys.filter((k) => !isinOf(k)).map((k) => ({ k, m: matchWith(k, companies) }));
	const otherIsin = (c: T) => isins.length > 0 && !!c.isins?.length;
	const byName = hits.find((h) => h.m?.by === 'name');
	// Funds have no depositary receipts: another ISIN is another fund, however alike the names are.
	if (byName && byName.m!.c.group === 'fund' && otherIsin(byName.m!.c)) return null;
	if (byName) return byName.m!.c;
	const byTicker = hits.find((h) => h.m?.by === 'ticker');
	if (!byTicker) return null;
	// "RWE" is both the ticker and the name, so like any name it may stand beside a depositary receipt's ISIN.
	const alsoName = byTicker.m!.c.group !== 'fund' && fold(byTicker.k) === fold(byTicker.m!.c.name);
	if (otherIsin(byTicker.m!.c) && !alsoName) return null;
	return hits.some((h) => h !== byTicker && isNameCell(h.k)) ? null : byTicker.m!.c;
}

const CURRENCY_HEADER = /^(currency|currencyprimary|ccy|w(ä|ae)hrung|devise|valuta|moneda)$/i;
const KEY_HEADER = /^(ticker|symbol|name|instrument|security|product|description|holding|isin|wertpapier|bezeichnung|titel|produkt)/i;
const TOTAL_ROW = /^(total|sum|summe|gesamt|totaal|totale)\b/i;
const NOT_AMOUNT_HEADER = /(date|datum|currency|ccy|price|kurs|quantity|qty|shares|units|anzahl|stuck|stück)/i;
/** Columns of share counts or prices: without a value column beside them, the file holds no amounts. */
const QUANTITY_HEADER = /(price|kurs|quantity|qty|shares|units|anzahl|menge|stuck|stück|stueck)/i;
/** Columns that hold money but not the position's value. */
const NOT_VALUE_HEADER = /(cost|basis|gain|loss|p\s*[/&]\s*l|%|percent|einstand|gewinn|verlust|kosten)/i;
const AMOUNT_HEADERS: RegExp[] = [
	/(market|current)\s*value|marktwert|kurswert|valeur\s*(de\s*)?march|valor\s*(de\s*)?mercado|marktwaarde|valore\s*di\s*mercato/i,
	/(value|wert|valeur|waarde|valor)\s*(in|en)\s*[a-z]{3}\b/i,
	/(amount|value|total|betrag|wert|bedrag|valeur|importe)/i
];

/** How well a header names the position's value: 0 is best, null if it does not. */
export function amountHeaderRank(header: string): number | null {
	if (NOT_VALUE_HEADER.test(header)) return null;
	const i = AMOUNT_HEADERS.findIndex((re) => re.test(header));
	// "Kurswert" (market value) contains "Kurs" (price), so the best match is checked before the price words.
	if (i < 0 || (i > 0 && NOT_AMOUNT_HEADER.test(header))) return null;
	return i;
}

/** Text of a broker file: UTF-16 with a byte order mark, else UTF-8, else Windows-1252 (older Excel exports). */
export function decodeFile(bytes: Uint8Array): string {
	if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
	if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		return new TextDecoder('windows-1252').decode(bytes);
	}
}

/**
 * Interactive Brokers activity statements hold many sections, each row starting with the section name and
 * "Header", "Data", "SubTotal" or "Total". Only the open positions are holdings.
 */
function ibkrOpenPositions(rows: string[][]): string[][] | null {
	if (!rows.some((r) => r[1] === 'Header' && r[0] === 'Statement')) return null;
	const header = rows.find((r) => r[0] === 'Open Positions' && r[1] === 'Header');
	if (!header) return [];
	const cols = header.slice(2);
	// With lot detail on, each position has a Summary row plus Lot rows for the same shares: keep the summary.
	const kind = cols.indexOf('DataDiscriminator'), category = cols.indexOf('Asset Category');
	const data = rows
		.filter((r) => r[0] === 'Open Positions' && r[1] === 'Data')
		.map((r) => r.slice(2))
		.filter((r) => (kind < 0 || r[kind] === 'Summary') && (category < 0 || r[category] !== 'Forex'));
	return [cols, ...data];
}

/** A line such as "VWS 1500": one cell, with a number after a space. */
const unseparated = (r: string[]) => r.length === 1 && /\s\S*\d/.test(r[0]);

export function parseBrokerCsv<T extends Named>(text: string, companies: T[], opts?: ImportOptions): BrokerImport {
	const res: BrokerImport = {
		holdings: [], recognised: 0, notRecognised: 0, merged: 0, capped: 0, notPositive: 0, overCap: 0, overLimit: 0, totals: 0, skipped: 0, unseparated: 0,
		converted: {}, noRate: {}
	};
	if (binary(text)) return { ...res, problem: 'notCsv' };
	const sep = detectSeparator(text);
	const parsed = parseCsv(text, sep)
		.map((r) => r.map((c) => c.trim()))
		.filter((r) => r.some(Boolean));
	if (!parsed.length) return { ...res, problem: 'empty' };
	const rows = ibkrOpenPositions(parsed) ?? parsed;

	const votes = { eu: 0, us: 0 };
	for (const r of rows) for (const c of r) {
		const st = decimalStyleOf(c);
		if (st) votes[st]++;
	}
	const style: DecimalStyle = votes.eu === votes.us ? (sep === ';' ? 'eu' : 'us') : votes.eu > votes.us ? 'eu' : 'us';
	const num = (c: string) => parseAmount(c, style);

	let keyCols: number[] | null = null, amountCol: number | null = null, currencyCol = -1;
	let headerCurrency: string | null = null;
	if (rows.length && rows[0].every((c) => num(c) === null) && !unseparated(rows[0])) {
		const header = rows.shift()!;
		currencyCol = header.findIndex((h) => CURRENCY_HEADER.test(h));
		const keys = header.flatMap((h, i) => (KEY_HEADER.test(h) ? [i] : []));
		let best = -1, bestRank = Infinity;
		header.forEach((h, i) => {
			const rank = amountHeaderRank(h);
			// Among equally good headers the last wins, as brokers tend to put the total value last.
			if (rank !== null && rank <= bestRank) [best, bestRank] = [i, rank];
		});
		if (keys.length && best >= 0) {
			[keyCols, amountCol] = [keys, best];
			// "Market Value (EUR)", "Wert in EUR": the header settles the currency, whatever a currency column says.
			headerCurrency = cellCurrency(header[best].replace(/^[^(]*?\b(value|wert|valeur|waarde|valor)\b/i, ''));
		}
		// "Ticker,Shares": the last number on a line would be a share count or a price, not an amount.
		if (best < 0 && header.some((h) => QUANTITY_HEADER.test(h))) return { ...res, problem: 'noValueColumn' };
		if (!rows.length) return { ...res, problem: 'headerOnly' };
	}

	for (const r of rows) {
		let amount: number | null = null, keys: string[], amountCell = '';
		if (keyCols && amountCol !== null) {
			amountCell = r[amountCol] ?? '';
			amount = num(amountCell);
			keys = keyCols.map((i) => r[i] ?? '').filter(Boolean);
		} else {
			let at = -1;
			for (let i = r.length - 1; i > 0 && at < 0; i--) if (num(r[i]) !== null) at = i;
			if (at > 0) [amountCell, amount] = [r[at], num(r[at])];
			// Without a header only text can name a holding; numbers before the amount are quantities or prices.
			keys = r.slice(0, Math.max(at, 0)).filter((c) => c && num(c) === null);
		}
		if (keys.length && TOTAL_ROW.test(keys[0])) {
			res.totals++;
			continue;
		}
		if (amount === null || !keys.length) {
			if (unseparated(r)) res.unseparated++;
			else res.skipped++;
			continue;
		}
		// A currency named in its own column or in the amount cell: convert it, or leave the row out without a rate.
		const ccy = headerCurrency ?? (currencyCol >= 0 && /^[a-z]{3}$/i.test(r[currencyCol] ?? '') ? r[currencyCol].toUpperCase() : null) ?? cellCurrency(amountCell);
		if (opts && ccy && ccy !== opts.currency) {
			try {
				amount = convert(amount, ccy, opts.currency, opts.perEur);
			} catch {
				res.noRate[ccy] = (res.noRate[ccy] ?? 0) + 1;
				continue;
			}
			res.converted[ccy] = (res.converted[ccy] ?? 0) + 1;
		}
		amount = cents(amount);
		if (!(amount > 0)) {
			res.notPositive++;
			continue;
		}
		if (amount > MAX_AMOUNT) {
			res.overCap++;
			continue;
		}
		const company = matchRow(keys, companies);
		const seen = company && res.holdings.find((h) => h.ticker === company.ticker);
		if (!seen && res.holdings.length >= MAX_HOLDINGS) {
			res.overLimit++;
			continue;
		}
		const label = (keys.find(isNameCell) ?? keys[0]).replace(/\s+/g, ' ').slice(0, MAX_LABEL).trim();
		const added = addHolding(res.holdings, company ? { ticker: company.ticker, amount } : { ticker: OTHER, amount, label });
		res.holdings = added.list;
		if (seen) {
			res.merged++;
			if (added.capped && seen.amount < MAX_AMOUNT) res.capped++;
		} else if (company) res.recognised++;
		else res.notRecognised++;
	}
	return res;
}

/** What an import did, in words that add up: holdings = recognised + not recognised, and every other row is accounted for. */
export function importSummary(r: BrokerImport, cap: string): string {
	if (r.problem) return PROBLEM_TEXT[r.problem];
	const out: string[] = [];
	if (r.holdings.length) {
		const parts = [`${r.recognised} recognised`];
		if (r.notRecognised) parts.push(`${r.notRecognised} ${NOT_IN_LIST_TEXT} and counted as 0 W`);
		out.push(`Imported ${nHoldings(r.holdings.length)}: ${parts.join(', ')}.`);
	} else out.push('No rows with a name and an amount above zero were found. Nothing was changed.');
	const conv = Object.entries(r.converted);
	if (conv.length) out.push(`Converted at ECB reference rates: ${conv.map(([c, n]) => `${count(n, 'row', 'rows')} from ${c}`).join(', ')}.`);
	if (r.merged) out.push(`${count(r.merged, 'row was', 'rows were')} added to a holding of the same company listed earlier.`);
	if (r.capped) out.push(`${count(r.capped, 'holding was', 'holdings were')} capped at ${cap}.`);
	const left: string[] = [];
	if (r.notPositive) left.push(`${count(r.notPositive, 'row', 'rows')} with an amount of zero or less`);
	if (r.overCap) left.push(`${count(r.overCap, 'row', 'rows')} over the limit of ${cap} per holding`);
	if (r.overLimit) left.push(`${count(r.overLimit, 'row', 'rows')} beyond the limit of ${MAX_HOLDINGS} holdings`);
	if (r.totals) left.push(count(r.totals, 'total line', 'total lines'));
	if (r.skipped) left.push(`${count(r.skipped, 'line', 'lines')} without a name and an amount`);
	if (r.unseparated) left.push(`${count(r.unseparated, 'line', 'lines')} without a column separator (put ; , or a tab between name and amount)`);
	for (const [ccy, n] of Object.entries(r.noRate)) left.push(`${count(n, 'row', 'rows')} in ${ccy}, which has no exchange rate here`);
	if (left.length) out.push(`Left out: ${left.join(', ')}.`);
	return out.join(' ');
}
