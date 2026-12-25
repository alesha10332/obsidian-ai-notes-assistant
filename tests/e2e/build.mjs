import esbuild from 'esbuild';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = path.join(root, 'tests', 'e2e', 'dist');
fs.mkdirSync(outDir, { recursive: true });

await esbuild.build({
	entryPoints: [path.join(root, 'tests', 'e2e', 'harness.ts')],
	bundle: true,
	format: 'iife',
	target: 'es2020',
	outfile: path.join(outDir, 'harness.js'),
	alias: {
		obsidian: path.join(root, 'tests', 'e2e', 'mock-obsidian.ts'),
	},
	logLevel: 'info',
});
