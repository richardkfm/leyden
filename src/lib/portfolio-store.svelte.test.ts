import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEMO_HOLDINGS } from './demo.ts';
import { parseCsvObjects } from './domain/csv.ts';
import { STARTING_TARGETS, stepTarget } from './domain/targetmix.ts';
import { BACKUP_KEY, emptyPortfolio, STORAGE_KEY, type Portfolio } from './portfolio.ts';
import { createPortfolioStore, localBackend, StaleError, type PortfolioBackend } from './portfolio-store.svelte.ts';

function memoryStorage(init: Record<string, string> = {}): Storage {
	const m = new Map(Object.entries(init));
	return {
		get length() {
			return m.size;
		},
		clear: () => m.clear(),
		getItem: (k) => m.get(k) ?? null,
		key: (i) => [...m.keys()][i] ?? null,
		removeItem: (k) => void m.delete(k),
		setItem: (k, v) => void m.set(k, String(v))
	};
}

const settle = () => new Promise((r) => setTimeout(r, 0));
const loaded = (portfolio: Portfolio | null) => ({ portfolio, dropped: 0, unreadable: false });
const storageEvent = (key: string | null) => Object.assign(new Event('storage'), { key });

describe('localBackend', () => {
	it('round-trips a portfolio under the storage key', async () => {
		const s = memoryStorage();
		const b = localBackend(() => s);
		const p: Portfolio = { ...emptyPortfolio(), holdings: [{ ticker: 'NEE', amount: 10 }] };
		await b.load();
		await b.save(p);
		expect(JSON.parse(s.getItem(STORAGE_KEY)!)).toEqual(p);
		expect(await b.load()).toEqual(loaded(p));
	});
	it('reports stored data with no readable portfolio, and backs it up', async () => {
		for (const raw of ['{oops', '[1,2]', '"text"']) {
			const s = memoryStorage({ [STORAGE_KEY]: raw });
			expect(await localBackend(() => s).load()).toEqual({ portfolio: null, dropped: 0, unreadable: true });
			expect(s.getItem(BACKUP_KEY)).toBe(raw);
		}
	});
	it('keeps the valid holdings when one is bad, and backs up the original', async () => {
		const raw = JSON.stringify({
			currency: 'USD',
			holdings: [{ ticker: 'NEE', amount: 10 }, { ticker: 'VWS', amount: 'lots' }, { ticker: 'ICLN', amount: 5 }],
			targets: { sol: 30, win: 2.5 }
		});
		const s = memoryStorage({ [STORAGE_KEY]: raw });
		const r = await localBackend(() => s).load();
		expect(r.dropped).toBe(1);
		expect(r.portfolio).toEqual({
			v: 2,
			currency: 'USD',
			holdings: [{ ticker: 'NEE', amount: 10 }, { ticker: 'ICLN', amount: 5 }],
			targets: { ...STARTING_TARGETS, sol: 30 }
		});
		expect(s.getItem(BACKUP_KEY)).toBe(raw);
	});
	it('makes no backup when everything could be read', async () => {
		const s = memoryStorage({ [STORAGE_KEY]: JSON.stringify(emptyPortfolio()) });
		await localBackend(() => s).load();
		expect(s.getItem(BACKUP_KEY)).toBeNull();
	});
	it('refuses to overwrite what another tab stored since the last load', async () => {
		const s = memoryStorage();
		const b = localBackend(() => s);
		await b.load();
		s.setItem(STORAGE_KEY, JSON.stringify({ ...emptyPortfolio(), currency: 'USD' }));
		await expect(b.save(emptyPortfolio())).rejects.toBeInstanceOf(StaleError);
		expect(JSON.parse(s.getItem(STORAGE_KEY)!).currency).toBe('USD');
		await b.load();
		await b.save(emptyPortfolio());
		expect(JSON.parse(s.getItem(STORAGE_KEY)!).currency).toBe('EUR');
	});
	it('watches storage events for its key only', () => {
		const target = new EventTarget();
		let calls = 0;
		const stop = localBackend(() => memoryStorage(), () => target).watch!(() => calls++);
		target.dispatchEvent(storageEvent(STORAGE_KEY));
		target.dispatchEvent(storageEvent('something-else'));
		target.dispatchEvent(storageEvent(null));
		expect(calls).toBe(2);
		stop();
		target.dispatchEvent(storageEvent(STORAGE_KEY));
		expect(calls).toBe(2);
	});
});

describe('createPortfolioStore', () => {
	it('starts empty, loads, and saves every update', async () => {
		const saves: Portfolio[] = [];
		const backend: PortfolioBackend = {
			load: async () => loaded({ ...emptyPortfolio(), currency: 'USD' }),
			save: async (p) => void saves.push(p)
		};
		const store = createPortfolioStore(backend);
		expect(store.ready).toBe(false);
		expect(store.portfolio.holdings).toEqual([]);
		await store.load();
		expect(store.ready).toBe(true);
		expect(store.portfolio.currency).toBe('USD');
		store.update((p) => ({ ...p, holdings: [{ ticker: 'VWS', amount: 5 }] }));
		await settle();
		expect(saves).toEqual([{ ...emptyPortfolio(), currency: 'USD', holdings: [{ ticker: 'VWS', amount: 5 }] }]);
	});
	it('keeps targets stepped to 25/20/20/15/20, the old default of earlier versions', async () => {
		const store = createPortfolioStore({ load: async () => loaded(emptyPortfolio()), save: async () => {} });
		await store.load();
		store.update((p) => ({ ...p, targets: stepTarget(p.targets, 'sol', 1) }));
		store.update((p) => ({ ...p, targets: stepTarget(p.targets, 'grid', -1) }));
		expect(store.portfolio.targets).toEqual({ sol: 25, win: 20, sto: 20, grid: 15, own: 20 });
	});
	it('a reload that finishes after an edit does not put back the copy without it', async () => {
		let onChange = () => {};
		let release: (v: ReturnType<typeof loaded>) => void = () => {};
		let calls = 0;
		const backend: PortfolioBackend = {
			load: () => (calls++ === 0 ? Promise.resolve(loaded(emptyPortfolio())) : new Promise((r) => (release = r))),
			save: async () => {},
			watch: (f) => ((onChange = f), () => {})
		};
		const store = createPortfolioStore(backend);
		await store.load();
		onChange();
		await settle();
		store.update((p) => ({ ...p, holdings: [{ ticker: 'VWS', amount: 5000 }] }));
		release(loaded(emptyPortfolio()));
		await settle();
		await settle();
		expect(store.portfolio.holdings).toEqual([{ ticker: 'VWS', amount: 5000 }]);
	});
	it('refuses updates the portfolio format rejects', async () => {
		const store = createPortfolioStore({ load: async () => loaded(null), save: async () => {} });
		await store.load();
		store.update((p) => ({ ...p, holdings: [{ ticker: '<b>', amount: 1 }] }));
		expect(store.portfolio.holdings).toEqual([]);
	});
	it('reports a failed save', async () => {
		const store = createPortfolioStore({ load: async () => loaded(null), save: async () => Promise.reject(new Error('full')) });
		await store.load();
		store.update((p) => ({ ...p, currency: 'USD' }));
		await settle();
		expect(store.saved).toBe(false);
		expect(store.portfolio.currency).toBe('USD');
	});
	it('says how many holdings could not be read', async () => {
		const withDropped = async (dropped: number) => {
			const store = createPortfolioStore({ load: async () => ({ portfolio: emptyPortfolio(), dropped, unreadable: false }), save: async () => {} });
			await store.load();
			return store.notice;
		};
		expect(await withDropped(0)).toBeNull();
		expect(await withDropped(1)).toBe('1 holding could not be read and was left out.');
		expect(await withDropped(3)).toBe('3 holdings could not be read and were left out.');
	});
	it('follows another tab and never overwrites its newer data', async () => {
		const s = memoryStorage();
		const target = new EventTarget();
		const a = createPortfolioStore(localBackend(() => s, () => target));
		const b = createPortfolioStore(localBackend(() => s, () => new EventTarget()));
		await a.load();
		await b.load();
		b.update((p) => ({ ...p, holdings: [{ ticker: 'NEE', amount: 10 }] }));
		await settle();
		target.dispatchEvent(storageEvent(STORAGE_KEY));
		await settle();
		expect(a.portfolio.holdings).toEqual([{ ticker: 'NEE', amount: 10 }]);

		// b never hears of a's next change, so its own next save is refused and it shows a's data instead.
		a.update((p) => ({ ...p, holdings: [...p.holdings, { ticker: 'VWS', amount: 5 }] }));
		await settle();
		b.update((p) => ({ ...p, holdings: [] }));
		await settle();
		await settle();
		expect(JSON.parse(s.getItem(STORAGE_KEY)!).holdings).toHaveLength(2);
		expect(b.portfolio.holdings).toHaveLength(2);
		expect(b.notice).toMatch(/changed in another tab/);
		a.destroy();
	});
});

describe('demo portfolio', () => {
	it('uses tickers from data/companies.csv plus one holding outside the transition', () => {
		const tickers = new Set(parseCsvObjects(readFileSync('data/companies.csv', 'utf8')).map((r) => r.ticker));
		const others = DEMO_HOLDINGS.filter((h) => !tickers.has(h.ticker));
		expect(others).toHaveLength(1);
		expect(others[0].ticker).toBe('OTHER');
	});
});
