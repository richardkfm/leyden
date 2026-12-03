import { describe, expect, it } from 'vitest';
import { accountBackend, type AccountStatus } from './account-backend.ts';
import type { PortfolioBackend } from './portfolio-store.svelte.ts';
import { emptyPortfolio, type Portfolio } from './portfolio.ts';

/** Loads as the store does when it shows the result: the backend records the version only then. */
async function shown(b: PortfolioBackend) {
	const r = await b.load();
	r.commit?.();
	return r;
}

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
		expect((await shown(t.backend)).portfolio?.holdings[0].amount).toBe(100);
		expect(t.statuses).toEqual(['account']);
	});

	it('falls back to the browser copy when the account has none, and says so', async () => {
		const t = setup({ portfolio: null });
		expect((await shown(t.backend)).portfolio).toBe(t.local);
		expect(t.statuses).toEqual(['from-browser']);
	});

	it('coalesces quick changes into one request with the latest portfolio', async () => {
		const t = setup({ portfolio: null });
		await shown(t.backend);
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
		await shown(t.backend);
		await t.backend.save(withHoldings(1));
		await t.backend.flush();
		await t.backend.save(withHoldings(2));
		await t.backend.flush();
		expect(t.bases).toEqual(['v0', 'v1']);
	});

	it('an empty account is written only if it is still empty', async () => {
		const t = setup({ portfolio: null });
		await shown(t.backend);
		await t.backend.save(withHoldings(1));
		await t.backend.flush();
		expect(t.bases).toEqual(['none']);
	});

	it('on a conflict it asks the page to reload and then reports it', async () => {
		const t = setup({ portfolio: withHoldings(5), updatedAt: 'v0' }, 200, 409);
		await shown(t.backend);
		await t.backend.save(withHoldings(1));
		await t.backend.flush();
		expect(t.reloads).toHaveLength(1);
		await shown(t.backend);
		expect(t.statuses.at(-1)).toBe('conflict');
	});

	it('sends a waiting change before reloading', async () => {
		const t = setup({ portfolio: withHoldings(5), updatedAt: 'v0' });
		await shown(t.backend);
		await t.backend.save(withHoldings(9));
		await shown(t.backend);
		expect(t.puts.map((p) => p.holdings[0].amount)).toEqual([9]);
		expect(t.gets()).toBe(2);
	});

	it('shows nothing rather than the browser copy when the account cannot be read', async () => {
		const t = setup({ error: 'x' }, 409);
		expect((await shown(t.backend)).portfolio).toBeNull();
		expect(t.statuses).toEqual(['error']);
	});

	it('never overwrites an account it could not read', async () => {
		const t = setup({}, 503);
		await shown(t.backend);
		await t.backend.save(withHoldings(1));
		await t.backend.flush();
		expect(t.puts).toEqual([]);
		expect(t.statuses.at(-1)).toBe('error');
	});
});

describe('accountBackend after an outage', () => {
	function server() {
		const state = { up: true, version: 'v0' as string, puts: [] as Portfolio[] };
		const fetchFn = (async (_url: string, init?: RequestInit) => {
			if (!state.up) throw new TypeError('offline');
			if (init?.method === 'PUT') {
				const base = (init.headers as Record<string, string>)['x-portfolio-base'];
				if (base !== undefined && base !== state.version) return new Response('{}', { status: 409 });
				state.puts.push(JSON.parse(String(init.body)));
				state.version = `v${state.puts.length}`;
				return new Response(JSON.stringify({ updatedAt: state.version }), { status: 200 });
			}
			return new Response(JSON.stringify({ portfolio: withHoldings(5), updatedAt: state.version }), { status: 200 });
		}) as typeof fetch;
		return { state, fetchFn };
	}
	const make = (fetchFn: typeof fetch, statuses: string[], reloads: number[]) => {
		const b = accountBackend({
			onStatus: (s) => statuses.push(s.kind === 'error' ? `error:${s.error}` : s.kind),
			fallback: { load: async () => ({ portfolio: null, dropped: 0, unreadable: false }), save: async () => {} },
			fetchFn,
			timers: { set: () => 0, clear: () => {} }
		});
		b.watch!(() => reloads.push(1));
		return b;
	};

	it('keeps what is shown when a reload fails, and saves again once the account is back unchanged', async () => {
		const { state, fetchFn } = server();
		const statuses: string[] = [], reloads: number[] = [];
		const b = make(fetchFn, statuses, reloads);
		await shown(b);
		state.up = false;
		expect((await shown(b)).keep).toBe(true);
		await b.save(withHoldings(7));
		await b.flush();
		expect(state.puts).toEqual([]);
		state.up = true;
		await b.flush();
		expect(state.puts.map((p) => p.holdings[0].amount)).toEqual([7]);
		expect(statuses.at(-1)).toBe('saved');
		expect(reloads).toEqual([]);
	});

	it('reloads instead of saving when the account changed during the outage', async () => {
		const { state, fetchFn } = server();
		const statuses: string[] = [], reloads: number[] = [];
		const b = make(fetchFn, statuses, reloads);
		await shown(b);
		state.up = false;
		await shown(b);
		state.up = true;
		state.version = 'changed-elsewhere';
		await b.save(withHoldings(7));
		await b.flush();
		expect(state.puts).toEqual([]);
		expect(reloads).toHaveLength(1);
	});

	it('a reload the page did not show leaves the version alone, so the next save is checked', async () => {
		const { state, fetchFn } = server();
		const statuses: string[] = [], reloads: number[] = [];
		const b = make(fetchFn, statuses, reloads);
		await shown(b);
		state.version = 'saved-by-another-tab';
		await b.load(); // the store skipped it: an edit came in meanwhile, so commit() was not called
		await b.save(withHoldings(7));
		await b.flush();
		expect(state.puts).toEqual([]);
		expect(reloads).toHaveLength(1);
	});

	it('saves after an outage run one at a time, with no false conflict', async () => {
		const { state, fetchFn } = server();
		const statuses: string[] = [], reloads: number[] = [];
		const b = make(fetchFn, statuses, reloads);
		await shown(b);
		state.up = false;
		await b.load();
		state.up = true;
		await b.save(withHoldings(1));
		const first = b.flush();
		await b.save(withHoldings(2));
		await Promise.all([first, b.flush()]);
		expect(reloads).toEqual([]);
		expect(state.puts.at(-1)?.holdings[0].amount).toBe(2);
	});

	it('an unreadable account stays blocked and says so', async () => {
		const statuses: string[] = [];
		const fetchFn = (async () => new Response('{"error":"x"}', { status: 409 })) as unknown as typeof fetch;
		const b = make(fetchFn, statuses, []);
		await shown(b);
		await b.save(withHoldings(1));
		expect(statuses).toEqual(['error:unreadable', 'error:unreadable']);
	});
});
