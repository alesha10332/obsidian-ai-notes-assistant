// Minimal CDP client for Obsidian E2E checks (dev only).
// Usage: node cdp.mjs "<javascript expression>"  (or import functions in another script)
const targets = await (await fetch('http://127.0.0.1:9222/json/list')).json();
const titleFilter = process.env.CDP_TITLE || '';
const pages = targets.filter(
	(t) => t.type === 'page' && (titleFilter.startsWith('Настройки') || !(t.title || '').startsWith('Настройки')),
);
const page = titleFilter ? pages.find((t) => (t.title || '').includes(titleFilter)) : pages[0];
if (!page) {
	console.error('No page target' + (titleFilter ? ` matching "${titleFilter}"` : '') + '; pages: ' + pages.map((p) => p.title).join(' | '));
	process.exit(1);
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
let nextId = 1;
const pending = new Map();
ws.addEventListener('message', (ev) => {
	const msg = JSON.parse(ev.data);
	if (msg.id && pending.has(msg.id)) {
		const { resolve, reject } = pending.get(msg.id);
		pending.delete(msg.id);
		if (msg.error) reject(new Error(JSON.stringify(msg.error)));
		else resolve(msg.result);
	}
});
await new Promise((resolve, reject) => {
	ws.addEventListener('open', resolve);
	ws.addEventListener('error', reject);
});
function send(method, params = {}) {
	const id = nextId++;
	return new Promise((resolve, reject) => {
		pending.set(id, { resolve, reject });
		ws.send(JSON.stringify({ id, method, params }));
	});
}
async function evaluate(expression) {
	const res = await send('Runtime.evaluate', {
		expression,
		awaitPromise: true,
		returnByValue: true,
		userGesture: true,
	});
	if (res.exceptionDetails) {
		throw new Error('JS exception: ' + JSON.stringify(res.exceptionDetails.exception?.description || res.exceptionDetails.text));
	}
	return res.result?.value;
}
export { send, evaluate };
export function closeCdp() {
	ws.close();
}

const expr = process.argv[2];
if (expr) {
	try {
		const value = await evaluate(expr);
		console.log(typeof value === 'string' ? value : JSON.stringify(value, null, 2));
	} catch (e) {
		console.error(String(e.message || e));
		process.exitCode = 1;
	}
	ws.close();
}
