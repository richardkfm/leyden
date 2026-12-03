import { defineConfig, devices } from '@playwright/test';

// PW_PORT moves the test servers if 4173 is taken. The main server gets TEST_DATABASE_URL (accounts
// specs skip without it); a second one on PW_PORT + 1 runs without a database.
const port = Number(process.env.PW_PORT ?? 4173);
const noDbPort = port + 1;
const base = `http://localhost:${port}`;
const NO_DB_URL = `http://localhost:${noDbPort}`;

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
		}
	],
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 900 } } },
		{ name: 'phone', use: { ...devices['Pixel 7'] } }
	]
});
