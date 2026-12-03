import { defineConfig, devices } from '@playwright/test';

// PW_PORT lets several checkouts run their end-to-end tests side by side.
const port = Number(process.env.PW_PORT) || 4173;

export default defineConfig({
	testDir: 'tests',
	fullyParallel: true,
	reporter: 'list',
	use: { baseURL: `http://localhost:${port}`, trace: 'off' },
	webServer: {
		command: `npm run build && PORT=${port} node build`,
		url: `http://localhost:${port}`,
		reuseExistingServer: !process.env.CI,
		timeout: 120_000
	},
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 900 } } },
		{ name: 'phone', use: { ...devices['Pixel 7'] } }
	]
});
