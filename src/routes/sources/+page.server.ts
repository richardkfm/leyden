import { SOURCE_KINDS } from '#lib/data.ts';
import { lookThrough, perPersonW } from '#lib/domain/lookthrough.ts';
import type { CompanySnapshot } from '#lib/market.ts';
import { companyByTicker as companies, dataset } from '#lib/server/dataset.ts';
import { marketInfo, sourcedCapacity } from '#lib/server/market/index.ts';
import { sourceNumber } from '#lib/sources.ts';

const n = (id: string) => sourceNumber(dataset.sources, id);

/** Sources by kind, in the order they are numbered. */
const groups = () =>
	SOURCE_KINDS.map(({ kind, title }) => ({ id: title.toLowerCase().replace(/ /g, '-'), title, sources: dataset.sources.filter((s) => s.kind === kind) }));

/**
 * The worked example's stake: one millionth of a company. It is stated as a stake, not as an amount and a market
 * value, so no unsourced market value is put on a real company.
 */
const STAKE = 1e-6;

/**
 * The worked look-through example, run through lookThrough itself so the page cannot drift from the code. Capacity
 * figures come from CSV rows with their source numbers. Null when a figure is missing, and the page then leaves the
 * example out rather than show a made-up number.
 */
function example() {
	const owned = dataset.capacity.NEE?.owned_gw, pipeline = dataset.capacity.NEE?.pipeline_gw;
	const shipped = dataset.capacity.FSLR?.shipped_gw_per_year;
	const fsInIcln = dataset.funds.ICLN?.holdings.find((h) => h.ticker === 'FSLR');
	const vws = dataset.capacity.VWS?.shipped_gw_per_year, vwsUs = dataset.countryFigures.VWS?.find((r) => r.iso === '840' && r.metric === 'shipped_gw_per_year');
	const target = dataset.world.target, population = dataset.world.population;
	if (!owned || !pipeline || !shipped || !fsInIcln || !vws || !vwsUs || !target || !population || !companies.NEE || !companies.FSLR) return null;
	// Look-through reads only the market value and the capacity figures. Holding STAKE of a USD 1 bn company gives the
	// stake; neither the amount nor the market value is shown, and the price fields are placeholders.
	const snap = (t: 'NEE' | 'FSLR'): CompanySnapshot => ({
		ticker: t,
		currency: 'USD',
		price: 0,
		priceYearAgo: 0,
		asOf: dataset.fx.date,
		consensus: null,
		gain2030Pct: null,
		...sourcedCapacity(companies[t]),
		marketCapUsdBn: 1,
		marketValueAsOf: null,
		marketValueTooOld: false
	});
	const lt = lookThrough(
		[
			{ ticker: 'NEE', amount: STAKE * 1e9 },
			{ ticker: 'FSLR', amount: STAKE * 1e9 }
		],
		'USD',
		companies,
		{ NEE: snap('NEE'), FSLR: snap('FSLR') },
		dataset.fx.perEur
	);
	const names = (t: string) => companies[t]?.name ?? t;
	return {
		owner: { name: names('NEE'), ownedGw: owned.value, ownedN: n(owned.sourceId), pipelineGw: pipeline.value, pipelineN: n(pipeline.sourceId) },
		maker: { name: names('FSLR'), shippedGw: shipped.value, shippedN: n(shipped.sourceId) },
		fund: { ticker: 'ICLN', weight: fsInIcln.weight, n: n(dataset.funds.ICLN.sourceId) },
		split: { name: names('VWS'), totalGw: vws.value, usGw: vwsUs.value, n: n(vwsUs.sourceId) },
		perPerson: { targetTw: target.value, targetN: n(target.sourceId), population: population.value, populationN: n(population.sourceId), w: perPersonW(target.value, population.value) },
		result: { owner: lt.perHolding[0], maker: lt.perHolding[1] }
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
