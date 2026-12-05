import { error, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { activeCountries, RANGES } from '#lib/domain/companies.ts';
import { countrySplits } from '#lib/domain/countrysplit.ts';
import { dataset } from '#lib/server/dataset.ts';
import { AlphaVantageProvider, symbolFor } from '#lib/server/market/alphavantage.ts';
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
	const byTicker = Object.fromEntries(dataset.companies.map((c) => [c.ticker, c]));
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
		splits: countrySplits(dataset.countryFigures[company.ticker] ?? [], dataset.capacity[company.ticker] ?? {}),
		capacity,
		figures,
		// False when the provider does not cover the company's exchange at all, so no price will ever arrive.
		covered: !(market instanceof AlphaVantageProvider) || symbolFor(company) !== null,
		holdingValues,
		holdings: (capacity?.fund?.holdings ?? []).map((h) => ({ ...h, name: byTicker[h.ticker]?.name ?? h.ticker, listed: !!byTicker[h.ticker] })),
		sources: dataset.sources,
		marketInfo
	};
}
