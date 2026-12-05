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
				MARKET_CACHE_FILE: 'tests/fixtures/alphavantage-cache.json'
			}
		}
	],
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 900 } } },
		{ name: 'phone', use: { ...devices['Pixel 7'] } }
	]
});
