// Refreshes data/fund-holdings.csv and data/fund-countries.csv from the issuers' own holdings files.
// Run: npm run fetch-funds (also part of npm run fetch-data). Review the diff, and the matched names it prints.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { parseCsv, parseCsvObjects, toCsv } from '../src/lib/domain/csv.ts';
import { atLeast, getJson, getText, writeAll } from './http.ts';

const require = createRequire(import.meta.url);
const countries = require('i18n-iso-countries');

const ICLN_CSV = 'https://www.ishares.com/us/products/239738/ishares-global-clean-energy-etf/latest-holdings.csv';
// TAN's product page loads these from Invesco's data host; 46138G706 is TAN's CUSIP.
const TAN_API = 'https://dng-api.invesco.com/cache/v1/accounts/en_US/shareclasses/46138G706';

/** Location names the country list does not know; anything else unknown counts as "other". */
const NAMES: Record<string, string> = { 'Korea (South)': 'KR' };

function isoNum(name: string): string {
	const a2 = NAMES[name] ?? countries.getAlpha2Code(name, 'en');
	return a2 ? countries.alpha2ToNumeric(a2) : 'other';
}

const round = (v: number) => Math.round(v * 1e4) / 1e4;
const usDate = (s: string) => new Date(s + ' UTC').toISOString().slice(0, 10);

/** The iShares holdings file: a few lines of fund details, then the holdings table. */
export function readIshares(text: string): { asOf: string; table: Record<string, string>[] } {
	const lines = text.split(/\r?\n/);
	const asOfLine = parseCsv(lines.find((l) => l.startsWith('Fund Holdings as of')) ?? '')[0];
	if (!asOfLine?.[1]) throw new Error('ICLN: no "Fund Holdings as of" line');
	const header = lines.findIndex((l) => l.startsWith('Ticker,'));
	if (header < 0) throw new Error('ICLN: no "Ticker," header line');
	const table = parseCsvObjects(lines.slice(header).join('\n')).filter((r) => r.Ticker && Number.isFinite(Number(r['Weight (%)'])));
	// ICLN tracks an index of about 100 companies; far fewer rows means the file changed.
	return { asOf: usDate(asOfLine[1]), table: atLeast('ICLN holdings', table, 30) };
}

type Holding = [fund: string, ticker: string, pct: number, asOf: string, source: string];
type Country = [fund: string, iso: string, pct: number, asOf: string, source: string];

/** The fund holdings and country files, by path; nothing is written here. */
export async function fetchFunds(): Promise<Record<string, string>> {
	const listed = parseCsvObjects(readFileSync('data/companies.csv', 'utf8')).filter((c) => c.group !== 'fund');
	const holdings: Holding[] = [];
	const byCountry: Country[] = [];
	const add = (fund: string, sums: Map<string, number>, asOf: string, source: string) => {
		for (const [iso, pct] of [...sums].sort((a, b) => b[1] - a[1])) if (pct > 0) byCountry.push([fund, iso, round(pct), asOf, source]);
	};

	const { asOf: icAsOf, table } = readIshares(await getText(ICLN_CSV));
	const sums = new Map<string, number>();
	for (const r of table) {
		const w = Number(r['Weight (%)']);
		const iso = isoNum(r.Location);
		sums.set(iso, (sums.get(iso) ?? 0) + w);
		// The same ticker can mean different companies on different exchanges, so the trading currency must match too.
		const c = listed.find((x) => x.ticker === r.Ticker && x.currency === r['Market Currency']);
		if (c && r['Asset Class'] === 'Equity') {
			console.log(`ICLN: ${r.Ticker} "${r.Name}" -> ${c.name}: ${w}%`);
			holdings.push(['ICLN', c.ticker, w, icAsOf, 'ishares-icln-holdings']);
		}
	}
	add('ICLN', sums, icAsOf, 'ishares-icln-holdings');

	// Invesco: JSON. Its holdings carry no country or exchange, so a match is printed for review.
	const json = <T>(path: string) => getJson<T>(TAN_API + path, { headers: { Accept: 'application/json' } });
	const th = await json<{ effectiveDate: string; holdings: { ticker: string | null; issuerName: string; percentageOfTotalNetAssets: number | null }[] }>('/holdings/fund?idType=cusip&productType=ETF');
	// TAN holds about 40 companies; far fewer means the API changed.
	for (const h of atLeast('TAN holdings', th.holdings ?? [], 15)) {
		const c = listed.find((x) => x.ticker === h.ticker);
		if (c && h.percentageOfTotalNetAssets) {
			console.log(`TAN: ${h.ticker} "${h.issuerName}" -> ${c.name}: ${h.percentageOfTotalNetAssets}%`);
			holdings.push(['TAN', c.ticker, round(h.percentageOfTotalNetAssets), th.effectiveDate, 'invesco-tan-holdings']);
		}
	}
	const tc = await json<{ effectiveDate: string; holdingWeights: { name: string; value: number }[] }>('/weightedHoldings/fund?idType=cusip&breakdown=country&productType=ETF');
	const tsums = new Map<string, number>();
	for (const w of atLeast('TAN countries', tc.holdingWeights ?? [], 3)) tsums.set(isoNum(w.name), (tsums.get(isoNum(w.name)) ?? 0) + w.value);
	// Invesco lists the largest countries only; the rest of the fund is "other".
	const listedPct = [...tsums.values()].reduce((s, v) => s + v, 0);
	if (listedPct < 100) tsums.set('other', (tsums.get('other') ?? 0) + 100 - listedPct);
	add('TAN', tsums, tc.effectiveDate, 'invesco-tan-holdings');

	for (const fund of ['ICLN', 'TAN']) atLeast(`${fund} holdings in companies.csv`, holdings.filter((h) => h[0] === fund), 1);
	return {
		'data/fund-holdings.csv': toCsv(['fund', 'ticker', 'weight_pct', 'as_of', 'source_id'], holdings),
		'data/fund-countries.csv': toCsv(['fund', 'iso_num', 'weight_pct', 'as_of', 'source_id'], byCountry)
	};
}

if (process.argv[1]?.endsWith('fetch-funds.ts'))
	fetchFunds()
		.then(writeAll)
		.catch((e) => {
			console.error(e);
			process.exit(1);
		});
