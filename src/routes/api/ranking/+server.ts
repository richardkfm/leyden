// The public ranking as JSON: only the allow-listed fields of PublicRankingEntry.
import { json } from '@sveltejs/kit';
import { accountsEnabled } from '#lib/server/db/index.ts';
import { logError } from '#lib/server/errorlog.ts';
import { publicRanking } from '#lib/server/ranking.ts';

export async function GET() {
	if (!accountsEnabled) return json({ error: 'Accounts are not set up on this server.' }, { status: 503 });
	try {
		return json({ entries: await publicRanking() }, { headers: { 'cache-control': 'no-store' } });
	} catch (e) {
		logError('[ranking] unavailable', e);
		return json({ error: 'Ranking unavailable.' }, { status: 503, headers: { 'cache-control': 'no-store' } });
	}
}
