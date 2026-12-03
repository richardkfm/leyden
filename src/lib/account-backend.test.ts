import { describe, expect, it } from 'vitest';
import { accountBackend, type AccountStatus } from './account-backend.ts';
import type { PortfolioBackend } from './portfolio-store.svelte.ts';
import { emptyPortfolio, type Portfolio } from './portfolio.ts';

const withHoldings = (amount: number): Portfolio => ({ ...emptyPortfolio(), holdings: [{ ticker: 'NEE', amount }] });

function setup(getBody: unknown, getStatus = 200) {
	const puts: Portfolio[] = [];
	const statuses: AccountStatus['kind'][] = [];
	const fetchFn = (async (_url: string, init?: RequestInit) => {
		if (init?.method === 'PUT') {
			puts.push(JSON.parse(String(init.body)));
			return new Response(JSON.stringify({ updatedAt: '2026-12-03T00:00:00Z' }), { status: 200 });
		}
		return new Response(JSON.stringify(getBody), { status: getStatus });
	}) as typeof fetch;
	const local = withHoldings(7);
	const fallback: PortfolioBackend = { load: async () => ({ portfolio: local, dropped: 0, unreadable: false }), save: async () => {} };
	let fire: (() => void) | null = null;
	const backend = accountBackend({
		onStatus: (s) => statuses.push(s.kind),
		fallback,
		fetchFn,
		timers: { set: (fn) => (fire = fn), clear: () => (fire = null) }
	});
	return { backend, puts, statuses, local, tick: () => fire?.() };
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

	it('never overwrites an account it could not read', async () => {
		const t = setup({}, 503);
		await t.backend.load();
		await t.backend.save(withHoldings(1));
		await t.backend.flush();
		expect(t.puts).toEqual([]);
		expect(t.statuses.at(-1)).toBe('error');
	});
});
