import { error } from '@sveltejs/kit';
import { histogram, standing, type PublicRankingEntry, type Standing } from '#lib/domain/ranking.ts';
import { dataset } from '#lib/server/dataset.ts';
import { accountSettings, loadPortfolio } from '#lib/server/account.ts';
import { accountsEnabled } from '#lib/server/db/index.ts';
import { logError } from '#lib/server/errorlog.ts';
import { allSnapshots, marketInfo, sourcedCapacity } from '#lib/server/market/index.ts';
import { publicRanking, rankingLookThrough } from '#lib/server/ranking.ts';

export interface Viewer {
	isPublic: boolean;
	/** The viewer's own public entry, if they are public with a saved portfolio. */
	entry: PublicRankingEntry | null;
	/** The viewer's rank, ties and share of lower values, if they are ranked. */
	standing: Standing | null;
	/**
	 * Share of the viewer's own portfolio, 0..1, that has no market value, so it adds no watts but counts in the
	 * euros. Only for a ranked viewer; a share, never an amount.
	 */
	noMarketValue: number | null;
}

/** Share of the user's saved portfolio that has no market value, measured as the ranking measures it. */
async function noValueShare(userId: string): Promise<number | null> {
	const stored = await loadPortfolio(userId);
	if (typeof stored === 'string') return null;
	const lt = rankingLookThrough(stored.portfolio, await allSnapshots());
	return lt.total > 0 ? lt.noMarketValue.amount / lt.total : null;
}

export async function load({ locals }) {
	// The ranking measure comes from the company list and the market data provider.
	// The measure also uses each company's sourced capacity and the funds' holdings files.
	const capacityIds = marketInfo.capacityMock ? [] : dataset.companies.flatMap((c) => sourcedCapacity(c).capacitySourceIds);
	const cite = { sources: dataset.sources, sourceIds: [...new Set([...dataset.companies.map((c) => c.sourceId), ...capacityIds])], marketInfo };
	if (!accountsEnabled) return { enabled: false, top: [], count: 0, hist: histogram([]), viewer: null, ...cite };

	// Only the top ten, the viewer's own entry and bin counts go to the page.
	let entries: Awaited<ReturnType<typeof publicRanking>>;
	let viewer: Viewer | null = null;
	try {
		entries = await publicRanking();
		if (locals.user) {
			const settings = await accountSettings(locals.user.id);
			const handle = settings?.isPublic ? settings.handle : null;
			const i = handle ? entries.findIndex((e) => e.handle === handle) : -1;
			const entry = i >= 0 ? entries[i] : null;
			viewer = {
				isPublic: Boolean(settings?.isPublic),
				entry,
				standing: entry ? standing(entries.map((e) => e.wattsPer1000Eur), entry.wattsPer1000Eur) : null,
				noMarketValue: entry ? await noValueShare(locals.user.id) : null
			};
		}
	} catch (e) {
		logError('[ranking] unavailable', e);
		error(503, 'Ranking unavailable');
	}
	return {
		enabled: true,
		top: entries.slice(0, 10),
		count: entries.length,
		hist: histogram(entries.map((e) => e.wattsPer1000Eur)),
		viewer,
		...cite
	};
}
