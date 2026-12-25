import { defineConfig, globalIgnores } from 'eslint/config';
import obsidianmd from 'eslint-plugin-obsidianmd';

export default defineConfig([
	globalIgnores([
		'node_modules',
		'dist',
		'main.js',
		'tests',
		'scripts',
		'docs',
		'test-results',
		'playwright-report',
		'esbuild.config.mjs',
		'vitest.config.mts',
		'playwright.config.ts',
	]),
	...obsidianmd.configs.recommended,
	{
		languageOptions: {
			parserOptions: {
				projectService: {
					allowDefaultProject: ['eslint.config.*'],
				},
				tsconfigRootDir: import.meta.dirname,
			},
		},
	},
]);
