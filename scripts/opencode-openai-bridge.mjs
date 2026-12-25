#!/usr/bin/env node
/**
 * OpenCode -> OpenAI-compatible bridge for AI Notes Assistant.
 *
 * Listens on 127.0.0.1:8765 by default and serves:
 *   GET  /health
 *   GET  /v1/models
 *   POST /v1/chat/completions   (JSON or SSE when "stream": true)
 *
 * Security:
 *   - Binds to localhost only.
 *   - Browser CORS is restricted to Obsidian origins; requests with any other
 *     Origin header are rejected (so random websites cannot spend your quota).
 *   - By default the bridge runs OpenCode with a dedicated text-only agent
 *     "ai-notes" (all tool permissions denied) in a temporary project folder.
 *
 * Environment variables (all optional):
 *   OPENCODE_BRIDGE_PORT=8765
 *   OPENCODE_BRIDGE_HOST=127.0.0.1
 *   OPENCODE_BRIDGE_MODEL=provider/model   (otherwise OpenCode default model)
 *   OPENCODE_BRIDGE_AGENT=agent-name       (advanced: use your own agent, skips safe temp agent)
 *   OPENCODE_BRIDGE_CWD=C:\some\folder     (with OPENCODE_BRIDGE_AGENT)
 *   OPENCODE_BRIDGE_CONCURRENCY=2
 *   OPENCODE_BIN=C:\path\to\opencode.exe
 *   OPENCODE_BRIDGE_TIMEOUT_MS=180000
 */
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const HOST = process.env.OPENCODE_BRIDGE_HOST || '127.0.0.1';
const PORT = Number(process.env.OPENCODE_BRIDGE_PORT || 8765);
const TIMEOUT_MS = Number(process.env.OPENCODE_BRIDGE_TIMEOUT_MS || 180000);
const MODEL = process.env.OPENCODE_BRIDGE_MODEL || '';
const CUSTOM_AGENT = process.env.OPENCODE_BRIDGE_AGENT || '';
const MAX_CONCURRENCY = Math.max(1, Number(process.env.OPENCODE_BRIDGE_CONCURRENCY || 2));
const MAX_BODY = 5 * 1024 * 1024;

const ALLOWED_ORIGINS = new Set([
	'app://obsidian.md',
	'capacitor://localhost',
	'http://localhost',
	'https://localhost',
]);

const SAFE_AGENT_NAME = 'ai-notes';
const SAFE_AGENT_MD = `---
description: Text-only assistant for AI Notes Assistant (tools disabled)
mode: primary
permissions:
  - action: "*"
    resource: "*"
    effect: deny
---
You are a helpful text assistant inside the AI Notes Assistant Obsidian plugin.
Follow the system and user instructions in the prompt. Answer directly with text only.
Never use tools; no tools are available.
`;

let tempProjectDir = null;
let agentName = SAFE_AGENT_NAME;
let workDir = process.cwd();
let safeAgent = true;

function prepareProject() {
	if (CUSTOM_AGENT) {
		safeAgent = false;
		agentName = CUSTOM_AGENT;
		workDir = process.env.OPENCODE_BRIDGE_CWD || process.cwd();
		return;
	}
	tempProjectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-notes-opencode-'));
	const agentsDir = path.join(tempProjectDir, '.opencode', 'agents');
	fs.mkdirSync(agentsDir, { recursive: true });
	fs.writeFileSync(path.join(agentsDir, `${SAFE_AGENT_NAME}.md`), SAFE_AGENT_MD, 'utf8');
	workDir = tempProjectDir;
	agentName = SAFE_AGENT_NAME;
	safeAgent = true;
}

function cleanup() {
	if (!tempProjectDir) return;
	try {
		fs.rmSync(tempProjectDir, { recursive: true, force: true });
	} catch {
		// ignore
	}
	tempProjectDir = null;
}

function resolveOpencodeBin() {
	if (process.env.OPENCODE_BIN) return process.env.OPENCODE_BIN;
	const candidates = [];
	if (process.env.APPDATA) {
		candidates.push(path.join(process.env.APPDATA, 'npm', 'node_modules', '@opencode', 'cli', 'bin', 'opencode.exe'));
	}
	if (process.env.npm_config_prefix) {
		candidates.push(path.join(process.env.npm_config_prefix, 'node_modules', '@opencode', 'cli', 'bin', 'opencode.exe'));
	}
	candidates.push(path.join(path.dirname(process.execPath), 'node_modules', '@opencode', 'cli', 'bin', 'opencode.exe'));
	candidates.push('/usr/local/lib/node_modules/@opencode/cli/bin/opencode');
	candidates.push('/opt/homebrew/lib/node_modules/@opencode/cli/bin/opencode');
	for (const candidate of candidates) {
		try {
			if (fs.existsSync(candidate)) return candidate;
		} catch {
			// ignore
		}
	}
	// Try PATH lookup for an executable / script.
	const dirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
	const names = process.platform === 'win32' ? ['opencode.exe'] : ['opencode'];
	for (const dir of dirs) {
		for (const name of names) {
			const candidate = path.join(dir, name);
			try {
				if (fs.existsSync(candidate)) return candidate;
			} catch {
				// ignore
			}
		}
	}
	return process.platform === 'win32' ? 'opencode.cmd' : 'opencode';
}

const OPENCODE_BIN = resolveOpencodeBin();

function contentToText(content) {
	if (typeof content === 'string') return content;
	if (Array.isArray(content)) {
		return content
			.map((part) => {
				if (typeof part === 'string') return part;
				if (part && typeof part === 'object' && typeof part.text === 'string') return part.text;
				return '';
			})
			.join('\n');
	}
	if (content == null) return '';
	return JSON.stringify(content);
}

function messagesToPrompt(messages) {
	const system = messages
		.filter((m) => m && m.role === 'system')
		.map((m) => contentToText(m.content))
		.filter(Boolean)
		.join('\n\n');
	const dialog = messages
		.filter((m) => m && m.role !== 'system')
		.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', text: contentToText(m.content) }))
		.filter((m) => m.text);
	if (dialog.length === 0) return system;
	if (dialog.length === 1 && dialog[0].role === 'user') {
		return system ? `${system}\n\n${dialog[0].text}` : dialog[0].text;
	}
	const lines = [];
	if (system) lines.push(system, '');
	lines.push('Conversation history (for context):');
	for (const m of dialog.slice(0, -1)) {
		lines.push(`${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.text}`);
	}
	lines.push('', 'Answer the last user message:', '');
	lines.push(dialog[dialog.length - 1].text);
	return lines.join('\n');
}

function extractText(stdout) {
	const parts = [];
	let parsedAny = false;
	for (const rawLine of stdout.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line.startsWith('{')) continue;
		try {
			const event = JSON.parse(line);
			parsedAny = true;
			if (event && event.type === 'text') {
				const text = event.part && typeof event.part.text === 'string' ? event.part.text : '';
				if (text) parts.push(text);
			}
		} catch {
			// ignore non-JSON lines
		}
	}
	if (parts.length > 0) return parts.map((p) => p.trim()).filter(Boolean).join('\n').trim();
	const plain = stdout.trim();
	if (!parsedAny && plain) return plain;
	return '';
}

function runOpencode(prompt) {
	return new Promise((resolve, reject) => {
		const args = ['run', '--format', 'json', '--archived', '--title', 'AI Notes', '--agent', agentName];
		if (MODEL) args.push('--model', MODEL);
		args.push(prompt);

		let child;
		try {
			child = spawn(OPENCODE_BIN, args, {
				cwd: workDir,
				env: { ...process.env },
				stdio: ['ignore', 'pipe', 'pipe'],
				windowsHide: true,
			});
		} catch (e) {
			reject(new Error(`Could not start OpenCode (${OPENCODE_BIN}): ${e.message}`));
			return;
		}

		let stdout = '';
		let stderr = '';
		let finished = false;
		const timer = setTimeout(() => {
			if (finished) return;
			finished = true;
			try {
				child.kill();
			} catch {
				// ignore
			}
			reject(new Error(`OpenCode did not respond within ${Math.round(TIMEOUT_MS / 1000)} s.`));
		}, TIMEOUT_MS);

		child.stdout.setEncoding('utf8');
		child.stderr.setEncoding('utf8');
		child.stdout.on('data', (d) => {
			stdout += d;
			if (stdout.length > 4_000_000) stdout = stdout.slice(-4_000_000);
		});
		child.stderr.on('data', (d) => {
			stderr += d;
			if (stderr.length > 200_000) stderr = stderr.slice(-200_000);
		});
		child.on('error', (err) => {
			if (finished) return;
			finished = true;
			clearTimeout(timer);
			reject(
				new Error(
					`Could not start OpenCode (${OPENCODE_BIN}): ${err.message}. Install OpenCode CLI or set OPENCODE_BIN.`,
				),
			);
		});
		child.on('close', (code) => {
			if (finished) return;
			finished = true;
			clearTimeout(timer);
			if (code !== 0) {
				reject(new Error(`OpenCode exited with code ${code}: ${(stderr || stdout).trim().slice(-900)}`));
				return;
			}
			const text = extractText(stdout);
			if (!text) {
				reject(new Error(`OpenCode returned no text. ${stderr.trim().slice(-400)}`));
				return;
			}
			resolve(text);
		});
	});
}

// Simple FIFO concurrency limiter.
let activeCount = 0;
const queue = [];
function drainQueue() {
	while (activeCount < MAX_CONCURRENCY && queue.length > 0) {
		const item = queue.shift();
		activeCount++;
		Promise.resolve()
			.then(item.task)
			.then(item.resolve, item.reject)
			.finally(() => {
				activeCount--;
				drainQueue();
			});
	}
}
function enqueue(task) {
	return new Promise((resolve, reject) => {
		queue.push({ task, resolve, reject });
		drainQueue();
	});
}

function sendJson(res, status, payload) {
	const body = JSON.stringify(payload);
	res.writeHead(status, {
		'Content-Type': 'application/json; charset=utf-8',
		'Content-Length': Buffer.byteLength(body),
	});
	res.end(body);
}

function readBody(req) {
	return new Promise((resolve, reject) => {
		let size = 0;
		const chunks = [];
		req.on('data', (chunk) => {
			size += chunk.length;
			if (size > MAX_BODY) {
				reject(new Error('Request body is too large.'));
				req.destroy();
				return;
			}
			chunks.push(chunk);
		});
		req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
		req.on('error', reject);
	});
}

function sendStreamedCompletion(res, payload, text) {
	res.writeHead(200, {
		'Content-Type': 'text/event-stream; charset=utf-8',
		'Cache-Control': 'no-cache',
		Connection: 'keep-alive',
	});
	const chunkBase = {
		id: payload.id,
		object: 'chat.completion.chunk',
		created: payload.created,
		model: payload.model,
	};
	res.write(
		`data: ${JSON.stringify({
			...chunkBase,
			choices: [{ index: 0, delta: { role: 'assistant', content: text }, finish_reason: null }],
		})}\n\n`,
	);
	res.write(
		`data: ${JSON.stringify({
			...chunkBase,
			choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
		})}\n\n`,
	);
	res.write('data: [DONE]\n\n');
	res.end();
}

prepareProject();

const server = http.createServer(async (req, res) => {
	const origin = req.headers.origin;
	if (origin && ALLOWED_ORIGINS.has(origin)) {
		res.setHeader('Access-Control-Allow-Origin', origin);
		res.setHeader('Vary', 'Origin');
		res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
		res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
	}

	let pathname = '/';
	try {
		pathname = new URL(req.url || '/', `http://${HOST}:${PORT}`).pathname.replace(/\/+$/, '') || '/';
	} catch {
		// keep '/'
	}

	if (req.method === 'OPTIONS') {
		if (origin && !ALLOWED_ORIGINS.has(origin)) {
			res.writeHead(403);
			res.end();
			return;
		}
		res.writeHead(204);
		res.end();
		return;
	}

	// Block cross-origin browser requests from unknown sites (simple POSTs bypass preflight).
	if (origin && !ALLOWED_ORIGINS.has(origin)) {
		sendJson(res, 403, { error: { message: 'Origin not allowed. Only Obsidian clients may use this bridge.' } });
		return;
	}

	try {
		if (req.method === 'GET' && (pathname === '/' || pathname === '/health')) {
			sendJson(res, 200, {
				ok: true,
				service: 'opencode-openai-bridge',
				opencode_bin: OPENCODE_BIN,
				model: MODEL || '(OpenCode default)',
				agent: agentName,
				safe_agent: safeAgent,
			});
			return;
		}
		if (req.method === 'GET' && (pathname === '/v1/models' || pathname === '/models')) {
			sendJson(res, 200, {
				object: 'list',
				data: [{ id: MODEL || 'opencode', object: 'model', owned_by: 'opencode', created: 0 }],
			});
			return;
		}
		if (req.method === 'POST' && (pathname === '/v1/chat/completions' || pathname === '/chat/completions')) {
			const raw = await readBody(req);
			let body;
			try {
				body = JSON.parse(raw);
			} catch {
				sendJson(res, 400, { error: { message: 'Invalid JSON body.' } });
				return;
			}
			const messages = Array.isArray(body.messages) ? body.messages : [];
			if (messages.length === 0) {
				sendJson(res, 400, { error: { message: 'messages field is required.' } });
				return;
			}
			const prompt = messagesToPrompt(messages);
			const started = Date.now();
			const text = await enqueue(() => runOpencode(prompt));
			const modelName = body.model || MODEL || 'opencode';
			const payload = {
				id: `chatcmpl-${Date.now()}`,
				object: 'chat.completion',
				created: Math.floor(Date.now() / 1000),
				model: modelName,
				choices: [
					{
						index: 0,
						message: { role: 'assistant', content: text },
						finish_reason: 'stop',
					},
				],
				usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
				_bridge: { elapsed_ms: Date.now() - started, agent: agentName, safe_agent: safeAgent },
			};
			if (body.stream === true) {
				sendStreamedCompletion(res, payload, text);
			} else {
				sendJson(res, 200, payload);
			}
			return;
		}
		sendJson(res, 404, { error: { message: `Not found: ${req.method} ${pathname}` } });
	} catch (e) {
		const message = e && e.message ? e.message : String(e);
		console.error(`[bridge] error: ${message}`);
		try {
			sendJson(res, 500, { error: { message } });
		} catch {
			// response may already be closed
		}
	}
});

server.listen(PORT, HOST, () => {
	console.log('OpenCode bridge for AI Notes Assistant is running');
	console.log(`  URL:       http://${HOST}:${PORT}/v1`);
	console.log(`  OpenCode:  ${OPENCODE_BIN}`);
	console.log(`  Agent:     ${agentName}${safeAgent ? ' (built-in safe text-only agent, tools denied)' : ' (custom agent)'}`);
	console.log(`  Model:     ${MODEL || '(OpenCode default)'}`);
	console.log(`  Timeout:   ${Math.round(TIMEOUT_MS / 1000)} s | concurrency: ${MAX_CONCURRENCY}`);
	console.log('Stop: Ctrl+C');
});

function shutdown() {
	try {
		server.close();
	} catch {
		// ignore
	}
	cleanup();
	process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('exit', cleanup);
