import { MARKET_PROVIDER } from '$app/env/private';
import { dataset } from '#lib/server/dataset.ts';
import type { CompanySnapshot, MarketInfo } from '#lib/market.ts';
import { MockProvider } from './mock.ts';
import type { MarketDataProvider } from './provider.ts';

function create(): MarketDataProvider {
	const name = MARKET_PROVIDER;
	if (name === 'mock') return new MockProvider(dataset.fx.date);
	throw new Error(`Unknown MARKET_PROVIDER "${name}". Available: mock`);
}

export const market = create();

export const marketInfo: MarketInfo = { provider: market.name, mock: market.mock };

/** Snapshots of every listed company and fund, by ticker. Public market data only. */
export async function allSnapshots(): Promise<Record<string, CompanySnapshot>> {
	const list = await Promise.all(dataset.companies.map((c) => market.snapshot(c)));
	return Object.fromEntries(list.map((s) => [s.ticker, s]));
}
