import { defineConfig } from '@playwright/test';

export default defineConfig({
	testDir: './tests/e2e',
	testMatch: '**/*.spec.ts',
	timeout: 60000,
	expect: { timeout: 12000 },
	fullyParallel: false,
	workers: 1,
	reporter: [['list']],
	use: {
		baseURL: 'http://127.0.0.1:4173',
		headless: true,
		channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
		viewport: { width: 1280, height: 900 },
		trace: 'retain-on-failure',
	},
	webServer: {
		command: 'node tests/e2e/server.mjs',
		url: 'http://127.0.0.1:4173/__health',
		reuseExistingServer: !process.env.CI,
		timeout: 30000,
	},
});
