// Alpha Vantage (free key: 25 calls a day, 5 a minute). Pages never wait for the API: they read a cache on disk,
// and a background refresher spends the daily budget, spread over the day, on the stalest entries, one call at a time.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Company, ShareCount } from '#lib/data.ts';
import { lastDays } from '#lib/domain/companies.ts';
import { shiftDays } from '#lib/domain/dates.ts';
import { convert } from '#lib/domain/lookthrough.ts';
import { MARKET_VALUE_MAX_AGE_DAYS, type CompanySnapshot, type Consensus, type PricePoint } from '#lib/market.ts';
import type { PriceFiles } from './pricefiles.ts';
import type { CapacityPart, MarketDataProvider } from './provider.ts';

/** Symbol suffix by exchange, as Alpha Vantage spells listings outside the US. Exchanges not listed here are not covered. */
const SUFFIX: Record<string, string> = {
	NYSE: '',
	Nasdaq: '',
	'NYSE Arca': '',
	Xetra: '.DEX',
	'NSE India': '.BSE',
	Shanghai: '.SHH',
	Shenzhen: '.SHZ',
	London: '.LON',
	Toronto: '.TRT'
};

export function symbolFor(c: Company): string | null {
	const suffix = SUFFIX[c.exchange];
	return suffix === undefined ? null : c.ticker + suffix;
}

export interface Overview {
	currency: string;
	marketCap: number | null;
	targetMean: number | null;
	ratings: {
		strongBuy: number;
		buy: number;
		hold: number;
		sell: number;
		strongSell: number;
	} | null;
}

/** Thrown when the API refuses a call for its limits; the refresher stops until the next day. */
export class LimitReached extends Error {}

const num = (v: unknown) => {
	const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
	return Number.isFinite(n) ? n : null;
};

function check(json: unknown): Record<string, unknown> {
	if (!json || typeof json !== 'object') throw new Error('Alpha Vantage: unexpected response');
	const o = json as Record<string, unknown>;
	// Limit and premium notices come as a 200 with a single "Information" or "Note" field.
	const notice = o.Information ?? o.Note;
	if (typeof notice === 'string') {
		if (/rate limit|requests per (day|minute)|call frequency/i.test(notice)) throw new LimitReached(notice);
		throw new Error('Alpha Vantage: ' + notice);
	}
	return o;
}

/** Weekly closes, oldest first; null when the symbol is unknown. Keeps at most `keep` weeks. */
export function parseWeekly(json: unknown, keep = 300): PricePoint[] | null {
	const o = check(json);
	if (o['Error Message']) return null;
	const series = o['Weekly Time Series'];
	if (!series || typeof series !== 'object') return null;
	const points = Object.entries(series as Record<string, Record<string, string>>)
		.map(([date, v]) => ({ date, close: num(v['4. close']) }))
		.filter((p): p is PricePoint => p.close !== null && p.close > 0 && /^\d{4}-\d{2}-\d{2}$/.test(p.date))
		.sort((a, b) => a.date.localeCompare(b.date));
	return points.length ? points.slice(-keep) : null;
}

/** Market value and analyst figures; null when the API has no overview for the symbol (often outside the US). */
export function parseOverview(json: unknown): Overview | null {
	const o = check(json);
	if (o['Error Message'] || typeof o.Symbol !== 'string' || typeof o.Currency !== 'string') return null;
	const r = [o.AnalystRatingStrongBuy, o.AnalystRatingBuy, o.AnalystRatingHold, o.AnalystRatingSell, o.AnalystRatingStrongSell].map(num);
	const cap = num(o.MarketCapitalization),
		target = num(o.AnalystTargetPrice);
	return {
		currency: o.Currency,
		marketCap: cap && cap > 0 ? cap : null,
		targetMean: target && target > 0 ? target : null,
		ratings:
			r.every((n) => n !== null && n >= 0) && r.some((n) => n! > 0)
				? {
						strongBuy: r[0]!,
						buy: r[1]!,
						hold: r[2]!,
						sell: r[3]!,
						strongSell: r[4]!
					}
				: null
	};
}

/** Strong buy and buy count as buy, sell and strong sell as sell, as the UI shows three groups. */
export function toConsensus(ov: Overview, priceCurrency: string): Consensus | null {
	if (!ov.ratings || ov.targetMean === null || ov.currency !== priceCurrency) return null;
	const { strongBuy, buy, hold, sell, strongSell } = ov.ratings;
	return {
		analysts: strongBuy + buy + hold + sell + strongSell,
		buy: strongBuy + buy,
		hold,
		sell: sell + strongSell,
		targetLow: null,
		targetMean: ov.targetMean,
		targetHigh: null
	};
}

interface Entry<T> {
	/** When it was fetched, ISO time. */
	at: string;
	/** Null: the API has no data for the symbol. */
	data: T | null;
}

export interface CacheFile {
	/** UTC day the call count belongs to. */
	day: string;
	calls: number;
	weekly: Record<string, Entry<PricePoint[]>>;
	overview: Record<string, Entry<Overview>>;
	/** Calls that failed (HTTP error, timeout, unreadable body), by "kind symbol": when last, and how many in a row. */
	failed?: Record<string, { at: string; count: number }>;
}

const HOUR = 3_600_000;
/** After a failed call a job waits 1 hour, doubling with each further failure, up to a day. */
const backoff = (failures: number) => Math.min(2 ** (failures - 1), 24) * HOUR;
const DAY = 24 * HOUR;
/**
 * Prices are due daily, overviews (market value, analysts) and symbols without data weekly. When the budget cannot keep
 * up, the job most late relative to its age goes first, so all ages stretch by about the same factor: on a free key
 * (25 calls) with 27 symbols, prices are refreshed about every 30 hours and overviews about every 10 days (see the
 * simulation in the tests). These ages only order the queue; an overview older than MARKET_VALUE_MAX_AGE_DAYS is
 * not served (snapshot).
 */
const MAX_AGE = {
	weekly: 20 * HOUR,
	overview: 7 * DAY,
	missing: 7 * DAY
};

export interface Options {
	apiKey: string;
	cacheFile: string;
	perEur: Record<string, number>;
	/** Capacity, pipeline, storage and fund figures, which Alpha Vantage does not have. */
	capacity: (c: Company) => CapacityPart;
	/** Shares issued by ticker, for a market value where Alpha Vantage gives none (mostly outside the US). */
	shares?: Record<string, ShareCount>;
	/** Prices for listings Alpha Vantage has no prices for. */
	prices?: Pick<PriceFiles, 'get'>;
	dailyCalls?: number;
	/** Pause between calls; the free key allows 5 a minute. */
	spacingMs?: number;
	fetch?: typeof fetch;
	now?: () => Date;
	log?: (message: string) => void;
}

export class AlphaVantageProvider implements MarketDataProvider {
	readonly name = 'Alpha Vantage';
	readonly mock = false;
	readonly capacityMock = false;
	readonly priceInterval = 'week';
	readonly projection2030 = false;
	private cache: CacheFile;
	private busy = false;
	private timer: ReturnType<typeof setInterval> | null = null;
	private readonly fetch: typeof fetch;
	private readonly now: () => Date;
	private readonly log: (message: string) => void;

	constructor(
		private readonly companies: Company[],
		private readonly opts: Options
	) {
		this.fetch = opts.fetch ?? fetch;
		this.now = opts.now ?? (() => new Date());
		this.log = opts.log ?? ((m) => console.warn(m));
		this.cache = this.load();
	}

	covers(c: Company): boolean {
		return symbolFor(c) !== null || !!this.opts.prices?.get(c.ticker);
	}

	private load(): CacheFile {
		try {
			const c = JSON.parse(readFileSync(this.opts.cacheFile, 'utf8')) as CacheFile;
			if (c && typeof c.weekly === 'object' && typeof c.overview === 'object') return c;
		} catch {
			// No cache yet, or unreadable: start empty.
		}
		return { day: '', calls: 0, weekly: {}, overview: {} };
	}

	private save() {
		mkdirSync(dirname(this.opts.cacheFile), { recursive: true });
		const tmp = this.opts.cacheFile + '.tmp';
		writeFileSync(tmp, JSON.stringify(this.cache));
		renameSync(tmp, this.opts.cacheFile);
	}

	/** Starts the background refresher. */
	start() {
		if (this.timer) return;
		this.timer = setInterval(() => void this.refreshOne(), this.opts.spacingMs ?? 15_000);
		this.timer.unref?.();
		void this.refreshOne();
	}

	stop() {
		if (this.timer) clearInterval(this.timer);
		this.timer = null;
	}

	/** The latest due entry relative to its age: anything never fetched first, prices before overviews. Failed jobs wait for their backoff. */
	nextJob(): { kind: 'weekly' | 'overview'; symbol: string; overdue: number } | null {
		const now = this.now().getTime();
		let best: {
			kind: 'weekly' | 'overview';
			symbol: string;
			overdue: number;
		} | null = null;
		for (const kind of ['weekly', 'overview'] as const) {
			for (const c of this.companies) {
				const symbol = symbolFor(c);
				if (!symbol) continue;
				const failed = this.cache.failed?.[`${kind} ${symbol}`];
				if (failed && now < Date.parse(failed.at) + backoff(failed.count)) continue;
				const e = this.cache[kind][symbol];
				const overdue = e ? (now - Date.parse(e.at)) / (e.data ? MAX_AGE[kind] : MAX_AGE.missing) - 1 : Infinity;
				if (overdue >= 0 && (!best || overdue > best.overdue)) best = { kind, symbol, overdue };
			}
		}
		return best;
	}

	/** Makes one API call if the daily budget allows and something is due. Returns whether it called. */
	async refreshOne(): Promise<boolean> {
		if (this.busy) return false;
		const today = this.now().toISOString().slice(0, 10);
		if (this.cache.day !== today) this.cache = { ...this.cache, day: today, calls: 0 };
		const budget = this.opts.dailyCalls ?? 25;
		if (this.cache.calls >= budget) return false;
		const job = this.nextJob();
		if (!job) return false;
		// Calls are spread over the day, so a symbol skipped at one refresh is not left waiting until the next midnight.
		// Entries never fetched may use the whole budget at once, so a fresh cache fills within minutes.
		const dayPassed = (this.now().getTime() - Date.parse(today)) / DAY;
		if (job.overdue !== Infinity && this.cache.calls >= Math.ceil(budget * dayPassed)) return false;
		this.busy = true;
		const key = `${job.kind} ${job.symbol}`;
		try {
			const fn = job.kind === 'weekly' ? 'TIME_SERIES_WEEKLY' : 'OVERVIEW';
			const url = `https://www.alphavantage.co/query?function=${fn}&symbol=${encodeURIComponent(job.symbol)}&apikey=${encodeURIComponent(this.opts.apiKey)}`;
			let res: Response;
			try {
				res = await this.fetch(url, { signal: AbortSignal.timeout(20_000) });
			} catch (e) {
				// A network error never reached the API and costs no call; a timeout may have.
				if (e instanceof Error && e.name === 'TimeoutError') this.cache.calls++;
				throw e;
			}
			this.cache.calls++;
			if (!res.ok) throw new Error(`Alpha Vantage: HTTP ${res.status}`);
			const json: unknown = await res.json();
			const at = this.now().toISOString();
			if (job.kind === 'weekly') this.cache.weekly[job.symbol] = { at, data: parseWeekly(json) };
			else this.cache.overview[job.symbol] = { at, data: parseOverview(json) };
			delete this.cache.failed?.[key];
			return true;
		} catch (e) {
			if (e instanceof LimitReached) this.cache.calls = Infinity;
			else {
				// Without this the same failing job would stay the most overdue and use up the whole budget.
				const count = (this.cache.failed?.[key]?.count ?? 0) + 1;
				this.cache.failed = { ...this.cache.failed, [key]: { at: this.now().toISOString(), count } };
			}
			// The key never appears in messages: errors name the function and symbol only.
			this.log(`Alpha Vantage ${job.kind} ${job.symbol}: ${e instanceof Error ? e.message : String(e)}`);
			return true;
		} finally {
			this.busy = false;
			try {
				// Infinity does not survive JSON; store the budget as spent.
				if (this.cache.calls === Infinity) this.cache.calls = this.opts.dailyCalls ?? 25;
				this.save();
			} catch (e) {
				this.log(`Alpha Vantage: cannot write cache ${this.opts.cacheFile}: ${e instanceof Error ? e.message : String(e)}`);
			}
		}
	}

	private weekly(c: Company): PricePoint[] {
		const symbol = symbolFor(c);
		return (symbol && this.cache.weekly[symbol]?.data) || [];
	}

	async history(c: Company, tradingDays: number): Promise<PricePoint[]> {
		return lastDays(this.weekly(c), tradingDays);
	}

	/** In billions of US dollars, unrounded (the stake is computed from it); null without an exchange rate for the currency. */
	private usdBn(amount: number, currency: string): number | null {
		try {
			return convert(amount, currency, 'USD', this.opts.perEur) / 1e9;
		} catch {
			return null;
		}
	}

	async snapshot(c: Company): Promise<CompanySnapshot | null> {
		const old = (at: string) => this.now().getTime() - Date.parse(at) > MARKET_VALUE_MAX_AGE_DAYS * DAY;
		const weekly = this.weekly(c);
		// A price file also steps in while the cache fills, or when the weekly prices have stopped coming.
		const stale = !weekly.length || old(weekly[weekly.length - 1].date);
		const found = stale ? this.opts.prices?.get(c.ticker) : undefined;
		const file = found && (!weekly.length || found.asOf > weekly[weekly.length - 1].date) ? found : undefined;
		const points = file ? [] : weekly;
		const last = points.length ? points[points.length - 1] : file && { date: file.asOf, close: file.price };
		if (!last) return null;
		const yearAgo = shiftDays(last.date, -365);
		const before = points.filter((p) => p.date <= yearAgo);
		const symbol = symbolFor(c);
		const entry = symbol ? this.cache.overview[symbol] : undefined;
		const ov = (entry?.data && !old(entry.at) && entry.data) || null;
		// A market value from the overview, even one too old to use, comes before shares times price: the overview's date
		// is the one the page then explains.
		const own = this.opts.shares ?? {};
		const shares = !entry?.data?.marketCap && Object.hasOwn(own, c.ticker) ? own[c.ticker] : null;
		const valueAt = shares ? last.date : (entry?.data && entry.at.slice(0, 10)) || null;
		const tooOld = shares ? old(last.date) : !!entry?.data && !ov;
		const capUsdBn = shares
			? tooOld ? null : file ? (shares.count * file.usd) / 1e9 : this.usdBn(shares.count * last.close, c.currency)
			: ov?.marketCap ? this.usdBn(ov.marketCap, ov.currency) : null;
		return {
			ticker: c.ticker,
			currency: c.currency,
			price: last.close,
			priceYearAgo: points.length ? (before.length ? before[before.length - 1] : points[0]).close : null,
			asOf: last.date,
			marketCapUsdBn: capUsdBn,
			marketValueAsOf: valueAt,
			marketValueTooOld: tooOld,
			marketValueShares: shares && capUsdBn !== null ? { count: shares.count, asOf: shares.asOf, sourceId: shares.sourceId } : null,
			priceFromFile: !!file,
			...this.opts.capacity(c),
			consensus: ov ? toConsensus(ov, c.currency) : null,
			consensusAsOf: entry?.data ? entry.at.slice(0, 10) : null,
			consensusTooOld: !!entry?.data && !ov,
			gain2030Pct: null
		};
	}
}
