import { describe, expect, it } from 'vitest';
import { accountBackend, type AccountStatus } from './account-backend.ts';
import type { PortfolioBackend } from './portfolio-store.svelte.ts';
import { emptyPortfolio, type Portfolio } from './portfolio.ts';

const withHoldings = (amount: number): Portfolio => ({ ...emptyPortfolio(), holdings: [{ ticker: 'NEE', amount }] });

function setup(getBody: unknown, getStatus = 200, putStatus = 200) {
	const puts: Portfolio[] = [];
	const bases: (string | null)[] = [];
	let gets = 0;
	const statuses: AccountStatus['kind'][] = [];
	const fetchFn = (async (_url: string, init?: RequestInit) => {
		if (init?.method === 'PUT') {
			puts.push(JSON.parse(String(init.body)));
			bases.push((init.headers as Record<string, string>)['x-portfolio-base'] ?? null);
			return new Response(JSON.stringify({ updatedAt: `v${puts.length}` }), { status: putStatus });
		}
		gets++;
		return new Response(JSON.stringify(getBody), { status: getStatus });
	}) as typeof fetch;
	const local = withHoldings(7);
	const fallback: PortfolioBackend = { load: async () => ({ portfolio: local, dropped: 0, unreadable: false }), save: async () => {} };
	let fire: (() => void) | null = null;
	const reloads: number[] = [];
	const backend = accountBackend({
		onStatus: (s) => statuses.push(s.kind),
		fallback,
		fetchFn,
		timers: { set: (fn) => (fire = fn), clear: () => (fire = null) }
	});
	backend.watch!(() => reloads.push(1));
	return { backend, puts, bases, statuses, local, reloads, gets: () => gets, tick: () => fire?.() };
}

describe('accountBackend', () => {
	it('loads the account copy when there is one', async () => {
		const t = setup({ portfolio: withHoldings(100), updatedAt: 'x' });
		expect((await t.backend.load()).portfolio?.holdings[0].amount).toBe(100);
		expect(t.statuses).toEqual(['account']);
	});

	it('falls back to the browser copy when the account has none, and says so', async () => {
		const t = setup({ portfolio: null });
		expect((await t.backend.load()).portfolio).toBe(t.local);
		expect(t.statuses).toEqual(['from-browser']);
	});

	it('coalesces quick changes into one request with the latest portfolio', async () => {
		const t = setup({ portfolio: null });
		await t.backend.load();
		await t.backend.save(withHoldings(1));
		await t.backend.save(withHoldings(2));
		await t.backend.save(withHoldings(3));
		expect(t.puts).toEqual([]);
		await t.backend.flush();
		expect(t.puts.map((p) => p.holdings[0].amount)).toEqual([3]);
		expect(t.statuses.slice(-2)).toEqual(['saving', 'saved']);
	});

	it('names the version each save is based on', async () => {
		const t = setup({ portfolio: withHoldings(5), updatedAt: 'v0' });
		await t.backend.load();
		await t.backend.save(withHoldings(1));
		await t.backend.flush();
		await t.backend.save(withHoldings(2));
		await t.backend.flush();
		expect(t.bases).toEqual(['v0', 'v1']);
	});

	it('an empty account is written only if it is still empty', async () => {
		const t = setup({ portfolio: null });
		await t.backend.load();
		await t.backend.save(withHoldings(1));
		await t.backend.flush();
		expect(t.bases).toEqual(['none']);
	});

	it('on a conflict it asks the page to reload and then reports it', async () => {
		const t = setup({ portfolio: withHoldings(5), updatedAt: 'v0' }, 200, 409);
		await t.backend.load();
		await t.backend.save(withHoldings(1));
		await t.backend.flush();
		expect(t.reloads).toHaveLength(1);
		await t.backend.load();
		expect(t.statuses.at(-1)).toBe('conflict');
	});

	it('sends a waiting change before reloading', async () => {
		const t = setup({ portfolio: withHoldings(5), updatedAt: 'v0' });
		await t.backend.load();
		await t.backend.save(withHoldings(9));
		await t.backend.load();
		expect(t.puts.map((p) => p.holdings[0].amount)).toEqual([9]);
		expect(t.gets()).toBe(2);
	});

	it('shows nothing rather than the browser copy when the account cannot be read', async () => {
		const t = setup({ error: 'x' }, 409);
		expect((await t.backend.load()).portfolio).toBeNull();
		expect(t.statuses).toEqual(['error']);
	});

	it('never overwrites an account it could not read', async () => {
		const t = setup({}, 503);
		await t.backend.load();
		await t.backend.save(withHoldings(1));
		await t.backend.flush();
		expect(t.puts).toEqual([]);
		expect(t.statuses.at(-1)).toBe('error');
	});
});
