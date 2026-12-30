// Prices from iShares holdings files the maintainer has downloaded, for exchanges the market data provider does not
// cover. Leyden never downloads them itself: BlackRock's terms allow personal downloads but no automated copying.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Company } from '#lib/data.ts';
import { shiftDays } from '#lib/domain/dates.ts';
import { isharesRowOf, readIshares } from '#lib/domain/ishares.ts';

export interface FilePrice {
	/** In the company's trading currency. */
	price: number;
	/** In US dollars, as the file gives it. */
	usd: number;
	asOf: string;
}

/** How often the folder is looked at for new files. */
const CHECK_MS = 60_000;

export class PriceFiles {
	private prices: Record<string, FilePrice> = {};
	private seen = '';
	private checkedAt = -Infinity;

	constructor(
		private readonly dir: string,
		private readonly companies: Company[],
		private readonly now: () => number = Date.now,
		private readonly log: (message: string) => void = (m) => console.warn(m)
	) {}

	/** The company's price in the newest file that has it; undefined without one. */
	get(ticker: string): FilePrice | undefined {
		if (this.now() - this.checkedAt >= CHECK_MS) this.refresh();
		return Object.hasOwn(this.prices, ticker) ? this.prices[ticker] : undefined;
	}

	private refresh() {
		this.checkedAt = this.now();
		let names: string[] = [];
		let seen = '';
		try {
			names = readdirSync(this.dir).filter((n) => n.toLowerCase().endsWith('.csv')).sort();
			seen = names.map((n) => `${n} ${this.stamp(n)}`).join('\n');
		} catch (e) {
			// Without a folder there are no price files.
			if ((e as NodeJS.ErrnoException).code !== 'ENOENT') seen = String(e);
			if (seen && seen !== this.seen) this.log(`[market] price folder ${this.dir} was not read: ${seen}`);
		}
		if (seen === this.seen) return;
		this.seen = seen;
		const prices: Record<string, FilePrice> = {};
		for (const name of names) {
			try {
				const { asOf, table } = readIshares(readFileSync(join(this.dir, name), 'utf8'));
				// A mistyped year would beat every newer file and never get too old. A day's grace covers time zones.
				if (asOf > shiftDays(new Date(this.now()).toISOString().slice(0, 10), 1)) throw new Error(`its date ${asOf} is in the future`);
				let found = false;
				for (const r of table) {
					const c = isharesRowOf(r, this.companies);
					if (!c) continue;
					// "Price" is in the fund's currency ("Currency", US dollars), not the share's; "FX Rate" is units of the
					// share's currency per dollar.
					const num = (k: string) => Number((r[k] ?? '').replaceAll(',', ''));
					const usd = num('Price'), fx = num('FX Rate');
					if (r.Currency !== 'USD' || !(usd > 0) || !(fx > 0)) continue;
					found = true;
					if (!prices[c.ticker] || prices[c.ticker].asOf < asOf) prices[c.ticker] = { price: usd * fx, usd, asOf };
				}
				if (!found) throw new Error('it has no price for a company Leyden lists');
			} catch (e) {
				this.log(`[market] price file ${name} was not read: ${e instanceof Error ? e.message : String(e)}`);
			}
		}
		this.prices = prices;
	}

	/** Changes when the file, or whether it may be read, changes. */
	private stamp(name: string): string {
		try {
			const { mtimeMs, ctimeMs, size } = statSync(join(this.dir, name));
			return `${mtimeMs} ${ctimeMs} ${size}`;
		} catch {
			return 'unreadable';
		}
	}
}
