import { describe, expect, it } from 'vitest';
import type { Company } from './data.ts';
import { emptyPortfolio, type Portfolio } from './portfolio.ts';
import { createPortfolioEdits, IMPORT_HINT, UNDO_GONE } from './portfolio-edits.svelte.ts';
import { createPortfolioStore, type PortfolioBackend } from './portfolio-store.svelte.ts';

const co = (ticker: string, name: string): Company => ({ ticker, name, exchange: 'X', currency: 'USD', group: 'own', role: '', countries: ['840'], sourceId: 's' });
const companies = [co('NEE', 'NextEra Energy'), co('VWS', 'Vestas'), co('FLNC', 'Fluence Energy')];
const perEur = { EUR: 1, USD: 1.25 };
const file = (text: string) => new File([text], 'b.csv', { type: 'text/csv' });

/** A store whose backend another tab can change: `elsewhere` stores a portfolio and tells the store to reload. */
async function setup(start: Portfolio['holdings'] = []) {
	let stored: Portfolio = { ...emptyPortfolio(), holdings: start };
	let onChange = () => {};
	const backend: PortfolioBackend = {
		load: async () => ({ portfolio: stored, dropped: 0, unreadable: false }),
		save: async (p) => void (stored = p),
		watch: (fn) => {
			onChange = fn;
			return () => {};
		}
	};
	const store = createPortfolioStore(backend);
	await store.load();
	const edits = createPortfolioEdits(store, { companies: () => companies, perEur: () => perEur });
	const elsewhere = async (holdings: Portfolio['holdings'], currency = stored.currency) => {
		// Let this tab's own saves land first, as they would have long before another tab's change.
		await new Promise((r) => setTimeout(r, 0));
		stored = { ...stored, currency, holdings };
		onChange();
		await new Promise((r) => setTimeout(r, 0));
	};
	return { store, edits, elsewhere };
}

describe('portfolio edits', () => {
	it('undoes a removal', async () => {
		const { store, edits } = await setup([{ ticker: 'NEE', amount: 1000 }, { ticker: 'FLNC', amount: 2000 }]);
		edits.remove(1);
		expect(edits.undo).toEqual({ text: 'Removed Fluence Energy (€2,000).', canUndo: true });
		edits.restore();
		expect(store.portfolio.holdings).toEqual([{ ticker: 'NEE', amount: 1000 }, { ticker: 'FLNC', amount: 2000 }]);
		expect(edits.undo).toEqual({ text: 'Undone: your list is back as it was.', canUndo: false });
	});
	it('removes every holding at once, with Undo', async () => {
		const start = [{ ticker: 'NEE', amount: 1000 }, { ticker: 'OTHER', amount: 5, label: 'Cash' }, { ticker: 'FLNC', amount: 2000 }];
		const { store, edits } = await setup(start);
		edits.removeAll();
		expect(store.portfolio.holdings).toEqual([]);
		expect(edits.undo).toEqual({ text: 'Removed all 3 holdings.', canUndo: true });
		edits.restore();
		expect(store.portfolio.holdings).toEqual(start);
		const one = await setup([{ ticker: 'NEE', amount: 1000 }]);
		one.edits.removeAll();
		expect(one.edits.undo?.text).toBe('Removed your holding.');
	});
	it('drops the demo note once every holding is removed', async () => {
		const { edits } = await setup();
		edits.loadDemo();
		expect(edits.message).toContain('Demo portfolio loaded');
		edits.removeAll();
		expect(edits.message).toBe(IMPORT_HINT);
	});
	it('offers no Undo once the list was changed in another tab, and keeps that change', async () => {
		const { store, edits, elsewhere } = await setup([{ ticker: 'NEE', amount: 1000 }, { ticker: 'FLNC', amount: 2000 }]);
		edits.remove(1);
		await elsewhere([{ ticker: 'NEE', amount: 1000 }, { ticker: 'VWS', amount: 5000 }]);
		expect(edits.undo).toEqual({ text: UNDO_GONE, canUndo: false });
		edits.restore();
		expect(store.portfolio.holdings).toEqual([{ ticker: 'NEE', amount: 1000 }, { ticker: 'VWS', amount: 5000 }]);
	});
	it('offers no Undo once another tab switched the emptied list to another currency', async () => {
		const { store, edits, elsewhere } = await setup([{ ticker: 'NEE', amount: 1000 }]);
		edits.remove(0);
		expect(edits.undo?.canUndo).toBe(true);
		await elsewhere([], 'USD');
		expect(edits.undo).toEqual({ text: UNDO_GONE, canUndo: false });
		edits.restore();
		expect(store.portfolio).toMatchObject({ currency: 'USD', holdings: [] });
	});
	it('drops Undo on any other change', async () => {
		const { edits } = await setup([{ ticker: 'NEE', amount: 1000 }, { ticker: 'FLNC', amount: 2000 }]);
		edits.remove(1);
		edits.setAmount(0, 5);
		expect(edits.undo).toBeNull();
	});
	it('imports onto an empty list at once, and asks before replacing or adding to a list', async () => {
		const { store, edits } = await setup();
		await edits.importFile(file('Ticker;Amount\nVWS;100\n'));
		expect(store.portfolio.holdings).toEqual([{ ticker: 'VWS', amount: 100 }]);
		await edits.importFile(file('Ticker;Amount\nNEE;50\nVWS;10\n'));
		expect(edits.pending).toEqual({ incoming: 2, existing: 1 });
		edits.choose('add');
		expect(store.portfolio.holdings).toEqual([{ ticker: 'VWS', amount: 110 }, { ticker: 'NEE', amount: 50 }]);
		expect(edits.undo?.text).toBe('Added the 2 holdings from the file to your 1 holding.');
	});
	it('drops a file waiting for a choice when the currency changes, so its amounts are not read in the new one', async () => {
		const { store, edits } = await setup([{ ticker: 'NEE', amount: 1000 }]);
		await edits.importFile(file('Ticker;Amount\nVWS;2500\n'));
		edits.setCurrency('USD');
		expect(edits.pending).toBeNull();
		expect(edits.message).toMatch(/^Currency changed, so the file was not imported/);
		edits.choose('add');
		expect(store.portfolio.holdings).toEqual([{ ticker: 'NEE', amount: 1250 }]);
	});
	it('counts its changes, so messages about an earlier one can be cleared', async () => {
		const { edits } = await setup();
		expect(edits.message).toBe(IMPORT_HINT);
		const n = edits.edits;
		edits.add('NEE', 10);
		edits.setCurrency('USD');
		expect(edits.edits).toBe(n + 2);
	});
});
