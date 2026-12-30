// Reads an iShares holdings file (CSV), for the fund holdings script and the price files.
import { parseCsv, parseCsvObjects } from './csv.ts';

export interface IsharesFile {
	/** Day of the holdings and prices. */
	asOf: string;
	/** Rows with a ticker and a weight, by the file's own column names. */
	table: Record<string, string>[];
}

/** The iShares holdings file: a few lines of fund details, then the holdings table. Throws when it is something else. */
export function readIshares(text: string): IsharesFile {
	const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
	const asOfLine = parseCsv(lines.find((l) => l.startsWith('Fund Holdings as of')) ?? '')[0];
	const day = Date.parse((asOfLine?.[1] ?? '') + ' UTC');
	if (Number.isNaN(day)) throw new Error('no "Fund Holdings as of" line with a date');
	const header = lines.findIndex((l) => l.startsWith('Ticker,'));
	if (header < 0) throw new Error('no "Ticker," header line');
	const table = parseCsvObjects(lines.slice(header).join('\n')).filter((r) => r.Ticker && Number.isFinite(Number(r['Weight (%)'])));
	return { asOf: new Date(day).toISOString().slice(0, 10), table };
}

/** A company's row in the file. The same ticker can mean different companies on different exchanges, so the trading currency must match too. */
export function isharesRowOf<T extends { ticker: string; currency: string }>(row: Record<string, string>, companies: T[]): T | undefined {
	if (row['Asset Class'] !== 'Equity') return undefined;
	return companies.find((c) => c.ticker === row.Ticker && c.currency === row['Market Currency']);
}
