// Every change the portfolio page makes to the holdings list goes through here: adding, editing, removing, importing a
// broker file, switching currency and Undo. Keeping them together lets Undo check that the list on screen is still
// the one its change produced, and keeps a broker file that waits for a choice in step with the currency.
import type { Company } from './data.ts';
import { DEMO_CURRENCY, DEMO_HOLDINGS } from './demo.ts';
import { decodeFile, importSummary, otherLabel, parseBrokerCsv, type SharePrice } from './domain/brokercsv.ts';
import { addHolding, convertHoldings, mergeHoldings, removeHolding, setAmount } from './domain/holdings.ts';
import { OTHER, type Currency, type Holding } from './domain/lookthrough.ts';
import { money, moneyEntered, nHoldings } from './format.ts';
import { own } from './own.ts';
import { MAX_AMOUNT } from './portfolio.ts';
import type { PortfolioStore } from './portfolio-store.svelte.ts';

/** Room for a transaction list of many years with every card payment in it. */
const MAX_FILE_BYTES = 5_000_000;
export const IMPORT_HINT = 'Example line: VWS;1500 or "Vestas Wind Systems",1500';
export const UNDO_GONE = 'Your list was changed in another tab or on another device, so Undo is no longer available.';

/** A broker file read while the list was not empty, waiting for the user to choose what to do with it. */
export interface PendingImport {
	incoming: number;
	existing: number;
}

export type PortfolioEdits = ReturnType<typeof createPortfolioEdits>;

export interface EditOptions {
	companies: () => Company[];
	perEur: () => Record<string, number>;
	/** The latest market price of a share; null when there is none or it is generated. */
	price?: (ticker: string) => SharePrice | null;
}

export function createPortfolioEdits(store: PortfolioStore, opts: EditOptions) {
	// The import status line.
	let message = $state(IMPORT_HINT);
	// The last removal or import: the list before it, and the list it produced (with its currency), so Undo applies only
	// to that list.
	let undo = $state<{ text: string; before: Holding[]; after: string } | null>(null);
	// What the Undo line says once there is nothing to undo, e.g. that Undo was done.
	let note = $state('');
	let pending = $state<{ holdings: Holding[]; summary: string } | null>(null);
	// Counts the changes made here, so messages about an earlier change can be cleared.
	let edits = $state(0);

	const list = () => store.portfolio.holdings;
	const currency = () => store.portfolio.currency;
	// The currency is part of it: switching an empty list to another currency leaves the list as it was.
	const key = () => JSON.stringify([currency(), list()]);

	function change(fn: (h: Holding[]) => Holding[], undoText: string | null = null) {
		const before = $state.snapshot(list());
		store.update((x) => ({ ...x, holdings: fn(x.holdings) }));
		edits++;
		note = '';
		undo = undoText ? { text: undoText, before, after: key() } : null;
	}

	function restore() {
		const u = undo;
		undo = null;
		if (!u) return;
		if (key() !== u.after) {
			note = UNDO_GONE;
			return;
		}
		store.update((x) => ({ ...x, holdings: u.before }));
		edits++;
		note = 'Undone: your list is back as it was.';
	}

	async function importFile(file: File) {
		pending = null;
		if (file.size > MAX_FILE_BYTES) {
			message = 'That file is larger than 5 MB. Export only your holdings and try again.';
			return;
		}
		// Read and parsed here in the browser; the file is never uploaded.
		const r = parseBrokerCsv(decodeFile(new Uint8Array(await file.arrayBuffer())), opts.companies(), { currency: currency(), perEur: opts.perEur(), price: opts.price });
		const text = importSummary(r, money(MAX_AMOUNT, currency(), true));
		if (!r.holdings.length) {
			message = text;
			return;
		}
		if (list().length) {
			pending = { holdings: r.holdings, summary: text };
			message = 'Read ' + nHoldings(r.holdings.length) + ' from the file. Nothing changes until you choose.';
			return;
		}
		change(() => r.holdings, 'Imported ' + nHoldings(r.holdings.length) + '.');
		message = text;
	}

	function choose(choice: 'replace' | 'add' | 'cancel') {
		const f = pending;
		pending = null;
		if (!f) return;
		if (choice === 'cancel') {
			message = 'Import cancelled. Your list was not changed.';
			return;
		}
		const was = list().length;
		if (choice === 'replace') {
			change(() => f.holdings, `Replaced your ${nHoldings(was)} with the ${nHoldings(f.holdings.length)} from the file.`);
			message = f.summary;
			return;
		}
		const m = mergeHoldings(list(), f.holdings);
		change(() => m.list, `Added the ${nHoldings(f.holdings.length)} from the file to your ${nHoldings(was)}.`);
		const cap = money(MAX_AMOUNT, currency(), true);
		const notes = [m.capped ? `${nHoldings(m.capped)} reached the cap of ${cap}.` : '', m.overLimit ? `${nHoldings(m.overLimit)} left out: the list is full.` : ''];
		message = [f.summary, ...notes].filter(Boolean).join(' ');
	}

	return {
		get message() {
			return message;
		},
		get pending(): PendingImport | null {
			return pending && { incoming: pending.holdings.length, existing: list().length };
		},
		/** The Undo line: the change Undo reverts while the list is still the one it produced; else a note, or nothing. */
		get undo(): { text: string; canUndo: boolean } | null {
			if (undo) return key() === undo.after ? { text: undo.text, canUndo: true } : { text: UNDO_GONE, canUndo: false };
			return note ? { text: note, canUndo: false } : null;
		},
		get edits() {
			return edits;
		},
		importFile,
		choose,
		restore,
		/** Adds the amount; `capped` is true when an existing holding reached the cap, `now` is the holding's new amount. */
		add(ticker: string, amount: number, label?: string): { capped: boolean; now: number } {
			const r = addHolding(list(), label ? { ticker, amount, label } : { ticker, amount });
			change(() => r.list);
			const now = ticker === OTHER ? amount : (r.list.find((h) => h.ticker === ticker)?.amount ?? amount);
			return { capped: r.capped, now };
		},
		setAmount(index: number, amount: number) {
			change((l) => setAmount(l, index, amount));
		},
		remove(index: number) {
			const h = list()[index];
			if (!h) return;
			const name = own(Object.fromEntries(opts.companies().map((c) => [c.ticker, c])), h.ticker)?.name ?? otherLabel(h.label);
			change((l) => removeHolding(l, index), `Removed ${name} (${moneyEntered(h.amount, currency())}).`);
		},
		removeAll() {
			const n = list().length;
			if (!n) return;
			change(() => [], `Removed ${n === 1 ? 'your holding' : `all ${nHoldings(n)}`}.`);
			// A note about the demo or an earlier import no longer describes the list.
			if (!pending) message = IMPORT_HINT;
		},
		/** Converts the list. A file waiting for a choice was read in the old currency, so it is dropped. */
		setCurrency(c: Currency) {
			if (c === currency()) return;
			store.update((x) => ({ ...x, currency: c, holdings: convertHoldings(x.holdings, x.currency, c, opts.perEur()) }));
			edits++;
			undo = null;
			note = '';
			if (pending) {
				pending = null;
				message = 'Currency changed, so the file was not imported. Choose it again to read it in the new currency.';
			}
		},
		loadDemo() {
			change(() => convertHoldings([...DEMO_HOLDINGS], DEMO_CURRENCY, currency(), opts.perEur()));
			message = 'Demo portfolio loaded. It is made up; replace it with your own holdings.';
		}
	};
}
