// The public ranking as JSON: only the allow-listed fields of PublicRankingEntry.
import { json } from '@sveltejs/kit';
import { accountsEnabled } from '#lib/server/db/index.ts';
import { logError } from '#lib/server/errorlog.ts';
import { NO_STORE, refuse } from '#lib/server/http.ts';
import { publicRanking } from '#lib/server/ranking.ts';
import { NOT_SET_UP } from '#lib/site.ts';

export async function GET() {
	if (!accountsEnabled) return refuse(503, NOT_SET_UP);
	try {
		return json({ entries: await publicRanking() }, { headers: NO_STORE });
	} catch (e) {
		logError('[ranking] unavailable', e);
		return refuse(503, 'Ranking unavailable.');
	}
}
