#!/usr/bin/env node
/**
 * Standalone server for Playwright E2E:
 *  - serves the harness page and the plugin styles
 *  - implements mock /v1/models, /v1/chat/completions (JSON + SSE), /v1/embeddings
 *  - exposes /__stats, /__reset, /__health for tests
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = Number(process.env.E2E_PORT || 4173);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const stats = { chatCalls: 0, embeddingCalls: 0, streamCalls: 0, lastChatBody: null };

function contentText(content) {
	if (typeof content === 'string') return content;
	if (Array.isArray(content)) {
		return content
			.map((p) => (typeof p === 'string' ? p : typeof p?.text === 'string' ? p.text : ''))
			.join('');
	}
	return content == null ? '' : JSON.stringify(content);
}

function splitChunks(text, size) {
	const out = [];
	for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
	return out.length ? out : [''];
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
		const chunks = [];
		req.on('data', (c) => chunks.push(c));
		req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
		req.on('error', reject);
	});
}

function makeEmbedding(text) {
	const dim = 16;
	const vec = new Array(dim).fill(0);
	const words = String(text).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
	for (const word of words) {
		let hash = 0;
		for (let i = 0; i < word.length; i++) hash = (hash * 31 + word.charCodeAt(i)) >>> 0;
		vec[hash % dim] += 1;
	}
	const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
	return vec.map((v) => v / norm);
}

function buildChatReply(body) {
	const messages = Array.isArray(body.messages) ? body.messages : [];
	const system = messages.filter((m) => m.role === 'system').map((m) => contentText(m.content)).join('\n');
	const lastUser = [...messages].reverse().find((m) => m.role === 'user');
	const user = lastUser ? contentText(lastUser.content) : '';
	const isGeneration =
		system.includes('ready-to-paste Markdown') ||
		system.includes('готовый Markdown') ||
		user.includes('Format:') ||
		user.includes('Формат:');
	if (isGeneration) {
		let content = '### Custom result\n\n- Point one\n- Point two';
		if (user.includes('Checklist') || user.includes('Чек-лист')) {
			content = '### Plan\n\n- [ ] First action\n- [ ] Second action';
		} else if (user.includes('Ideas') || user.includes('Идеи')) {
			content = '- **Idea A** — first idea\n- **Idea B** — second idea';
		} else if (user.includes('Summary') || user.includes('Конспект')) {
			content = '### Brief\n\nShort summary.';
		}
		return { content, slow: user.includes('SLOW_TEST'), isGeneration };
	}
	let content = 'Mock answer about the notes.';
	const ctxMatch = system.match(/(?:Context from notes:|Контекст из заметок:)\s*([\s\S]*)/);
	if (ctxMatch && !system.includes('No note context provided') && !system.includes('Контекст из заметок не предоставлен')) {
		const excerpt = ctxMatch[1].replace(/\s+/g, ' ').trim().slice(0, 140);
		if (excerpt) content += ` Context: ${excerpt}`;
	}
	const slow = user.includes('SLOW_STREAM');
	if (slow) {
		content = `Streaming start. ${Array.from({ length: 36 }, (_, i) => `part${i + 1}`).join(' ')} done.`;
	}
	return { content, slow, isGeneration };
}

async function streamCompletion(res, content, chunkSize, delayMs) {
	res.writeHead(200, {
		'Content-Type': 'text/event-stream; charset=utf-8',
		'Cache-Control': 'no-cache',
		Connection: 'keep-alive',
	});
	const id = `chatcmpl-${Date.now()}`;
	const created = Math.floor(Date.now() / 1000);
	const model = 'mock-model';
	for (const chunk of splitChunks(content, chunkSize)) {
		if (res.destroyed || res.writableEnded) return;
		res.write(
			`data: ${JSON.stringify({
				id,
				object: 'chat.completion.chunk',
				created,
				model,
				choices: [{ index: 0, delta: { content: chunk }, finish_reason: null }],
			})}\n\n`,
		);
		await sleep(delayMs);
	}
	if (res.destroyed || res.writableEnded) return;
	res.write(
		`data: ${JSON.stringify({
			id,
			object: 'chat.completion.chunk',
			created,
			model,
			choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
		})}\n\n`,
	);
	res.write('data: [DONE]\n\n');
	res.end();
}

const server = http.createServer(async (req, res) => {
	const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
	const pathname = url.pathname;
	try {
		if (req.method === 'GET' && pathname === '/__health') {
			res.writeHead(200, { 'Content-Type': 'text/plain' });
			res.end('ok');
			return;
		}
		if (req.method === 'GET' && pathname === '/__stats') {
			sendJson(res, 200, stats);
			return;
		}
		if (req.method === 'POST' && pathname === '/__reset') {
			stats.chatCalls = 0;
			stats.embeddingCalls = 0;
			stats.streamCalls = 0;
			stats.lastChatBody = null;
			sendJson(res, 200, { ok: true });
			return;
		}
		if (req.method === 'POST' && pathname === '/v1/chat/completions') {
			const raw = await readBody(req);
			let body = {};
			try {
				body = JSON.parse(raw);
			} catch {
				sendJson(res, 400, { error: { message: 'Invalid JSON' } });
				return;
			}
			stats.chatCalls++;
			stats.lastChatBody = body;
			if (body.stream === true) stats.streamCalls++;
			const { content, slow } = buildChatReply(body);
			if (body.stream === true) {
				await streamCompletion(res, content, slow ? 10 : 16, slow ? 110 : 12);
				return;
			}
			if (slow) await sleep(300);
			sendJson(res, 200, {
				id: `chatcmpl-${Date.now()}`,
				object: 'chat.completion',
				created: Math.floor(Date.now() / 1000),
				model: body.model || 'mock-model',
				choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
				usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
			});
			return;
		}
		if (req.method === 'POST' && pathname === '/v1/embeddings') {
			const raw = await readBody(req);
			const body = JSON.parse(raw || '{}');
			stats.embeddingCalls++;
			const inputs = Array.isArray(body.input) ? body.input : [String(body.input ?? '')];
			sendJson(res, 200, {
				object: 'list',
				model: body.model || 'mock-embedding',
				data: inputs.map((text, index) => ({ object: 'embedding', index, embedding: makeEmbedding(text) })),
			});
			return;
		}
		if (req.method === 'GET' && pathname === '/v1/models') {
			sendJson(res, 200, { object: 'list', data: [{ id: 'mock-model', object: 'model', owned_by: 'mock' }] });
			return;
		}

		// Static files
		const files = {
			'/': ['tests/e2e/index.html', 'text/html; charset=utf-8'],
			'/index.html': ['tests/e2e/index.html', 'text/html; charset=utf-8'],
			'/harness.js': ['tests/e2e/dist/harness.js', 'text/javascript; charset=utf-8'],
			'/styles.css': ['styles.css', 'text/css; charset=utf-8'],
		};
		const entry = files[pathname];
		if (req.method === 'GET' && entry) {
			const full = path.join(root, entry[0]);
			if (!fs.existsSync(full)) {
				res.writeHead(404, { 'Content-Type': 'text/plain' });
				res.end(`Missing ${entry[0]}. Run: npm run build:e2e`);
				return;
			}
			const data = fs.readFileSync(full);
			res.writeHead(200, { 'Content-Type': entry[1], 'Content-Length': data.length });
			res.end(data);
			return;
		}
		res.writeHead(404, { 'Content-Type': 'text/plain' });
		res.end('Not found');
	} catch (e) {
		res.writeHead(500, { 'Content-Type': 'application/json' });
		res.end(JSON.stringify({ error: { message: String(e?.message || e) } }));
	}
});

server.listen(PORT, '127.0.0.1', () => {
	console.log(`E2E server: http://127.0.0.1:${PORT}`);
});
