import { describe, expect, it } from 'vitest';
import { emptyPortfolio } from './portfolio.ts';
import { loadFromAccount, saveToAccount } from './portfolio-sync.ts';

function fakeFetch(status: number, body: unknown, seen: RequestInit[] = []): typeof fetch {
	return (async (_url: string, init?: RequestInit) => {
		seen.push(init ?? {});
		return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
	}) as typeof fetch;
}

describe('portfolio sync', () => {
	const p = { ...emptyPortfolio(), holdings: [{ ticker: 'NEE', amount: 500 }] };

	it('loads and validates a saved portfolio', async () => {
		const r = await loadFromAccount(fakeFetch(200, { portfolio: p, updatedAt: '2026-12-03T00:00:00.000Z' }));
		expect(r).toEqual({ ok: true, value: { portfolio: p, updatedAt: '2026-12-03T00:00:00.000Z' } });
	});

	it('returns null when nothing is saved', async () => {
		expect(await loadFromAccount(fakeFetch(200, { portfolio: null, updatedAt: null }))).toEqual({ ok: true, value: null });
	});

	it('rejects a malformed response', async () => {
		const r = await loadFromAccount(fakeFetch(200, { portfolio: { currency: 'GBP' }, updatedAt: 'x' }));
		expect(r).toEqual({ ok: false, error: 'invalid' });
	});

	it.each([
		[401, 'signed-out'],
		[503, 'unavailable'],
		[413, 'invalid'],
		[500, 'failed']
	])('maps status %d to %s', async (status, error) => {
		expect(await saveToAccount(p, fakeFetch(status, {}))).toEqual({ ok: false, error });
	});

	it('PUTs JSON', async () => {
		const seen: RequestInit[] = [];
		const r = await saveToAccount(p, fakeFetch(200, { ok: true, updatedAt: 'now' }, seen));
		expect(r).toEqual({ ok: true, value: { updatedAt: 'now' } });
		expect(seen[0].method).toBe('PUT');
		expect(JSON.parse(String(seen[0].body))).toEqual(p);
	});

	it('does not send an invalid portfolio', async () => {
		const seen: RequestInit[] = [];
		const bad = { ...p, holdings: [{ ticker: 'NEE', amount: -1 }] };
		expect(await saveToAccount(bad, fakeFetch(200, {}, seen))).toEqual({ ok: false, error: 'invalid' });
		expect(seen).toHaveLength(0);
	});
});
