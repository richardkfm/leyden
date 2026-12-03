import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: 'tests',
	fullyParallel: true,
	reporter: 'list',
	use: { baseURL: 'http://localhost:4173', trace: 'off' },
	webServer: {
		command: 'npm run build && PORT=4173 node build',
		url: 'http://localhost:4173',
		reuseExistingServer: !process.env.CI,
		timeout: 120_000
	},
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 900 } } },
		{ name: 'phone', use: { ...devices['Pixel 7'] } }
	]
});
