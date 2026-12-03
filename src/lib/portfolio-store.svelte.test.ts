import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEMO_HOLDINGS } from './demo.ts';
import { parseCsvObjects } from './domain/csv.ts';
import { emptyPortfolio, STORAGE_KEY, type Portfolio } from './portfolio.ts';
import { createPortfolioStore, localBackend, type PortfolioBackend } from './portfolio-store.svelte.ts';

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

describe('localBackend', () => {
	it('round-trips a portfolio under the storage key', async () => {
		const s = memoryStorage();
		const b = localBackend(() => s);
		const p: Portfolio = { ...emptyPortfolio(), holdings: [{ ticker: 'NEE', amount: 10 }] };
		await b.save(p);
		expect(JSON.parse(s.getItem(STORAGE_KEY)!)).toEqual(p);
		expect(await b.load()).toEqual(p);
	});
	it('ignores stored data that is not JSON or not a valid portfolio', async () => {
		expect(await localBackend(() => memoryStorage({ [STORAGE_KEY]: '{oops' })).load()).toBeNull();
		expect(await localBackend(() => memoryStorage({ [STORAGE_KEY]: '{"currency":"GBP","holdings":[]}' })).load()).toBeNull();
	});
});

describe('createPortfolioStore', () => {
	it('starts empty, loads, and saves every update', async () => {
		const saves: Portfolio[] = [];
		const backend: PortfolioBackend = {
			load: async () => ({ ...emptyPortfolio(), currency: 'USD' }),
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
	it('refuses updates the portfolio format rejects', async () => {
		const store = createPortfolioStore({ load: async () => null, save: async () => {} });
		await store.load();
		store.update((p) => ({ ...p, holdings: [{ ticker: '<b>', amount: 1 }] }));
		expect(store.portfolio.holdings).toEqual([]);
	});
	it('reports a failed save', async () => {
		const store = createPortfolioStore({ load: async () => null, save: async () => Promise.reject(new Error('full')) });
		await store.load();
		store.update((p) => ({ ...p, currency: 'USD' }));
		await settle();
		expect(store.saved).toBe(false);
		expect(store.portfolio.currency).toBe('USD');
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
