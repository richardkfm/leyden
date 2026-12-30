import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// PW_PORT moves the test servers if 4173 is taken. The main server gets TEST_DATABASE_URL (accounts
// specs skip without it); a second one on PW_PORT + 1 runs without a database.
const port = Number(process.env.PW_PORT) || 4173;
const noDbPort = port + 1;
const base = `http://localhost:${port}`;
const NO_DB_URL = `http://localhost:${noDbPort}`;
// A third server on PW_PORT + 2 has a DATABASE_URL that points at a closed port: the database is down.
const DB_DOWN_URL = `http://localhost:${port + 2}`;
// A fourth on PW_PORT + 3 uses the Alpha Vantage provider with a made-up cache and no API key, so it makes no calls.
const AV_URL = `http://localhost:${port + 3}`;

/**
 * A copy of the Alpha Vantage fixture with its fetch times and price dates moved forward by whole days, so its `day` is today. Market
 * values older than MARKET_VALUE_MAX_AGE_DAYS are not served, so the entries keep the age they were written with
 * (one is meant to be too old) whatever day the tests run.
 */
function avCache(): string {
	const cache = JSON.parse(readFileSync('tests/fixtures/alphavantage-cache.json', 'utf8'));
	const DAY = 86_400_000;
	const shift = Math.floor((Date.now() - Date.parse(cache.day)) / DAY) * DAY;
	for (const kind of ['weekly', 'overview'])
		for (const e of Object.values(cache[kind]) as { at: string }[]) e.at = new Date(Date.parse(e.at) + shift).toISOString();
	for (const e of Object.values(cache.weekly) as { data: { date: string }[] | null }[])
		for (const p of e.data ?? []) p.date = new Date(Date.parse(p.date) + shift).toISOString().slice(0, 10);
	cache.day = new Date(Date.parse(cache.day) + shift).toISOString().slice(0, 10);
	return writeWhole(join(tmpdir(), `leyden-av-cache-${port}.json`), JSON.stringify(cache));
}

/** A folder with a copy of the made-up price file, dated three days ago. */
function priceFiles(): string {
	const dir = join(tmpdir(), `leyden-prices-${port}`);
	mkdirSync(dir, { recursive: true });
	const date = new Date(Date.now() - 3 * 86_400_000).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: '2-digit', year: 'numeric' });
	writeWhole(join(dir, 'made-up.csv'), readFileSync('tests/fixtures/price-files/made-up.csv', 'utf8').replace('{{DATE}}', date));
	return dir;
}

/** Workers load this config too: write whole files only, so the server never reads half of one. */
function writeWhole(file: string, text: string): string {
	const tmp = `${file}.${process.pid}.tmp`;
	writeFileSync(tmp, text);
	renameSync(tmp, file);
	return file;
}

export default defineConfig({
	testDir: 'tests',
	fullyParallel: true,
	reporter: 'list',
	use: { baseURL: base, trace: 'off' },
	webServer: [
		{
			command: `npm run build && node build`,
			url: base,
			reuseExistingServer: !process.env.CI,
			timeout: 120_000,
			env: {
				PORT: String(port),
				ORIGIN: base,
				NODE_ENV: 'test',
				DATABASE_URL: process.env.TEST_DATABASE_URL ?? '',
				SMTP_URL: '',
				// Lets each spec act from its own client address, so per-IP rate limits do not collide.
				ADDRESS_HEADER: 'x-forwarded-for',
				XFF_DEPTH: '1'
			}
		},
		{
			command: `node build`,
			url: NO_DB_URL,
			reuseExistingServer: !process.env.CI,
			timeout: 60_000,
			env: { PORT: String(noDbPort), ORIGIN: NO_DB_URL, NODE_ENV: 'test', DATABASE_URL: '', SMTP_URL: '' }
		},
		{
			command: `node build`,
			url: DB_DOWN_URL,
			reuseExistingServer: !process.env.CI,
			timeout: 60_000,
			env: {
				PORT: String(port + 2),
				ORIGIN: DB_DOWN_URL,
				NODE_ENV: 'test',
				DATABASE_URL: 'postgres://leyden:leyden@127.0.0.1:1/leyden',
				SMTP_URL: ''
			}
		},
		{
			command: `node build`,
			url: AV_URL,
			reuseExistingServer: !process.env.CI,
			timeout: 60_000,
			env: {
				PORT: String(port + 3),
				ORIGIN: AV_URL,
				NODE_ENV: 'test',
				DATABASE_URL: '',
				SMTP_URL: '',
				MARKET_PROVIDER: 'alphavantage',
				// No key: the provider reads the cache only, as an instance without a key does.
				ALPHAVANTAGE_API_KEY: '',
				ALPHAVANTAGE_DAILY_CALLS: '0',
				MARKET_CACHE_FILE: avCache(),
				PRICE_FILES_DIR: priceFiles()
			}
		}
	],
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 900 } } },
		{ name: 'phone', use: { ...devices['Pixel 7'] } }
	]
});
