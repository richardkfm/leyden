import type { Source } from '#lib/data.ts';
import { dataset } from '#lib/server/dataset.ts';
import { marketInfo } from '#lib/server/market/index.ts';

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

/**
 * Figures for the worked look-through example, each from a CSV row with its source number. Null when one is
 * missing, and the page then leaves the example out rather than show a made-up number.
 */
function example() {
	const owned = dataset.capacity.NEE?.owned_gw, pipeline = dataset.capacity.NEE?.pipeline_gw;
	const shipped = dataset.capacity.FSLR?.shipped_gw_per_year;
	const fsInIcln = dataset.funds.ICLN?.holdings.find((h) => h.ticker === 'FSLR');
	const vws = dataset.capacity.VWS?.shipped_gw_per_year, vwsUs = dataset.countryFigures.VWS?.find((r) => r.iso === '840' && r.metric === 'shipped_gw_per_year');
	const target = dataset.world.target, population = dataset.world.population;
	if (!owned || !pipeline || !shipped || !fsInIcln || !vws || !vwsUs || !target || !population) return null;
	const names = (t: string) => dataset.companies.find((c) => c.ticker === t)?.name ?? t;
	return {
		owner: { name: names('NEE'), ownedGw: owned.value, ownedN: n(owned.sourceId), pipelineGw: pipeline.value, pipelineN: n(pipeline.sourceId) },
		maker: { name: names('FSLR'), shippedGw: shipped.value, shippedN: n(shipped.sourceId) },
		fund: { ticker: 'ICLN', weight: fsInIcln.weight, n: n(dataset.funds.ICLN.sourceId) },
		split: { name: names('VWS'), totalGw: vws.value, usGw: vwsUs.value, n: n(vwsUs.sourceId) },
		perPerson: { targetTw: target.value, targetN: n(target.sourceId), population: population.value, populationN: n(population.sourceId) }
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
