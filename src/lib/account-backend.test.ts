import { describe, expect, it } from 'vitest';
import { accountBackend, browserCopyToOffer, DECLINED_KEY, type AccountBackendOptions, type AccountStatus, type BrowserCopy } from './account-backend.ts';
import type { PortfolioBackend } from './portfolio-store.svelte.ts';
import { emptyPortfolio, type Portfolio } from './portfolio.ts';

/** Loads as the store does when it shows the result: the backend records the version only then. */
async function shown(b: PortfolioBackend) {
	const r = await b.load();
	r.commit?.();
	return r;
}

const withHoldings = (amount: number): Portfolio => ({ ...emptyPortfolio(), holdings: [{ ticker: 'NEE', amount }] });

function memoryStorage(): Storage {
	const m = new Map<string, string>();
	return {
		getItem: (k: string) => m.get(k) ?? null,
		setItem: (k: string, v: string) => void m.set(k, v),
		removeItem: (k: string) => void m.delete(k),
		clear: () => m.clear(),
		key: () => null,
		get length() {
			return m.size;
		}
	};
}

function setup(getBody: unknown, getStatus = 200, putStatus = 200, extra: Partial<AccountBackendOptions> = {}) {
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
	const browser = { copy: withHoldings(7) };
	const fallback: PortfolioBackend = { load: async () => ({ portfolio: browser.copy, dropped: 0, unreadable: false }), save: async () => {} };
	let fire: (() => void) | null = null;
	const reloads: number[] = [];
	const offers: (BrowserCopy | null)[] = [];
	const storage = memoryStorage();
	const backend = accountBackend({
		onStatus: (s) => statuses.push(s.kind),
		fallback,
		fetchFn,
		storage: () => storage,
		timers: { set: (fn) => (fire = fn), clear: () => (fire = null) },
		...extra
	});
	backend.watch!(() => reloads.push(1));
	backend.offers((c) => offers.push(c));
	return { backend, puts, bases, statuses, browser, reloads, offers, storage, gets: () => gets, tick: () => fire?.() };
}

describe('accountBackend', () => {
	it('loads the account copy when there is one', async () => {
		const t = setup({ portfolio: withHoldings(100), updatedAt: 'x' });
		expect((await shown(t.backend)).portfolio?.holdings[0].amount).toBe(100);
		expect(t.statuses).toEqual(['account']);
	});

	it('shows an empty portfolio, not the browser copy, when the account has none, and offers the copy', async () => {
		const t = setup({ portfolio: null });
		expect((await shown(t.backend)).portfolio).toBeNull();
		expect(t.statuses).toEqual(['account']);
		expect(t.offers.at(-1)).toEqual({ portfolio: t.browser.copy, accountHoldings: null });
	});

	it('never saves the browser copy on the next change: only the change itself is sent', async () => {
		const t = setup({ portfolio: null });
		await shown(t.backend);
		await t.backend.save(withHoldings(1));
		await t.backend.flush();
		expect(t.puts.map((p) => p.holdings[0].amount)).toEqual([1]);
	});

	it('offers a browser copy that differs from the account, and says how many holdings it would replace', async () => {
		const t = setup({ portfolio: withHoldings(100), updatedAt: 'v0' });
		await shown(t.backend);
		expect(t.offers.at(-1)).toEqual({ portfolio: t.browser.copy, accountHoldings: 1 });
		await t.backend.save({ ...withHoldings(100), holdings: [{ ticker: 'NEE', amount: 1 }, { ticker: 'VWS', amount: 2 }] });
		await t.backend.flush();
		expect(t.offers.at(-1)?.accountHoldings).toBe(2);
	});

	it('uses the browser copy only when asked: after the waiting change, based on the latest version, then reloads', async () => {
		const t = setup({ portfolio: withHoldings(100), updatedAt: 'v0' });
		await shown(t.backend);
		await t.backend.save(withHoldings(1));
		expect(await t.backend.useBrowserCopy()).toBe('saved');
		expect(t.puts.map((p) => p.holdings[0].amount)).toEqual([1, 7]);
		expect(t.bases).toEqual(['v0', 'v1']);
		expect(t.reloads).toHaveLength(1);
		expect(t.offers.at(-1)).toBeNull();
	});

	it('a replacement refused because the account changed elsewhere reloads instead', async () => {
		const t = setup({ portfolio: withHoldings(100), updatedAt: 'v0' }, 200, 409);
		await shown(t.backend);
		expect(await t.backend.useBrowserCopy()).toBe('conflict');
		expect(t.reloads).toHaveLength(1);
	});

	it('a declined copy is not offered again until it changes', async () => {
		const t = setup({ portfolio: withHoldings(100), updatedAt: 'v0' });
		await shown(t.backend);
		t.backend.declineBrowserCopy();
		expect(t.offers.at(-1)).toBeNull();
		expect(t.storage.getItem(DECLINED_KEY)).toBe(JSON.stringify(t.browser.copy));
		await shown(t.backend);
		expect(t.offers.at(-1)).toBeNull();
		t.browser.copy = withHoldings(8);
		await shown(t.backend);
		expect(t.offers.at(-1)?.portfolio).toEqual(withHoldings(8));
		expect(await t.backend.useBrowserCopy()).toBe('saved');
	});

	it('on the account page a declined copy is still offered', async () => {
		const t = setup({ portfolio: withHoldings(100), updatedAt: 'v0' }, 200, 200, { ignoreDeclined: true });
		t.storage.setItem(DECLINED_KEY, JSON.stringify(t.browser.copy));
		await shown(t.backend);
		expect(t.offers.at(-1)?.portfolio).toEqual(t.browser.copy);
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

	it('shows nothing rather than the browser copy when the account cannot be read, and offers nothing', async () => {
		const t = setup({ error: 'x' }, 409);
		expect((await shown(t.backend)).portfolio).toBeNull();
		expect(t.statuses).toEqual(['error']);
		expect(t.offers.at(-1)).toBeNull();
		expect(await t.backend.useBrowserCopy()).toBe('failed');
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

describe('browserCopyToOffer', () => {
	const a = withHoldings(1), b = withHoldings(2);
	it('offers a browser copy with holdings that differs from the account', () => {
		expect(browserCopyToOffer(b, a, null)).toEqual({ portfolio: b, accountHoldings: 1 });
		expect(browserCopyToOffer(b, null, null)).toEqual({ portfolio: b, accountHoldings: null });
	});
	it('offers nothing for no copy, an empty one, the same one or a declined one', () => {
		expect(browserCopyToOffer(null, a, null)).toBeNull();
		expect(browserCopyToOffer(emptyPortfolio(), a, null)).toBeNull();
		expect(browserCopyToOffer(a, structuredClone(a), null)).toBeNull();
		expect(browserCopyToOffer(b, a, JSON.stringify(b))).toBeNull();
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
			storage: memoryStorage,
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
