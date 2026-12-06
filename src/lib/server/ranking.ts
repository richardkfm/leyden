// Computes the public ranking from saved portfolios of public accounts.
import { eq } from 'drizzle-orm';
import { figureBases } from '#lib/domain/capacity.ts';
import { lookThrough } from '#lib/domain/lookthrough.ts';
import { sortRanking, toPublicEntry, type PublicRankingEntry } from '#lib/domain/ranking.ts';
import { parsePortfolio } from '#lib/portfolio.ts';
import { dataset } from '#lib/server/dataset.ts';
import { db } from '#lib/server/db/index.ts';
import { portfolios, users } from '#lib/server/db/schema.ts';
import { allSnapshots, marketInfo } from '#lib/server/market/index.ts';
import { ttlCache } from '#lib/server/ttlcache.ts';

const companies = Object.fromEntries(dataset.companies.map((c) => [c.ticker, c]));
// Consolidated owned capacity is left out of the ranking, as everywhere else; mock figures state no basis.
const basis = marketInfo.capacityMock ? {} : figureBases(dataset.capacity);

async function computeRanking(): Promise<PublicRankingEntry[]> {
	const d = await db();
	const rows = await d
		.select({ handle: users.handle, showMix: users.showMix, data: portfolios.data })
		.from(users)
		.innerJoin(portfolios, eq(portfolios.userId, users.id))
		.where(eq(users.isPublic, true));
	const snaps = await allSnapshots();
	const entries: PublicRankingEntry[] = [];
	for (const r of rows) {
		const p = parsePortfolio(r.data);
		if (!p) continue;
		const lt = lookThrough(p.holdings, p.currency, companies, snaps, dataset.fx.perEur, { basis });
		if (!(lt.total > 0)) continue;
		entries.push(toPublicEntry(r, lt));
	}
	return sortRanking(entries);
}

// Recomputed at most once a minute, and right after any change to what it shows.
const cache = ttlCache(60_000, computeRanking);

/** Public accounts with a saved, non-empty portfolio, best first. Shared: do not mutate. */
export function publicRanking(): Promise<readonly PublicRankingEntry[]> {
	return cache.get();
}

/** Call after a change to a portfolio, a handle or visibility. */
export function invalidateRanking(): void {
	cache.clear();
}
