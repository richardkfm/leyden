// Public data only. The portfolio never goes through this load: signed out it lives in the browser, signed in
// the page fetches it from /api/portfolio. Either way the look-through is computed in the browser.
import { marketSourceNumber, sourceById, sourceNumber } from '#lib/sources.ts';
import { figureBases } from '#lib/domain/capacity.ts';
import { regionShares } from '#lib/domain/countrysplit.ts';
import { usesHoldingRegions } from '#lib/domain/lookthrough.ts';
import { dataset } from '#lib/server/dataset.ts';
import { allSnapshots, market, marketInfo, sourcedFigures } from '#lib/server/market/index.ts';

export async function load() {
	const { companies, fx, world, sources, countryFigures, capacity, funds } = dataset;
	const cite = (id: string) => sourceById(sources, id) ?? null;
	const num = (id: string) => sourceNumber(sources, id) ?? [];
	const population = world.population ?? null;
	const snapshots = await allSnapshots();
	// Each company's figure by region, from its report's split by country (sourced whatever the provider), and the
	// sources each holding's regions come from: the split's sources, a fund issuer's country weights, or the splits of a fund's holdings.
	const shares: Record<string, NonNullable<ReturnType<typeof regionShares>>> = {};
	const regionRefs: Record<string, number[]> = {};
	for (const c of companies) {
		if (c.group === 'fund') continue;
		const s = regionShares(c.group, countryFigures[c.ticker] ?? [], capacity[c.ticker] ?? {});
		if (!s) continue;
		shares[c.ticker] = s;
		regionRefs[c.ticker] = [...new Set((countryFigures[c.ticker] ?? []).map((r) => r.sourceId))].flatMap(num);
	}
	for (const c of companies.filter((x) => x.group === 'fund')) {
		const look = snapshots[c.ticker]?.fund ?? sourcedFigures[c.ticker]?.fund;
		const own = marketInfo.capacityMock || !funds[c.ticker] ? [] : [num(funds[c.ticker].sourceId)].flat();
		const parts = look && usesHoldingRegions(c, look) ? look.holdings.flatMap((h) => regionRefs[h.ticker] ?? []) : [];
		regionRefs[c.ticker] = [...new Set([...own, ...parts])];
	}
	return {
		companies,
		snapshots,
		// Listings the market data provider cannot give data for, so the page can say why they add no watts.
		uncovered: companies.filter((c) => !market.covers(c)).map((c) => c.ticker),
		regionShares: shares,
		// Bases of the sourced figures, so holding lines can tag them; mock figures have none.
		basis: marketInfo.capacityMock ? {} : figureBases(capacity),
		// So a fund's area mix and regions show without market data for the fund, and an unknown pipeline or storage sum
		// does not read as zero.
		sourced: sourcedFigures,
		regionRefs,
		fx,
		target: world.target,
		population,
		sources: {
			target: cite(world.target.sourceId),
			population: population && cite(population.sourceId),
			fx: cite(fx.sourceId),
			companies: cite(companies[0]?.sourceId ?? '')
		},
		market: marketInfo,
		marketN: marketSourceNumber(sources)
	};
}
