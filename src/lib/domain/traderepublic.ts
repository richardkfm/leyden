// Reads Trade Republic's transaction export ("Transaktionsexport", in the app since April 2026) and works out the
// shares held today. Trade Republic does not document the format; the column names and booking types are those seen in
// real exports (Portfolio Performance forum, topic 39126). Columns are found by name: their number and order, the
// separator and the quoting differ between app versions.
//   category  type                          shares
//   TRADING   BUY, SELL (savings plans too) the sign differs between exports, so the type decides
//   TRADING   BUY_CANCELLED, SELL_CANCELLED takes the earlier booking back
//   CORPORATE_ACTION  SPLIT, MERGER, ...    signed change; a split books only the additional shares
//   DELIVERY  FREE_RECEIPT, MIGRATION, ...  signed change
//   CASH      DIVIDEND, CARD_..., ...       money only; a dividend names the shares it was paid on, which do not move

import { parseCsv } from './csv.ts';

export interface Position {
	/** ISIN, or a symbol for crypto. */
	symbol: string;
	name: string;
	/** STOCK, FUND, DERIVATIVE, BOND, CRYPTO or empty. */
	assetClass: string;
	shares: number;
	/** More shares were sold at some point than the file had bought: it starts too late, so the count is wrong. */
	incomplete: boolean;
	/** The latest price per share in the file, adjusted for splits after it; null when no row has one. */
	price: Price | null;
	/** The last day shares moved without a trade (a split, merger or transfer), so the count deserves a look. */
	moved: string | null;
}

interface Price {
	value: number;
	currency: string;
	date: string;
}

export interface TransactionList {
	/** Every security the file names, sold ones with 0 shares. */
	positions: Position[];
	/** Rows that moved shares. */
	moves: number;
	/** Rows that look like share movements but could not be read. */
	unread: number;
}

const COLUMNS = ['date', 'category', 'type', 'name', 'symbol', 'shares', 'price', 'amount', 'currency'] as const;
const TRADE_SIGN: Record<string, 1 | -1> = { BUY: 1, SELL: -1, BUY_CANCELLED: -1, SELL_CANCELLED: 1 };
/** Share counts are added up as decimals with up to ten places; less than this is rounding. */
const DUST = 1e-7;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const header = (row: string[]) => row.map((h) => h.trim().toLowerCase());

/**
 * The export's rows, the header first, or null for another file. The separator is read from the header alone: booking
 * texts further down may hold any character.
 */
export function tradeRepublicRows(text: string): string[][] | null {
	const first = text.trimStart().split(/\r?\n/, 1)[0];
	const sep = [',', ';', '\t'].find((s) => {
		const h = header(parseCsv(first, s)[0] ?? []);
		return COLUMNS.every((c) => h.includes(c));
	});
	return sep ? parseCsv(text.trimStart(), sep) : null;
}

/** The export never groups thousands, so a single separator is always the decimal one ("1.234" is not 1234). */
function decimal(raw: string): number | null {
	const s = raw.replace(',', '.');
	return /^[+-]?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

/** What is needed while reading: every trade price still standing, and the shares before the day's corporate actions. */
interface Running extends Omit<Position, 'price'> {
	trades: (Price & { type: string; shares: number })[];
	action: { date: string; before: number; factor: number } | null;
}

/** Keeps the value of the holding when a corporate action changes the number of shares, booked in one row or several. */
function rescale(p: Running, date: string, before: number, split: boolean) {
	if (p.action?.date !== date) p.action = { date, before, factor: 1 };
	const a = p.action;
	// Fewer shares after anything but a split means some left for cash, so the price stays.
	const factor = a.before > 0 && p.shares > 0 && (split || p.shares > a.before) ? a.before / p.shares : 1;
	for (const t of p.trades) t.value *= factor / a.factor;
	a.factor = factor;
}

/** `rows` as tradeRepublicRows gives them. */
export function readTradeRepublic(rows: string[][]): TransactionList {
	const h = header(rows[0]);
	const at = Object.fromEntries([...COLUMNS, 'datetime', 'asset_class'].map((c) => [c, h.indexOf(c)]));
	const cell = (r: string[], c: string) => (r[at[c]] ?? '').trim();
	// Oldest first. Rows of the same moment keep the file's order, so a file that runs newest first is turned round.
	const when = (r: string[]) => cell(r, 'datetime') || cell(r, 'date');
	const list = rows.slice(1);
	if (list.length && when(list[0]) > when(list[list.length - 1])) list.reverse();
	list.sort((a, b) => (when(a) < when(b) ? -1 : when(a) > when(b) ? 1 : 0));

	const held = new Map<string, Running>();
	let moves = 0, unread = 0;
	for (const r of list) {
		const category = cell(r, 'category').toUpperCase(), type = cell(r, 'type').toUpperCase(), date = cell(r, 'date');
		if (category === 'CASH') continue;
		const symbol = cell(r, 'symbol').toUpperCase(), key = symbol || cell(r, 'name');
		const raw = cell(r, 'shares');
		const shares = decimal(raw);
		const trade = category === 'TRADING';
		// Corporate actions without shares (a notice, a cash payment) change nothing.
		if (!trade && (raw === '' || shares === 0)) continue;
		const sign = trade ? TRADE_SIGN[type] : 1;
		if (!key || !shares || !sign || !DAY.test(date) || !(trade || category === 'CORPORATE_ACTION' || category === 'DELIVERY')) {
			unread++;
			continue;
		}
		const p = held.get(key) ?? { symbol, name: '', assetClass: '', shares: 0, incomplete: false, moved: null, trades: [], action: null };
		held.set(key, p);
		p.name = cell(r, 'name') || p.name;
		p.assetClass = cell(r, 'asset_class').toUpperCase() || p.assetClass;
		const before = p.shares;
		p.shares += trade ? sign * Math.abs(shares) : shares;
		if (Math.abs(p.shares) < DUST) p.shares = 0;
		if (p.shares < 0) p.incomplete = true;
		moves++;
		if (!trade && type !== 'MIGRATION') p.moved = date;
		if (category === 'CORPORATE_ACTION') {
			rescale(p, date, before, type === 'SPLIT');
			continue;
		}
		const n = Math.abs(shares);
		if (type.endsWith('_CANCELLED')) {
			const of = type.replace('_CANCELLED', '');
			const i = p.trades.findLastIndex((t) => t.type === of && Math.abs(t.shares - n) < DUST);
			if (i >= 0) p.trades.splice(i, 1);
			continue;
		}
		// A trade's amount gives the money per share also where the price is quoted otherwise (bonds in percent).
		const amount = trade ? decimal(cell(r, 'amount')) : null;
		const value = amount ? Math.abs(amount) / n : decimal(cell(r, 'price'));
		if (value && value > 0) p.trades.push({ value, currency: cell(r, 'currency').toUpperCase() || 'EUR', date, type, shares: n });
	}
	const positions = [...held.values()].map((p): Position => {
		const last = p.trades.at(-1);
		const price = last ? { value: last.value, currency: last.currency, date: last.date } : null;
		return { symbol: p.symbol, name: p.name, assetClass: p.assetClass, shares: p.shares, incomplete: p.incomplete, price, moved: p.moved };
	});
	return { positions, moves, unread };
}
