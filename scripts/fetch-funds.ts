// Refreshes data/fund-holdings.csv and data/fund-countries.csv from the issuers' own holdings files.
// Run: npm run fetch-funds (also part of npm run fetch-data). Review the diff, and the matched names it prints.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { parseCsvObjects, toCsv } from '../src/lib/domain/csv.ts';
import { isIsin } from '../src/lib/domain/isin.ts';
import { atLeast, getJson, writeAll } from './http.ts';

const require = createRequire(import.meta.url);
const countries = require('i18n-iso-countries');

// TAN's product page loads these from Invesco's data host; 46138G706 is TAN's CUSIP.
const TAN_API = 'https://dng-api.invesco.com/cache/v1/accounts/en_US/shareclasses/46138G706';

/** Location names the country list does not know; anything else unknown counts as "other". */
const NAMES: Record<string, string> = { 'Korea (South)': 'KR' };

/** From a country's English name or its two-letter code. */
function isoNum(name: string): string {
	const a2 = /^[A-Z]{2}$/.test(name) ? name : (NAMES[name] ?? countries.getAlpha2Code(name, 'en'));
	return (a2 && countries.alpha2ToNumeric(a2)) || 'other';
}

const round = (v: number) => Math.round(v * 1e4) / 1e4;
/** One position of a fund whose issuer publishes ISINs, so it is matched by ISIN alone. */
export interface Position {
	isin: string;
	name: string;
	/** Percent of the fund. */
	pct: number;
	/** Name or two-letter code; absent where the issuer publishes none. */
	country?: string;
}
export interface FundFile {
	asOf: string;
	positions: Position[];
}

// The services behind the issuers' public product pages; none needs a key.
const ISHARES_API = 'https://www.blackrock.com/varnish-api/';
const ISHARES_QUERY = '/product-data/api/v2/get-product-data?appType=PRODUCT_PAGE&appSubType=ISHARES&userType=individual&component=holdings';
const ISHARES_SITES = {
	uk: 'uk-retail01-product-data' + ISHARES_QUERY + '&targetSite=ishares-uk&locale=en_GB',
	us: 'blk-one01-product-data' + ISHARES_QUERY + '&targetSite=us-ishares&locale=en_US'
};
const INVESCO_API = 'https://dng-api.invesco.com/cache/v1/accounts/en_GB/shareclasses/';
const AMUNDI_API = 'https://www.amundietf.de/mapi/ProductAPI/getProductsData';
const VANGUARD_API = 'https://www.nl.vanguard/gpx/graphql';
/** The most rows Vanguard returns at once. */
const VANGUARD_PAGE = 1500;

const post = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({
	method: 'POST',
	headers: { 'Content-Type': 'application/json', ...headers },
	body: JSON.stringify(body)
});

/** iShares gives a table by column: one list of values per field. */
export async function ishares(portfolioId: string, site: keyof typeof ISHARES_SITES = 'uk'): Promise<FundFile> {
	type Columns = Record<string, { value: unknown }>;
	const d = await getJson<{ componentsByNameMap?: { holdings?: { containersByNameMap?: { all?: { dataPointsByNameMap?: Columns } } } } }>(`${ISHARES_API}${ISHARES_SITES[site]}&portfolioId=${portfolioId}`);
	const cols = d.componentsByNameMap?.holdings?.containersByNameMap?.all?.dataPointsByNameMap;
	const list = (k: string) => (Array.isArray(cols?.[k]?.value) ? (cols[k].value as unknown[]) : []);
	const [isin, name, pct, country] = ['isin', 'issueName', 'holdingPercent', 'countryOfRisk'].map(list);
	if ([isin, name, country].some((l) => l.length !== pct.length)) throw new Error(`iShares ${portfolioId}: columns differ in length`);
	const day = /^(\d{4})(\d{2})(\d{2})$/.exec(String(cols?.asOfDate?.value ?? ''));
	if (!day) throw new Error(`iShares ${portfolioId}: no date`);
	return {
		asOf: day.slice(1).join('-'),
		positions: pct.map((p, i) => ({ isin: String(isin[i] ?? ''), name: String(name[i] ?? ''), pct: Number(p), country: String(country[i] ?? '') }))
	};
}

/** Invesco publishes no country weights for its UCITS funds. */
export async function invescoUcits(isin: string): Promise<FundFile> {
	const d = await getJson<{ effectiveDate: string; holdings?: { name: string; isin?: string; weight: number | null }[] }>(`${INVESCO_API}${isin}/holdings/fund?idType=isin`);
	return { asOf: d.effectiveDate, positions: (d.holdings ?? []).map((h) => ({ isin: h.isin ?? '', name: h.name, pct: h.weight ?? 0 })) };
}

/** Amundi gives weights as fractions. */
export async function amundiUcits(isin: string): Promise<FundFile> {
	type Row = { compositionCharacteristics: { date: string; isin?: string; name: string; weight?: number; countryOfRisk?: string } };
	const d = await getJson<{ products?: { composition?: { compositionData?: Row[] } }[] }>(
		AMUNDI_API,
		post({
			context: { countryCode: 'DEU', languageCode: 'en', userProfileName: 'RETAIL' },
			productIds: [isin],
			composition: { compositionFields: ['date', 'isin', 'name', 'weight', 'countryOfRisk'] }
		})
	);
	const rows = (d.products?.[0]?.composition?.compositionData ?? []).map((r) => r.compositionCharacteristics);
	return {
		asOf: rows[0]?.date ?? '',
		positions: rows.map((r) => ({ isin: r.isin ?? '', name: r.name, pct: (r.weight ?? 0) * 100, country: r.countryOfRisk ?? '' }))
	};
}

/** Vanguard publishes month-end holdings, in pages; each page names the key the next one starts after. */
export async function vanguardUcits(portId: string): Promise<FundFile> {
	type Item = { issuerName: string; marketValuePercentage: number | null; isin: string | null; bloombergIsoCountry: string | null; effectiveDate: string };
	type Page = { items: Item[]; totalHoldings: number; lastItemKey: string | null };
	const items: Item[] = [];
	for (let after = ''; ; ) {
		const query = `query Holdings($portIds: [String!]) { borHoldings(portIds: $portIds) { holdings(limit: ${VANGUARD_PAGE}${after}) {
			items { issuerName marketValuePercentage isin bloombergIsoCountry effectiveDate } totalHoldings lastItemKey } } }`;
		const d = await getJson<{ data?: { borHoldings?: { holdings?: Page }[] } | null }>(VANGUARD_API, post({ query, variables: { portIds: [portId] } }, { 'x-consumer-id': 'nl0' }));
		const page = d.data?.borHoldings?.[0]?.holdings;
		if (!page?.items.length) throw new Error(`Vanguard ${portId}: ${items.length} holdings, then an empty page`);
		items.push(...page.items);
		if (items.length >= page.totalHoldings) break;
		if (!page.lastItemKey) throw new Error(`Vanguard ${portId}: ${items.length} of ${page.totalHoldings} holdings, and no next page`);
		after = `, lastItemKey: ${JSON.stringify(page.lastItemKey)}`;
	}
	return {
		asOf: items[0].effectiveDate,
		positions: items.map((i) => ({ isin: i.isin ?? '', name: i.issuerName, pct: i.marketValuePercentage ?? 0, country: i.bloombergIsoCountry ?? '' }))
	};
}

/** A listed company's second share line (A or H shares) is a stake in the same company, but has an ISIN of its own. */
const SHARE_LINES: Record<string, string> = {
	CNE100006WS8: '300750', // CATL, Hong Kong
	CNE100001526: '1211' // BYD, Shenzhen
};

/** Each fund in companies.csv but TAN, whose issuer gives no ISINs: its issuer's reader, the issuer's id for it, and its source row. */
const FUNDS: [fund: string, read: (id: string) => Promise<FundFile>, id: string, source: string][] = [
	['ICLN', (id) => ishares(id, 'us'), '239738', 'ishares-icln-holdings'],
	['IQQH', ishares, '251911', 'ishares-iqqh-holdings'],
	['S0LR', invescoUcits, 'IE00BM8QRZ79', 'invesco-s0lr-holdings'],
	['G1CE', invescoUcits, 'IE00BLRB0242', 'invesco-g1ce-holdings'],
	['WDEY', invescoUcits, 'IE0008RX29L5', 'invesco-wdey-holdings'],
	['LYM9', amundiUcits, 'FR0010524777', 'amundi-lym9-holdings'],
	['EUNL', ishares, '251882', 'ishares-eunl-holdings'],
	['IUSQ', ishares, '251850', 'ishares-iusq-holdings'],
	['MWRE', amundiUcits, 'IE000BI8OT95', 'amundi-mwre-holdings'],
	['VWCE', vanguardUcits, '9679', 'vanguard-vwce-holdings'],
	['VGWL', vanguardUcits, '9505', 'vanguard-vgwl-holdings']
];

/** A whole fund adds up to about 100%; anything else means positions are missing or the weights changed unit. */
export function checkWhole(fund: string, f: FundFile): FundFile {
	const sum = f.positions.reduce((s, p) => s + p.pct, 0);
	if (!(Math.abs(sum - 100) <= 2)) throw new Error(`${fund}: weights add up to ${round(sum)}%, expected about 100%`);
	if (!/^\d{4}-\d{2}-\d{2}$/.test(f.asOf)) throw new Error(`${fund}: bad date "${f.asOf}"`);
	// Cash and derivatives have no ISIN or country, a few percent at most; more means a field is gone or renamed.
	const without = (k: (p: Position) => boolean) => f.positions.reduce((s, p) => s + (k(p) ? Math.abs(p.pct) : 0), 0);
	const noIsin = without((p) => !isIsin(p.isin)), noCountry = without((p) => p.country !== undefined && isoNum(p.country) === 'other');
	if (noIsin > 5) throw new Error(`${fund}: ${round(noIsin)}% has no ISIN`);
	if (noCountry > 5) throw new Error(`${fund}: ${round(noCountry)}% has no known country`);
	return f;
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

	const files = await Promise.all(FUNDS.map(async ([fund, read, id]) => checkWhole(fund, await read(id))));
	FUNDS.forEach(([fund, , , source], i) => {
		const { asOf, positions } = files[i];
		const byTicker = new Map<string, number>(), csums = new Map<string, number>();
		for (const p of positions) {
			if (p.country !== undefined) csums.set(isoNum(p.country), (csums.get(isoNum(p.country)) ?? 0) + p.pct);
			const c = p.isin && p.pct > 0 && listed.find((x) => x.isin === p.isin || x.ticker === SHARE_LINES[p.isin]);
			if (!c) continue;
			console.log(`${fund}: ${p.isin} "${p.name}" -> ${c.name}: ${round(p.pct)}%`);
			byTicker.set(c.ticker, (byTicker.get(c.ticker) ?? 0) + p.pct);
		}
		for (const [t, w] of [...byTicker].sort((a, b) => b[1] - a[1])) holdings.push([fund, t, round(w), asOf, source]);
		add(fund, csums, asOf, source);
	});

	// TAN's holdings carry no country or exchange, so a match is printed for review.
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

	for (const fund of ['TAN', ...FUNDS.map((u) => u[0])]) atLeast(`${fund} holdings in companies.csv`, holdings.filter((h) => h[0] === fund), 1);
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
