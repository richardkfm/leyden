import type { Source } from '#lib/data.ts';
import { convert, lookThrough, perPersonW } from '#lib/domain/lookthrough.ts';
import type { CompanySnapshot } from '#lib/market.ts';
import { dataset } from '#lib/server/dataset.ts';
import { marketInfo, sourcedCapacity } from '#lib/server/market/index.ts';

const n = (id: string) => dataset.sources.find((s) => s.id === id)?.n;

/** Sources by kind: the open datasets the site's charts use, the issuers' fund files, and the companies' own reports. */
function groups(): { title: string; sources: Source[] }[] {
	const datasets = new Set([
		...Object.values(dataset.world).map((d) => d.sourceId),
		...dataset.history.map((d) => d.sourceId),
		...Object.values(dataset.countries).flatMap((c) => Object.values(c.values).map((d) => d!.sourceId)),
		...dataset.companies.map((c) => c.sourceId),
		dataset.fx.sourceId,
		'natural-earth'
	]);
	const funds = new Set(Object.values(dataset.funds).map((f) => f.sourceId));
	const kind = (s: Source) => (datasets.has(s.id) ? 0 : funds.has(s.id) ? 2 : 1);
	return ['Datasets', 'Company reports', 'Fund holdings'].map((title, k) => ({ title, sources: dataset.sources.filter((s) => kind(s) === k) }));
}

/** The worked example's hypothetical amount and market values, in euros. Only the capacity figures are sourced. */
const EXAMPLE = { amount: 1000, values: { NEE: 100e9, FSLR: 20e9 } } as const;

/**
 * The worked look-through example, run through lookThrough itself so the page cannot drift from the code. Capacity
 * figures come from CSV rows with their source numbers; the amount and market values are round, hypothetical ones.
 * Null when a figure is missing, and the page then leaves the example out rather than show a made-up number.
 */
function example() {
	const owned = dataset.capacity.NEE?.owned_gw, pipeline = dataset.capacity.NEE?.pipeline_gw;
	const shipped = dataset.capacity.FSLR?.shipped_gw_per_year;
	const fsInIcln = dataset.funds.ICLN?.holdings.find((h) => h.ticker === 'FSLR');
	const vws = dataset.capacity.VWS?.shipped_gw_per_year, vwsUs = dataset.countryFigures.VWS?.find((r) => r.iso === '840' && r.metric === 'shipped_gw_per_year');
	const target = dataset.world.target, population = dataset.world.population;
	const companies = Object.fromEntries(dataset.companies.map((c) => [c.ticker, c]));
	if (!owned || !pipeline || !shipped || !fsInIcln || !vws || !vwsUs || !target || !population || !companies.NEE || !companies.FSLR) return null;
	const perEur = dataset.fx.perEur;
	// Look-through reads only the market value and the capacity figures; the price fields are placeholders.
	const snap = (t: 'NEE' | 'FSLR'): CompanySnapshot => ({
		ticker: t,
		currency: 'USD',
		price: 0,
		priceYearAgo: 0,
		asOf: dataset.fx.date,
		consensus: null,
		gain2030Pct: null,
		...sourcedCapacity(companies[t]),
		marketCapUsdBn: convert(EXAMPLE.values[t], 'EUR', 'USD', perEur) / 1e9
	});
	const lt = lookThrough(
		[
			{ ticker: 'NEE', amount: EXAMPLE.amount },
			{ ticker: 'FSLR', amount: EXAMPLE.amount }
		],
		'EUR',
		companies,
		{ NEE: snap('NEE'), FSLR: snap('FSLR') },
		perEur
	);
	const names = (t: string) => companies[t]?.name ?? t;
	return {
		amount: EXAMPLE.amount,
		values: EXAMPLE.values,
		owner: { name: names('NEE'), ownedGw: owned.value, ownedN: n(owned.sourceId), pipelineGw: pipeline.value, pipelineN: n(pipeline.sourceId) },
		maker: { name: names('FSLR'), shippedGw: shipped.value, shippedN: n(shipped.sourceId) },
		fund: { ticker: 'ICLN', weight: fsInIcln.weight, n: n(dataset.funds.ICLN.sourceId) },
		split: { name: names('VWS'), totalGw: vws.value, usGw: vwsUs.value, n: n(vwsUs.sourceId) },
		perPerson: { targetTw: target.value, targetN: n(target.sourceId), population: population.value, populationN: n(population.sourceId), w: perPersonW(target.value, population.value) },
		result: { owner: lt.perHolding[0], maker: lt.perHolding[1], ownedW: lt.ownedW, wattsPer1000Eur: lt.wattsPer1000Eur }
	};
}

export function load() {
	return {
		sources: dataset.sources,
		groups: groups(),
		example: example(),
		builtYear: dataset.world.built.year,
		marketInfo
	};
}
