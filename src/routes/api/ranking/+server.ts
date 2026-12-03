// The public ranking as JSON: only the allow-listed fields of PublicRankingEntry.
import { json } from '@sveltejs/kit';
import { accountsEnabled } from '#lib/server/db/index.ts';
import { publicRanking } from '#lib/server/ranking.ts';

export async function GET() {
	if (!accountsEnabled) return json({ error: 'Accounts are not set up on this server.' }, { status: 503 });
	return json({ entries: await publicRanking() }, { headers: { 'cache-control': 'no-store' } });
}
