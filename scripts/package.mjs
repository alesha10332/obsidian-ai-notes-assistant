#!/usr/bin/env node
/**
 * Packages the plugin into dist/ and a shareable ZIP.
 * Usage: npm run package
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const version = manifest.version || pkg.version;
if (manifest.version !== pkg.version) {
	console.warn(`Warning: package.json version (${pkg.version}) differs from manifest.json (${manifest.version}); using manifest version ${version}.`);
}

for (const required of ['main.js', 'manifest.json', 'styles.css', 'README.md', 'README.ru.md', 'CHANGELOG.md', 'LICENSE']) {
	if (!fs.existsSync(path.join(root, required))) {
		console.error(`Missing file ${required}. Run: npm run build`);
		process.exit(1);
	}
}

const dist = path.join(root, 'dist');
const pluginDir = path.join(dist, 'ai-notes-assistant');
const bridgeDir = path.join(dist, 'opencode-bridge');
const docsDir = path.join(dist, 'docs', 'screenshots');
fs.rmSync(pluginDir, { recursive: true, force: true });
fs.rmSync(bridgeDir, { recursive: true, force: true });
fs.rmSync(path.join(dist, 'docs'), { recursive: true, force: true });
for (const entry of fs.existsSync(dist) ? fs.readdirSync(dist) : []) {
	if (/^ai-notes-assistant-.*\.zip$/.test(entry)) fs.rmSync(path.join(dist, entry), { force: true });
}
fs.mkdirSync(pluginDir, { recursive: true });
fs.mkdirSync(bridgeDir, { recursive: true });
fs.mkdirSync(docsDir, { recursive: true });

for (const file of ['main.js', 'manifest.json', 'styles.css']) {
	fs.copyFileSync(path.join(root, file), path.join(pluginDir, file));
}
for (const file of ['opencode-openai-bridge.mjs', 'start-bridge.cmd']) {
	fs.copyFileSync(path.join(root, 'scripts', file), path.join(bridgeDir, file));
}
for (const file of ['README.md', 'README.ru.md', 'CHANGELOG.md', 'LICENSE']) {
	fs.copyFileSync(path.join(root, file), path.join(dist, file));
}
const screenshots = path.join(root, 'docs', 'screenshots');
if (fs.existsSync(screenshots)) {
	for (const file of fs.readdirSync(screenshots)) {
		if (file.endsWith('.png')) fs.copyFileSync(path.join(screenshots, file), path.join(docsDir, file));
	}
} else {
	fs.rmSync(path.join(dist, 'docs'), { recursive: true, force: true });
}

const zipPath = path.join(dist, `ai-notes-assistant-${version}.zip`);
const items = ['ai-notes-assistant', 'opencode-bridge', 'README.md', 'README.ru.md', 'CHANGELOG.md', 'LICENSE'];
if (fs.existsSync(path.join(dist, 'docs'))) items.push('docs');

let result;
if (process.platform === 'win32') {
	const paths = items.map((item) => `'${path.join(dist, item)}'`).join(',');
	result = spawnSync(
		'powershell',
		['-NoProfile', '-Command', `Compress-Archive -Path ${paths} -DestinationPath '${zipPath}' -Force`],
		{ stdio: 'inherit' },
	);
} else {
	result = spawnSync('zip', ['-r', zipPath, ...items], { cwd: dist, stdio: 'inherit' });
}
if (result.status !== 0) {
	console.error('Failed to create ZIP.');
	process.exit(result.status ?? 1);
}
console.log(`Done: ${zipPath}`);
console.log(`Plugin folder: ${pluginDir}`);
console.log(`OpenCode bridge: ${bridgeDir}`);
