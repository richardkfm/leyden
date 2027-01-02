// Broker CSV import. Runs in the browser only: the file never leaves the user's device.
// Accepts a ticker or a name plus an amount, with ';', ',' or tab separators, an optional
// header row, quoted fields, European ("1.234,56") or US ("1,234.56") numbers and currency symbols.
import { count, day, nHoldings } from '../format.ts';
import { cents, MAX_AMOUNT, MAX_HOLDINGS, MAX_LABEL } from '../portfolio.ts';
import { parseCsv } from './csv.ts';
import { addHolding } from './holdings.ts';
import { isIsin } from './isin.ts';
import { convert, NOT_IN_LIST_NAME, NOT_IN_LIST_TEXT, OTHER, type Currency, type Holding } from './lookthrough.ts';
import { readTradeRepublic, tradeRepublicRows } from './traderepublic.ts';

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
	/** Set when the file lists transactions, from which the holdings were worked out. */
	transactions?: TransactionNotes;
}

export interface TransactionNotes {
	/** Rows that moved shares. */
	moves: number;
	/** Holdings valued at the market data provider's price, and the oldest day of those prices. */
	atMarket: number;
	marketFrom: string | null;
	/** Holdings valued at their latest price in the file, and the oldest day of those prices. */
	atFile: number;
	fileFrom: string | null;
	/** Names of holdings whose shares moved without a trade (a split, merger or transfer). */
	check: string[];
	/** Left out, by name: more shares sold at some point than bought, as the file starts too late. */
	incomplete: string[];
	/** Left out, by name: held without any price in the file. */
	noPrice: string[];
	/** Rows that look like share movements but could not be read. */
	unread: number;
}

/**
 * empty: no text. notCsv: binary (an Excel or PDF file named .csv). headerOnly: a header row and nothing under it.
 * noValueColumn: a header with share counts or prices but no value column. transactions: buys and sells, not positions.
 */
export type ImportProblem = 'empty' | 'notCsv' | 'headerOnly' | 'noValueColumn' | 'transactions';

const PROBLEM_TEXT: Record<ImportProblem, string> = {
	empty: 'The file is empty. Nothing was changed.',
	notCsv: 'This does not look like a CSV file. Export your positions from your broker as CSV, not as Excel or PDF. Nothing was changed.',
	headerOnly: 'The file has a header row but no holdings. Nothing was changed.',
	noValueColumn:
		'This file lists share counts or prices but no position values, so nothing was imported. Export your positions with their market value, or add a column named Value with the amount of each holding.',
	transactions:
		'This file lists transactions, not what you hold now, so nothing was imported. Leyden can work out holdings only from Trade Republic’s transaction export; from another broker, export your positions with their market value.'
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
	/** The latest market price of a listed company's share, if there is a real one. Values share counts in a transaction list. */
	price?: (ticker: string) => SharePrice | null;
}

export interface SharePrice {
	value: number;
	currency: string;
	asOf: string;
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
	isin?: string;
	/** A company's group; 'fund' for funds. */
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

/**
 * A fund's name without the words that do not tell funds apart. "Hedged", "ESG" and the like stay, as does "UCITS":
 * a US fund and its European namesake hold different things.
 */
const fundName = (name: string) =>
	name.replace(/\b(etf|usd|eur|gbp|shares|class)\b/g, ' ').replace(/\bacc\b/g, 'accumulating').replace(/\bdist?\b/g, 'distributing').replace(/\s+/g, ' ').trim();
/** A fund is matched by its whole name, with or without the share class, never by part of it. */
const namesFund = (cell: string, fund: string) => {
	const c = fundName(cell), f = fundName(fund);
	return c === f || c === f + ' accumulating' || c === f + ' distributing';
};

/** Finds the company a cell names: by ticker (optionally with an exchange suffix such as ".DE"), or by name, and how. */
export function matchWith<T extends Named>(cell: string, companies: T[]): { c: T; by: MatchKind } | null {
	const k = fold(cell).replace(/^the /, '');
	if (!k) return null;
	const base = /^([a-z0-9]+)\.[a-z]{1,4}$/.exec(k)?.[1];
	const list = companies.map((c) => ({ c, t: fold(c.ticker), n: fold(c.name) }));
	const notFunds = list.filter((x) => x.c.group !== 'fund');
	const byTicker = list.find((x) => x.t === k || x.t === base);
	if (byTicker) return { c: byTicker.c, by: 'ticker' };
	// The full name, the name followed only by NAME_TAIL words, or the first two or more words of exactly one name.
	const longer = notFunds.filter((x) => k.startsWith(x.n + ' ') && tailOk(k.slice(x.n.length + 1)));
	const shorter = k.includes(' ') ? notFunds.filter((x) => x.n.startsWith(k + ' ')) : [];
	const byName = list.find((x) => x.n === k || (x.c.group === 'fund' && namesFund(k, x.n))) ?? longer.sort((a, b) => b.n.length - a.n.length)[0] ?? (shorter.length === 1 ? shorter[0] : undefined);
	if (byName) return { c: byName.c, by: 'name' };
	const tickerAndMore = list.find((x) => k.startsWith(x.t + ' ') && (tailOk(k.slice(x.t.length + 1)) || TICKER_TAIL.test(k.slice(x.t.length + 1))));
	return tickerAndMore ? { c: tickerAndMore.c, by: 'ticker' } : null;
}

/** A cell that reads as a company name rather than a code: words with letters. */
const isNameCell = (cell: string) => /[a-z]/i.test(cell) && /\s/.test(cell.trim()) && !isIsin(cell);

/**
 * Finds the company a row's key cells (ticker, name, ISIN...) point to. Its ISIN settles it; then a name match wins,
 * except for a fund with another ISIN: funds of one name differ by country in what they hold. A ticker match counts only when no other cell names something else: "ENR, ENERGIZER HOLDINGS INC" is not Siemens Energy (ENR).
 */
function matchRow<T extends Named>(keys: string[], companies: T[]): T | null {
	const byIsin = companies.find((c) => c.isin && keys.includes(c.isin));
	if (byIsin) return byIsin;
	const hits = keys.filter((k) => !isIsin(k)).map((k) => ({ k, m: matchWith(k, companies) }));
	const other = keys.some(isIsin);
	const byName = hits.find((h) => h.m?.by === 'name');
	if (byName) return other && byName.m!.c.group === 'fund' && byName.m!.c.isin ? null : byName.m!.c;
	const byTicker = hits.find((h) => h.m?.by === 'ticker');
	if (!byTicker) return null;
	// A fund's name without its share class agrees with the ticker that settles the class.
	const fits = (k: string) => byTicker.m!.c.group === 'fund' && fundName(fold(byTicker.m!.c.name)).startsWith(fundName(fold(k)) + ' ');
	return hits.some((h) => h !== byTicker && isNameCell(h.k) && !fits(h.k)) ? null : byTicker.m!.c;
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

/** Booking types that only a list of transactions holds. */
const BOOKING =
	/^(((market|limit|stop|stop limit) )?(buy|sell)|bought|sold|you (bought|sold)\b.*|kauf|verkauf|sparplan|savings plan|dividende?s?( \(.*\)| received\b.*)?|deposit|einzahlung|achat|vente|compra|venta|acquisto|vendita|koop|verkoop)$/i;
const DATE_CELL = /^(\d{4}[-/]\d{2}[-/]\d{2}|(19|20)\d{2}[01]\d[0-3]\d$|\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|[a-z]{3,9}\.? \d{1,2},? \d{4}|\d{1,2}\.? [a-z]{3,9}\.? \d{4})/i;
/** Columns only orders have; DEGIRO's transactions name no booking type. */
const ORDER_HEADER = /^(order[ -]?id|transaction id|transa[ck]tionskosten.*|transactiekosten.*|transaction (and\/or|costs?).*)$/i;

/** True for a list of bookings. A column of market values makes it a list of positions, whatever else it says. */
function listsTransactions(rows: string[][]): boolean {
	if (rows[0].some((h) => amountHeaderRank(h) === 0)) return false;
	return rows[0].some((h) => ORDER_HEADER.test(h)) || rows.some((r) => r.some((c) => BOOKING.test(c)) && r.some((c) => DATE_CELL.test(c)));
}

/**
 * Adds one holding to the result, in the portfolio currency, or counts why it was left out. The amount of a
 * company already imported is added to its holding.
 */
function place(res: BrokerImport, company: Named | null, value: number, name: string): boolean {
	const amount = cents(value);
	if (!(amount > 0)) {
		res.notPositive++;
		return false;
	}
	if (amount > MAX_AMOUNT) {
		res.overCap++;
		return false;
	}
	const seen = company && res.holdings.find((h) => h.ticker === company.ticker);
	if (!seen && res.holdings.length >= MAX_HOLDINGS) {
		res.overLimit++;
		return false;
	}
	const label = name.replace(/\s+/g, ' ').slice(0, MAX_LABEL).trim();
	const added = addHolding(res.holdings, company ? { ticker: company.ticker, amount } : { ticker: OTHER, amount, label });
	res.holdings = added.list;
	if (seen) {
		res.merged++;
		if (added.capped && seen.amount < MAX_AMOUNT) res.capped++;
	} else if (company) res.recognised++;
	else res.notRecognised++;
	return true;
}

const older = (a: string | null, b: string) => (a === null || b < a ? b : a);

/** Values the shares held according to a Trade Republic export, at the market price if there is one, else the file's. */
function fromTransactions<T extends Named>(res: BrokerImport, rows: string[][], companies: T[], opts?: ImportOptions): BrokerImport {
	const { positions, moves, unread } = readTradeRepublic(rows);
	const t: TransactionNotes = { moves, atMarket: 0, marketFrom: null, atFile: 0, fileFrom: null, check: [], incomplete: [], noPrice: [], unread };
	res.transactions = t;
	for (const p of positions) {
		const name = p.name || p.symbol;
		if (p.incomplete) {
			t.incomplete.push(name);
			continue;
		}
		if (!(p.shares > 0)) continue;
		const exact = companies.find((c) => c.isin && c.isin === p.symbol) ?? null;
		// By name only for shares: a warrant or bond may carry the company's name too.
		const company = exact ?? (p.assetClass === 'STOCK' || !p.assetClass ? matchRow([p.symbol, p.name], companies) : null);
		// A company matched by name may be held through a receipt worth several shares, so only the file's price fits it.
		const quote = exact && opts?.price?.(exact.ticker);
		// A market price from before the last trade or split is the older of the two.
		const market = quote && quote.asOf >= (p.price?.date ?? '') && quote.asOf >= (p.moved ?? '') ? quote : null;
		const price = market ?? p.price;
		if (!price) {
			t.noPrice.push(name);
			continue;
		}
		let value = p.shares * price.value;
		if (opts && price.currency !== opts.currency) {
			try {
				value = convert(value, price.currency, opts.currency, opts.perEur);
			} catch {
				res.noRate[price.currency] = (res.noRate[price.currency] ?? 0) + 1;
				continue;
			}
			res.converted[price.currency] = (res.converted[price.currency] ?? 0) + 1;
		}
		if (!place(res, company, value, name)) continue;
		if (market) [t.atMarket, t.marketFrom] = [t.atMarket + 1, older(t.marketFrom, market.asOf)];
		else if (p.price) [t.atFile, t.fileFrom] = [t.atFile + 1, older(t.fileFrom, p.price.date)];
		if (p.moved) t.check.push(company?.name ?? name);
	}
	return res;
}

export function parseBrokerCsv<T extends Named>(text: string, companies: T[], opts?: ImportOptions): BrokerImport {
	const res: BrokerImport = {
		holdings: [], recognised: 0, notRecognised: 0, merged: 0, capped: 0, notPositive: 0, overCap: 0, overLimit: 0, totals: 0, skipped: 0, unseparated: 0,
		converted: {}, noRate: {}
	};
	if (binary(text)) return { ...res, problem: 'notCsv' };
	const booked = tradeRepublicRows(text);
	if (booked) return booked.length > 1 ? fromTransactions(res, booked, companies, opts) : { ...res, problem: 'headerOnly' };
	const sep = detectSeparator(text);
	const parsed = parseCsv(text, sep)
		.map((r) => r.map((c) => c.trim()))
		.filter((r) => r.some(Boolean));
	if (!parsed.length) return { ...res, problem: 'empty' };
	const ibkr = ibkrOpenPositions(parsed);
	if (!ibkr && listsTransactions(parsed)) return { ...res, problem: 'transactions' };
	const rows = ibkr ?? parsed;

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
		place(res, matchRow(keys, companies), amount, keys.find(isNameCell) ?? keys[0]);
	}
	return res;
}

/** At most three names: "A, B, C and 2 more". */
function names(list: string[]): string {
	const shown = list.slice(0, 3), more = list.length - shown.length;
	return more ? `${shown.join(', ')} and ${more} more` : shown.join(', ').replace(/, ([^,]*)$/, ' and $1');
}

/** How the holdings worked out from transactions were valued, and which ones to check. */
function valuation(t: TransactionNotes): string[] {
	const out: string[] = [], by: string[] = [];
	if (t.marketFrom) by.push(`${t.atMarket} at the market price of ${day(t.marketFrom)} or later`);
	if (t.fileFrom) by.push(`${t.atFile} at the last price in the file (oldest: ${day(t.fileFrom)})`);
	if (by.length) out.push(`Valued as shares × price: ${by.join(', ')}.${t.atFile ? ' Edit amounts that are out of date.' : ''}`);
	if (t.check.length) out.push(`Check ${names(t.check)}: shares moved through a split, merger or transfer.`);
	return out;
}

/** What an import did, in words that add up: holdings = recognised + not recognised, and every other row is accounted for. */
export function importSummary(r: BrokerImport, cap: string): string {
	if (r.problem) return PROBLEM_TEXT[r.problem];
	const out: string[] = [];
	const t = r.transactions;
	if (r.holdings.length) {
		const parts = [`${r.recognised} recognised`];
		if (r.notRecognised) parts.push(`${r.notRecognised} ${NOT_IN_LIST_TEXT} and counted as 0 W`);
		out.push(`Imported ${nHoldings(r.holdings.length)}${t ? `, worked out from ${count(t.moves, 'booking', 'bookings')}` : ''}: ${parts.join(', ')}.`);
	} else if (t) out.push('The file shows no holdings that could be imported. Nothing was changed.');
	else out.push('No rows with a name and an amount above zero were found. Nothing was changed.');
	const conv = Object.entries(r.converted);
	if (conv.length) out.push(`Converted at ECB reference rates: ${conv.map(([c, n]) => `${count(n, t ? 'price' : 'row', t ? 'prices' : 'rows')} from ${c}`).join(', ')}.`);
	if (r.merged) out.push(`${count(r.merged, t ? 'security was' : 'row was', t ? 'securities were' : 'rows were')} added to a holding of the same company listed earlier.`);
	if (r.capped) out.push(`${count(r.capped, 'holding was', 'holdings were')} capped at ${cap}.`);
	if (t) out.push(...valuation(t));
	const left: string[] = [];
	if (r.notPositive) left.push(`${count(r.notPositive, 'row', 'rows')} with an amount of zero or less`);
	if (r.overCap) left.push(`${count(r.overCap, 'row', 'rows')} over the limit of ${cap} per holding`);
	if (r.overLimit) left.push(`${count(r.overLimit, 'row', 'rows')} beyond the limit of ${MAX_HOLDINGS} holdings`);
	if (r.totals) left.push(count(r.totals, 'total line', 'total lines'));
	if (r.skipped) left.push(`${count(r.skipped, 'line', 'lines')} without a name and an amount`);
	if (r.unseparated) left.push(`${count(r.unseparated, 'line', 'lines')} without a column separator (put ; , or a tab between name and amount)`);
	if (t?.incomplete.length) left.push(`${names(t.incomplete)}, with more shares sold than bought in the file (export from the day you opened the account)`);
	if (t?.noPrice.length) left.push(`${names(t.noPrice)}, without a price in the file (add by hand)`);
	if (t?.unread) left.push(`${count(t.unread, 'booking', 'bookings')} Leyden could not read, so check your share counts`);
	for (const [ccy, n] of Object.entries(r.noRate)) left.push(`${count(n, 'row', 'rows')} in ${ccy}, which has no exchange rate here`);
	if (left.length) out.push(`Left out: ${left.join(', ')}.`);
	return out.join(' ');
}
