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
		[500, 'failed'],
		[409, 'conflict']
	])('maps status %d to %s', async (status, error) => {
		expect(await saveToAccount(p, undefined, fakeFetch(status, {}))).toEqual({ ok: false, error });
	});

	it('PUTs JSON', async () => {
		const seen: RequestInit[] = [];
		const r = await saveToAccount(p, '2026-12-03T00:00:00.000Z', fakeFetch(200, { ok: true, updatedAt: 'now' }, seen));
		expect(r).toEqual({ ok: true, value: { updatedAt: 'now' } });
		expect(seen[0].method).toBe('PUT');
		expect(JSON.parse(String(seen[0].body))).toEqual(p);
		expect((seen[0].headers as Record<string, string>)['x-portfolio-base']).toBe('2026-12-03T00:00:00.000Z');
	});

	it('sends "none" as the base when nothing was saved, and no base when none is given', async () => {
		const seen: RequestInit[] = [];
		await saveToAccount(p, null, fakeFetch(200, { updatedAt: 'now' }, seen));
		await saveToAccount(p, undefined, fakeFetch(200, { updatedAt: 'now' }, seen));
		expect((seen[0].headers as Record<string, string>)['x-portfolio-base']).toBe('none');
		expect((seen[1].headers as Record<string, string>)['x-portfolio-base']).toBeUndefined();
	});

	it('does not read an unreadable account or a non-JSON reply as "nothing saved"', async () => {
		expect(await loadFromAccount(fakeFetch(409, { error: 'x' }))).toEqual({ ok: false, error: 'unreadable' });
		const html = (async () => new Response('<html>proxy</html>', { status: 200 })) as unknown as typeof fetch;
		expect(await loadFromAccount(html)).toEqual({ ok: false, error: 'invalid' });
	});

	it('does not send an invalid portfolio', async () => {
		const seen: RequestInit[] = [];
		const bad = { ...p, holdings: [{ ticker: 'NEE', amount: -1 }] };
		expect(await saveToAccount(bad, undefined, fakeFetch(200, {}, seen))).toEqual({ ok: false, error: 'invalid' });
		expect(seen).toHaveLength(0);
	});
});
