import { error } from '@sveltejs/kit';
import { histogram, standing, type PublicRankingEntry, type Standing } from '#lib/domain/ranking.ts';
import { dataset } from '#lib/server/dataset.ts';
import { accountSettings, type AccountSettings } from '#lib/server/account.ts';
import { accountsEnabled } from '#lib/server/db/index.ts';
import { logError } from '#lib/server/errorlog.ts';
import { marketInfo, sourcedCapacity } from '#lib/server/market/index.ts';
import { publicRanking } from '#lib/server/ranking.ts';

export interface Viewer {
	isPublic: boolean;
	/** The viewer's own public entry, if they are public with a saved portfolio. */
	entry: PublicRankingEntry | null;
	/** The viewer's rank, ties and share of lower values, if they are ranked. */
	standing: Standing | null;
}

export async function load({ locals }) {
	const mock = marketInfo.mock;
	// The ranking measure comes from the company list and the market data provider.
	// The measure also uses each company's sourced capacity and the funds' holdings files.
	const capacityIds = marketInfo.capacityMock ? [] : dataset.companies.flatMap((c) => sourcedCapacity(c).capacitySourceIds);
	const cite = { sources: dataset.sources, sourceIds: [...new Set([...dataset.companies.map((c) => c.sourceId), ...capacityIds])], marketInfo };
	if (!accountsEnabled) return { enabled: false, mock, top: [], count: 0, hist: histogram([]), viewer: null, ...cite };

	// Only the top ten, the viewer's own entry and bin counts go to the page.
	let entries: Awaited<ReturnType<typeof publicRanking>>;
	let settings: AccountSettings | null = null;
	try {
		entries = await publicRanking();
		if (locals.user) settings = await accountSettings(locals.user.id);
	} catch (e) {
		logError('[ranking] unavailable', e);
		error(503, 'Ranking unavailable');
	}
	let viewer: Viewer | null = null;
	if (locals.user) {
		const handle = settings?.isPublic ? settings.handle : null;
		const i = handle ? entries.findIndex((e) => e.handle === handle) : -1;
		const entry = i >= 0 ? entries[i] : null;
		viewer = {
			isPublic: Boolean(settings?.isPublic),
			entry,
			standing: entry ? standing(entries.map((e) => e.wattsPer1000Eur), entry.wattsPer1000Eur) : null
		};
	}
	return {
		enabled: true,
		mock,
		top: entries.slice(0, 10),
		count: entries.length,
		hist: histogram(entries.map((e) => e.wattsPer1000Eur)),
		viewer,
		...cite
	};
}
