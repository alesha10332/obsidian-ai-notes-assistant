#!/usr/bin/env node
/**
 * Dev-only mock OpenAI-compatible server for testing AI Notes Assistant without an API key.
 * Supports JSON and SSE streaming.
 * Usage: node scripts/dev/mock-openai-server.mjs   (http://127.0.0.1:8799/v1)
 */
import http from 'node:http';

const PORT = Number(process.env.MOCK_PORT || 8799);
const ALLOWED_ORIGINS = new Set(['app://obsidian.md', 'capacitor://localhost', 'http://localhost', 'https://localhost']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function reply(messages) {
	const system = messages.filter((m) => m.role === 'system').map((m) => String(m.content)).join('\n');
	const last = [...messages].reverse().find((m) => m.role === 'user');
	const user = last ? String(last.content) : '';
	if (user.includes('Формат: Чек-лист') || user.includes('Format: Checklist')) {
		return '### Tasks\n\n- [ ] Review the checklist example\n- [ ] Agree on the next step\n- [ ] Save the result to the note';
	}
	if (user.includes('Формат: Идеи') || user.includes('Format: Ideas')) {
		return '- **Idea one** — short explanation.\n- **Idea two** — another option.\n- **Idea three** — an unexpected twist.';
	}
	if (user.includes('Формат: Конспект') || user.includes('Format: Summary')) {
		return '### Brief\n\nA short summary of the source text.\n\n### Key points\n\n- First point.\n- Second point.';
	}
	if (user.includes('Формат: Своя инструкция') || user.includes('Format: Custom instruction')) {
		return 'Result of the custom instruction (mock).';
	}
	const ctx = system.includes('Контекст из заметок:')
		? system.split('Контекст из заметок:')[1]?.slice(0, 80)?.replace(/\s+/g, ' ') ?? ''
		: '';
	return `Mock reply to: "${user.slice(0, 80)}".${ctx ? ` Context: ${ctx}…` : ''}`;
}

const server = http.createServer((req, res) => {
	const origin = req.headers.origin;
	if (origin && ALLOWED_ORIGINS.has(origin)) {
		res.setHeader('Access-Control-Allow-Origin', origin);
		res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
		res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
		res.setHeader('Vary', 'Origin');
	}
	if (req.method === 'OPTIONS') {
		res.writeHead(origin && !ALLOWED_ORIGINS.has(origin) ? 403 : 204);
		res.end();
		return;
	}
	if (origin && !ALLOWED_ORIGINS.has(origin)) {
		res.writeHead(403, { 'Content-Type': 'application/json' });
		res.end(JSON.stringify({ error: { message: 'Origin not allowed' } }));
		return;
	}
	const send = (status, payload) => {
		const body = JSON.stringify(payload);
		res.writeHead(status, {
			'Content-Type': 'application/json; charset=utf-8',
			'Content-Length': Buffer.byteLength(body),
		});
		res.end(body);
	};
	const pathname = (req.url || '/').split('?')[0].replace(/\/+$/, '') || '/';
	if (req.method === 'GET' && (pathname === '/v1/models' || pathname === '/models')) {
		const body = JSON.stringify({ object: 'list', data: [{ id: 'mock-model', object: 'model', owned_by: 'mock' }] });
		res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
		res.end(body);
		return;
	}
	if (req.method === 'POST' && (pathname === '/v1/chat/completions' || pathname === '/chat/completions')) {
		let raw = '';
		req.on('data', (c) => (raw += c));
		req.on('end', () => {
			void (async () => {
				try {
					const body = JSON.parse(raw);
					const content = reply(Array.isArray(body.messages) ? body.messages : []);
					const model = body.model || 'mock-model';
					if (body.stream === true) {
						res.writeHead(200, {
							'Content-Type': 'text/event-stream; charset=utf-8',
							'Cache-Control': 'no-cache',
							Connection: 'keep-alive',
						});
						const id = `mock-${Date.now()}`;
						const created = Math.floor(Date.now() / 1000);
						const chunks = content.match(/[\s\S]{1,18}/g) ?? [content];
						for (const chunk of chunks) {
							await sleep(25);
							res.write(
								`data: ${JSON.stringify({
									id,
									object: 'chat.completion.chunk',
									created,
									model,
									choices: [{ index: 0, delta: { content: chunk }, finish_reason: null }],
								})}\n\n`,
							);
						}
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
					} else {
						if (JSON.stringify(body.messages).includes('SLOW_TEST')) await sleep(400);
						send(200, {
							id: `mock-${Date.now()}`,
							object: 'chat.completion',
							created: Math.floor(Date.now() / 1000),
							model,
							choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
							usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
						});
					}
				} catch (e) {
					send(400, { error: { message: `Bad request: ${e.message}` } });
				}
			})();
		});
		return;
	}
	send(404, { error: { message: `Not found: ${req.method} ${pathname}` } });
});

server.listen(PORT, '127.0.0.1', () => {
	console.log(`Mock OpenAI server: http://127.0.0.1:${PORT}/v1`);
});
