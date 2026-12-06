import { error, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { activeCountries, RANGES } from '#lib/domain/companies.ts';
import { groupMetrics } from '#lib/domain/capacity.ts';
import { countrySplits } from '#lib/domain/countrysplit.ts';
import { companyByTicker as byTicker, dataset } from '#lib/server/dataset.ts';
import { market, marketInfo, sourcedCapacity } from '#lib/server/market/index.ts';

export async function load({ params, url }) {
	const company = dataset.companies.find((c) => c.ticker === params.ticker);
	if (!company) {
		const other = dataset.companies.find((c) => c.ticker.toLowerCase() === params.ticker.toLowerCase());
		// resolve() may give a relative path during rendering; the Location header gets an absolute one.
		if (other) redirect(301, new URL(resolve('/companies/[ticker]', { ticker: other.ticker }), url).pathname);
		error(404, `No listed company or fund with the ticker ${params.ticker}`);
	}
	const longest = Math.max(...RANGES.map((r) => r.days));
	const [snapshot, history] = await Promise.all([market.snapshot(company), market.history(company, longest)]);
	// Sourced figures show even when the provider has no price for the listing; mock figures come with the snapshot.
	const capacity = snapshot ?? (marketInfo.capacityMock ? null : sourcedCapacity(company));
	const figures = marketInfo.capacityMock ? {} : (dataset.capacity[company.ticker] ?? {});
	// A fund's holdings count in look-through only with a market value, as on the portfolio page.
	const held = (capacity?.fund?.holdings ?? []).flatMap((h) => byTicker[h.ticker] ?? []);
	const holdingValues = Object.fromEntries(
		await Promise.all(held.map(async (c) => [c.ticker, { marketCapUsdBn: (await market.snapshot(c))?.marketCapUsdBn ?? null }] as const))
	);
	return {
		company,
		snapshot,
		history,
		countries: activeCountries(company).map((iso) => ({ iso, name: dataset.countries[iso]?.name ?? iso, hasData: !!dataset.countries[iso] })),
		// From data/ whatever the market provider: the report's split by country, read against the report's own total.
		// Only for figures the key figures show: a figure look-through does not count for this kind of company (a wind
		// maker's own wind farms) would be charted with nothing to say why.
		splits: countrySplits(dataset.countryFigures[company.ticker] ?? [], dataset.capacity[company.ticker] ?? {}).filter((sp) =>
			groupMetrics(company.group).includes(sp.metric)
		),
		capacity,
		figures,
		covered: market.covers(company),
		holdingValues,
		holdings: (capacity?.fund?.holdings ?? []).map((h) => ({ ...h, name: byTicker[h.ticker]?.name ?? h.ticker, listed: !!byTicker[h.ticker] })),
		sources: dataset.sources,
		marketInfo
	};
}
