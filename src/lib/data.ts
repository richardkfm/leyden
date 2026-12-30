import { parseCsv, parseCsvObjects } from './domain/csv.ts';
import { validIsin } from './domain/isin.ts';
import { LENS_KEYS, lensOf, type LensKey } from './domain/lenses.ts';

/** How /sources groups a source: the open datasets the charts use, the companies' own reports, the issuers' fund files. */
export type SourceKind = 'dataset' | 'report' | 'fund';
export const SOURCE_KINDS: { kind: SourceKind; title: string }[] = [
	{ kind: 'dataset', title: 'Datasets' },
	{ kind: 'report', title: 'Company reports' },
	{ kind: 'fund', title: 'Fund holdings' }
];

export interface Source {
	id: string;
	/** Number on /sources, in the order the list shows: by kind, then as in sources.csv. */
	n: number;
	kind: SourceKind;
	publisher: string;
	title: string;
	year: string;
	licence: string;
	licenceUrl: string;
	url: string;
	usedFor: string;
}

export interface Datum {
	value: number;
	year: number;
	unit: string;
	sourceId: string;
}

export interface Country {
	isoNum: string;
	iso3: string;
	name: string;
	values: Partial<Record<LensKey, Datum>>;
}

export type Group = 'own' | 'sol' | 'win' | 'sto' | 'grid' | 'fund';

export interface Company {
	ticker: string;
	name: string;
	exchange: string;
	currency: string;
	group: Group;
	role: string;
	/**
	 * ISO 3166 numeric codes of the main countries the company is active in, from companies.csv. Look-through spreads
	 * a holding over these, so they stay the main ones.
	 */
	countries: string[];
	/** Further countries its report gives a figure for (company-countries.csv); see activeCountries(). */
	figureCountries?: string[];
	/** ISINs of its shares, depositary receipts included, so a broker file can be matched. */
	isins?: string[];
	/** Other names brokers use, such as the legal name. */
	aliases?: string[];
	sourceId: string;
}

/**
 * Company figures from annual reports. Owned capacity and yearly shipments are kept apart: which of them
 * is a company's capacity figure for look-through is decided in domain/capacity.ts (they are never added together).
 */
export const CAPACITY_METRICS = {
	owned_gw: 'GW',
	shipped_gw_per_year: 'GW',
	pipeline_gw: 'GW',
	storage_gwh_per_year: 'GWh'
} as const;
export type CapacityMetric = keyof typeof CAPACITY_METRICS;

/**
 * What a company figure covers, as its note or source document says: consolidated (all of each plant the company
 * controls, partners' shares included), pro rata (the company's own share) or a lower bound ("more than"). Null when
 * the report says none of these.
 */
export const BASES = ['consolidated', 'pro_rata', 'lower_bound'] as const;
export type Basis = (typeof BASES)[number];

export interface CapacityFigure {
	value: number;
	/** End of the period the figure describes, YYYY-MM-DD. */
	asOf: string;
	sourceId: string;
	basis: Basis | null;
	/** What the figure includes, as the report words it. */
	note: string;
}

/** Shares a company has issued, all classes together, from its report; times a price this gives its market value. */
export interface ShareCount {
	count: number;
	/** Day the count is from. */
	asOf: string;
	sourceId: string;
	/** What the count includes. */
	note: string;
}

/** One company figure in one country, from the same kind of document as its total. */
export interface CountryFigure {
	/** ISO 3166 numeric code; one of countries.csv. */
	iso: string;
	metric: CapacityMetric;
	value: number;
	asOf: string;
	sourceId: string;
	note: string;
}

/** A fund's holdings among the listed companies and its country weights, from the issuer's holdings file. */
export interface FundData {
	/** Date of the holdings. */
	asOf: string;
	/** Date of the country weights; issuers may publish them for another day. */
	countriesAsOf: string;
	sourceId: string;
	/** Weights 0..1 of the whole fund. */
	holdings: { ticker: string; weight: number }[];
	/** Weights 0..1 by ISO numeric country; 'other' for cash and countries not split out. */
	countries: { iso: string; weight: number }[];
}

export interface Dataset {
	sources: Source[];
	countries: Record<string, Country>;
	/** Single-value world figures, by metric. */
	world: Record<string, Datum>;
	/** World renewable capacity by year, oldest first. */
	history: Datum[];
	/** Units per euro, by ISO 4217 code, with EUR = 1. */
	fx: { perEur: Record<string, number>; date: string; sourceId: string };
	companies: Company[];
	/** Sourced company figures by ticker and metric. A missing metric has no sourced value. */
	capacity: Record<string, Partial<Record<CapacityMetric, CapacityFigure>>>;
	/** Company figures split by country, by ticker. Only countries the report names; the rest is not split out. */
	countryFigures: Record<string, CountryFigure[]>;
	funds: Record<string, FundData>;
	/** Shares issued, by ticker, for companies whose market value the provider may not give. */
	shares: Record<string, ShareCount>;
}

const WORLD_UNITS: [RegExp, string][] = [
	[/^(built|target|capacity)$/, 'TW'],
	[/^(mix|added)_[a-z]+$/, 'GW'],
	[/^[a-z_]+_growth$/, 'TWh'],
	[/^population$/, 'people']
];
const GROUPS: Group[] = ['own', 'sol', 'win', 'sto', 'grid', 'fund'];

/** Rows of a /data CSV. A row with more or fewer fields than the header, such as one with an unquoted comma, is an error. */
function table(text: string, name: string): Record<string, string>[] {
	const [header = [], ...rows] = parseCsv(text);
	rows.forEach((r, i) => {
		if (r.length !== header.length) throw new Error(`${name} row ${i + 2}: ${r.length} fields, the header has ${header.length}`);
	});
	return parseCsvObjects(text);
}

/** Parses and validates the CSVs in /data. Throws on any row that is not sourced or not well-formed. */
export function buildDataset(files: {
	sources: string;
	countries: string;
	world: string;
	fx: string;
	companies: string;
	capacity: string;
	companyCountries: string;
	fundHoldings: string;
	fundCountries: string;
	shares: string;
}): Dataset {
	const sources = table(files.sources, 'sources.csv').map((r, i) => {
		if (!r.id || !r.publisher || !r.title) throw new Error(`sources.csv row ${i + 2}: id, publisher and title are required`);
		for (const k of ['url', 'licence_url'])
			if (!/^https:\/\//.test(r[k])) throw new Error(`sources.csv row ${i + 2}: ${k} must start with https://`);
		return { id: r.id, n: 0, kind: 'report' as SourceKind, publisher: r.publisher, title: r.title, year: r.year, licence: r.licence, licenceUrl: r.licence_url, url: r.url, usedFor: r.used_for };
	});
	const ids = new Set(sources.map((s) => s.id));
	if (ids.size !== sources.length) throw new Error('sources.csv: duplicate id');

	const datum = (r: Record<string, string>, where: string, unit: string): Datum => {
		if (!ids.has(r.source_id)) throw new Error(`${where}: unknown source_id "${r.source_id}"`);
		if (!/^-?\d+(\.\d+)?$/.test(r.value)) throw new Error(`${where}: value is not a number`);
		if (!/^\d{4}$/.test(r.year)) throw new Error(`${where}: year must have four digits`);
		if (r.unit !== unit) throw new Error(`${where}: unit must be "${unit}", got "${r.unit}"`);
		const value = Number(r.value), year = Number(r.year);
		return { value, year, unit: r.unit, sourceId: r.source_id };
	};

	const countries: Record<string, Country> = {};
	table(files.countries, 'countries.csv').forEach((r, i) => {
		const where = `countries.csv row ${i + 2}`;
		if (!/^\d{3}$/.test(r.iso_num) || !/^[A-Z]{3}$/.test(r.iso3)) throw new Error(`${where}: bad country code`);
		if (!LENS_KEYS.includes(r.metric as LensKey)) throw new Error(`${where}: unknown metric "${r.metric}"`);
		const c = (countries[r.iso_num] ??= { isoNum: r.iso_num, iso3: r.iso3, name: r.name, values: {} });
		const key = r.metric as LensKey;
		if (c.values[key]) throw new Error(`${where}: duplicate ${r.metric} for ${r.iso3}`);
		c.values[key] = datum(r, where, lensOf(key).unit);
	});

	const world: Record<string, Datum> = {};
	const history: Datum[] = [];
	table(files.world, 'world.csv').forEach((r, i) => {
		const where = `world.csv row ${i + 2}`;
		const unit = WORLD_UNITS.find(([re]) => re.test(r.metric))?.[1];
		if (!unit) throw new Error(`${where}: unknown metric "${r.metric}"`);
		const d = datum(r, where, unit);
		if (r.metric === 'capacity') {
			if (history.some((h) => h.year === d.year)) throw new Error(`${where}: duplicate capacity year ${d.year}`);
			history.push(d);
			return;
		}
		if (world[r.metric]) throw new Error(`${where}: duplicate metric ${r.metric}`);
		world[r.metric] = d;
	});
	for (const m of ['built', 'target']) if (!world[m]) throw new Error(`world.csv: missing ${m}`);
	history.sort((a, b) => a.year - b.year);

	const perEur: Record<string, number> = {};
	let fxDate = '', fxSource = '';
	table(files.fx, 'fx.csv').forEach((r, i) => {
		const where = `fx.csv row ${i + 2}`;
		if (!ids.has(r.source_id)) throw new Error(`${where}: unknown source_id "${r.source_id}"`);
		if (!/^[A-Z]{3}$/.test(r.currency) || !(Number(r.per_eur) > 0)) throw new Error(`${where}: bad rate`);
		perEur[r.currency] = Number(r.per_eur);
		fxDate = r.date;
		fxSource = r.source_id;
	});
	if (perEur.EUR !== 1 || !perEur.USD) throw new Error('fx.csv: needs EUR = 1 and USD');

	const companies: Company[] = table(files.companies, 'companies.csv').map((r, i) => {
		const where = `companies.csv row ${i + 2}`;
		if (!ids.has(r.source_id)) throw new Error(`${where}: unknown source_id "${r.source_id}"`);
		if (!GROUPS.includes(r.group as Group)) throw new Error(`${where}: unknown group "${r.group}"`);
		if (!perEur[r.currency]) throw new Error(`${where}: no exchange rate for ${r.currency}`);
		const cs = r.countries.split(' ').filter(Boolean);
		if (!cs.length || cs.some((c) => !/^\d{3}$/.test(c))) throw new Error(`${where}: bad countries`);
		const isins = r.isins.split(' ').filter(Boolean);
		const bad = isins.find((i) => !validIsin(i));
		if (bad) throw new Error(`${where}: "${bad}" is not a valid ISIN`);
		const aliases = r.aliases.split('|').map((a) => a.trim()).filter(Boolean);
		return { ticker: r.ticker, name: r.name, exchange: r.exchange, currency: r.currency, group: r.group as Group, role: r.role, countries: cs, sourceId: r.source_id, isins, aliases };
	});
	const allIsins = companies.flatMap((c) => c.isins ?? []);
	if (new Set(allIsins).size !== allIsins.length) throw new Error('companies.csv: duplicate ISIN');
	if (new Set(companies.map((c) => c.ticker)).size !== companies.length) throw new Error('companies.csv: duplicate ticker');
	const byTicker = new Map(companies.map((c) => [c.ticker, c]));
	const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
	const pct = (v: string, where: string) => {
		if (!/^\d+(\.\d+)?$/.test(v) || Number(v) > 100) throw new Error(`${where}: weight_pct must be a number from 0 to 100`);
		return Number(v) / 100;
	};

	/** Checks shared by company-capacity.csv and company-countries.csv rows. */
	const figureRow = (r: Record<string, string>, where: string) => {
		const c = byTicker.get(r.ticker);
		if (!c || c.group === 'fund') throw new Error(`${where}: "${r.ticker}" is not a listed company`);
		if (!(r.metric in CAPACITY_METRICS)) throw new Error(`${where}: unknown metric "${r.metric}"`);
		const metric = r.metric as CapacityMetric;
		if (r.unit !== CAPACITY_METRICS[metric]) throw new Error(`${where}: unit must be "${CAPACITY_METRICS[metric]}"`);
		if (!/^\d+(\.\d+)?$/.test(r.value)) throw new Error(`${where}: value must be a number, 0 or more`);
		if (!ids.has(r.source_id)) throw new Error(`${where}: unknown source_id "${r.source_id}"`);
		return { c, metric, value: Number(r.value) };
	};

	const capacity: Dataset['capacity'] = {};
	table(files.capacity, 'company-capacity.csv').forEach((r, i) => {
		const where = `company-capacity.csv row ${i + 2}`;
		if (!isDate(r.as_of)) throw new Error(`${where}: as_of must be YYYY-MM-DD`);
		const { metric, value } = figureRow(r, where);
		if (r.basis && !BASES.includes(r.basis as Basis)) throw new Error(`${where}: basis must be empty or one of ${BASES.join(', ')}`);
		const figs = (capacity[r.ticker] ??= {});
		if (figs[metric]) throw new Error(`${where}: duplicate ${metric} for ${r.ticker}`);
		figs[metric] = { value, asOf: r.as_of, sourceId: r.source_id, basis: (r.basis as Basis) || null, note: r.note ?? '' };
	});

	const countryFigures: Dataset['countryFigures'] = {};
	table(files.companyCountries, 'company-countries.csv').forEach((r, i) => {
		const where = `company-countries.csv row ${i + 2}`;
		const { c, metric, value } = figureRow(r, where);
		if (!countries[r.iso_num]) throw new Error(`${where}: iso_num "${r.iso_num}" is not a country of countries.csv`);
		// A country the report puts a figure on is one the company is active in, even if companies.csv lists only the main ones.
		if (!c.countries.includes(r.iso_num) && !c.figureCountries?.includes(r.iso_num)) (c.figureCountries ??= []).push(r.iso_num);
		// A split is only read against its company's total, so it must describe the same period.
		const total = capacity[r.ticker]?.[metric];
		if (!total) throw new Error(`${where}: company-capacity.csv has no ${metric} for ${r.ticker}`);
		if (r.as_of !== total.asOf) throw new Error(`${where}: as_of must match the total's (${total.asOf})`);
		const rows = (countryFigures[r.ticker] ??= []);
		if (rows.some((x) => x.iso === r.iso_num && x.metric === metric)) throw new Error(`${where}: duplicate ${metric} for ${r.ticker} in ${r.iso_num}`);
		rows.push({ iso: r.iso_num, metric, value, asOf: r.as_of, sourceId: r.source_id, note: r.note ?? '' });
	});
	for (const [t, rows] of Object.entries(countryFigures))
		for (const m of new Set(rows.map((x) => x.metric))) {
			const sum = rows.filter((x) => x.metric === m).reduce((s, x) => s + x.value, 0);
			// Reports round each country, so the parts may pass the total by a little.
			if (sum > capacity[t][m]!.value * 1.005 + 0.001) throw new Error(`company-countries.csv: ${m} of ${t} adds up to more than its total`);
		}

	const funds: Dataset['funds'] = {};
	const fund = (r: Record<string, string>, where: string, date: 'asOf' | 'countriesAsOf') => {
		if (byTicker.get(r.fund)?.group !== 'fund') throw new Error(`${where}: "${r.fund}" is not a listed fund`);
		if (!isDate(r.as_of)) throw new Error(`${where}: as_of must be YYYY-MM-DD`);
		if (!ids.has(r.source_id)) throw new Error(`${where}: unknown source_id "${r.source_id}"`);
		const f = (funds[r.fund] ??= { asOf: '', countriesAsOf: '', sourceId: r.source_id, holdings: [], countries: [] });
		f[date] ||= r.as_of;
		if (f[date] !== r.as_of || f.sourceId !== r.source_id) throw new Error(`${where}: all rows of ${r.fund} need the same as_of and source_id`);
		return f;
	};
	table(files.fundHoldings, 'fund-holdings.csv').forEach((r, i) => {
		const where = `fund-holdings.csv row ${i + 2}`;
		const f = fund(r, where, 'asOf');
		const c = byTicker.get(r.ticker);
		if (!c || c.group === 'fund') throw new Error(`${where}: "${r.ticker}" is not a listed company`);
		if (f.holdings.some((h) => h.ticker === r.ticker)) throw new Error(`${where}: duplicate ${r.ticker}`);
		f.holdings.push({ ticker: r.ticker, weight: pct(r.weight_pct, where) });
	});
	table(files.fundCountries, 'fund-countries.csv').forEach((r, i) => {
		const where = `fund-countries.csv row ${i + 2}`;
		const f = fund(r, where, 'countriesAsOf');
		if (r.iso_num !== 'other' && !/^\d{3}$/.test(r.iso_num)) throw new Error(`${where}: iso_num must be ISO numeric or "other"`);
		if (f.countries.some((c) => c.iso === r.iso_num)) throw new Error(`${where}: duplicate ${r.iso_num}`);
		f.countries.push({ iso: r.iso_num, weight: pct(r.weight_pct, where) });
	});
	for (const [t, f] of Object.entries(funds)) {
		const sum = (xs: { weight: number }[]) => xs.reduce((s, x) => s + x.weight, 0);
		if (sum(f.holdings) > 1.0001) throw new Error(`fund-holdings.csv: weights of ${t} add up to more than 100%`);
		// Issuer files round each weight, so the country split may miss 100% by a little.
		if (f.countries.length && Math.abs(sum(f.countries) - 1) > 0.02) throw new Error(`fund-countries.csv: weights of ${t} must add up to 100%`);
	}

	const shares: Dataset['shares'] = {};
	table(files.shares, 'company-shares.csv').forEach((r, i) => {
		const where = `company-shares.csv row ${i + 2}`;
		const c = byTicker.get(r.ticker);
		if (!c || c.group === 'fund') throw new Error(`${where}: "${r.ticker}" is not a listed company`);
		if (shares[r.ticker]) throw new Error(`${where}: duplicate ${r.ticker}`);
		if (!/^[1-9]\d{6,}$/.test(r.shares)) throw new Error(`${where}: shares must be a whole number of at least a million, not in thousands or millions`);
		if (!isDate(r.as_of)) throw new Error(`${where}: as_of must be YYYY-MM-DD`);
		if (!ids.has(r.source_id)) throw new Error(`${where}: unknown source_id "${r.source_id}"`);
		shares[r.ticker] = { count: Number(r.shares), asOf: r.as_of, sourceId: r.source_id, note: r.note };
	});

	// Sources are numbered in the order /sources lists them, so a footnote [n] is found in sequence.
	const datasets = new Set([
		...Object.values(world).map((d) => d.sourceId),
		...history.map((d) => d.sourceId),
		...Object.values(countries).flatMap((c) => Object.values(c.values).map((d) => d!.sourceId)),
		...companies.map((c) => c.sourceId),
		fxSource,
		'natural-earth'
	]);
	const fundFiles = new Set(Object.values(funds).map((f) => f.sourceId));
	for (const src of sources) src.kind = datasets.has(src.id) ? 'dataset' : fundFiles.has(src.id) ? 'fund' : 'report';
	const order = SOURCE_KINDS.map((k) => k.kind);
	sources.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
	sources.forEach((src, i) => (src.n = i + 1));

	return { sources, countries, world, history, fx: { perEur, date: fxDate, sourceId: fxSource }, companies, capacity, countryFigures, funds, shares };
}
