// Dev-only E2E test for the vault chat in the open Obsidian window.
import { evaluate, send, closeCdp } from './cdp.mjs';
import fs from 'node:fs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
	// Open chat view
	await evaluate(`app.commands.executeCommandById('ai-notes-assistant:open-chat')`);
	await sleep(700);
	const opened = await evaluate(`!!document.querySelector('.ai-chat .ai-chat-input')`);
	console.log('chat view opened:', opened);
	if (!opened) throw new Error('Chat view did not open');

	// Vault mode
	await evaluate(`(() => {
		const sel = document.querySelector('.ai-chat-context-select');
		sel.value = 'vault';
		sel.dispatchEvent(new Event('change', { bubbles: true }));
		const input = document.querySelector('.ai-chat-input');
		input.value = 'Расскажи про вампиров и их природу. Кратко, 3–5 пунктов.';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		const btn = document.querySelector('.ai-chat-send');
		btn.click();
		return true;
	})()`);

	// Wait for assistant message
	let state = null;
	const start = Date.now();
	while (Date.now() - start < 150000) {
		state = await evaluate(`(() => {
			const p = app.plugins.plugins['ai-notes-assistant'];
			const msgs = p.chatHistory;
			const last = msgs[msgs.length - 1];
			return {
				count: msgs.length,
				role: last ? last.role : null,
				error: !!(last && last.error),
				content: last ? last.content : '',
				sources: last && last.sources ? last.sources : [],
				typing: !!document.querySelector('.ai-chat-typing'),
				busy: document.querySelector('.ai-chat-send')?.disabled ?? false
			};
		})()`);
		if (state.role === 'assistant' && !state.typing && !state.busy) break;
		await sleep(500);
	}
	if (!state || state.role !== 'assistant') throw new Error('No assistant reply received');
	console.log('messages:', state.count, '| error:', state.error);
	console.log('sources:', JSON.stringify(state.sources));
	console.log('--- assistant reply ---\n' + state.content.slice(0, 2200));

	const hint = await evaluate(`document.querySelector('.ai-chat-context-hint')?.textContent`);
	console.log('context hint:', hint);

	// screenshot (viewport of Obsidian window)
	try {
		const shot = await send('Page.captureScreenshot', { format: 'png' });
		fs.writeFileSync(process.env.TEMP + '\\ai-chat-e2e.png', Buffer.from(shot.data, 'base64'));
		console.log('screenshot: ' + process.env.TEMP + '\\ai-chat-e2e.png');
	} catch (e) {
		console.log('screenshot failed:', e.message);
	}

	const ok = !state.error && state.content.length > 20 && state.sources && state.sources.length > 0;
	console.log('CHAT_E2E_OK=' + ok);
	process.exitCode = ok ? 0 : 1;
} catch (e) {
	console.error('CHAT E2E failed:', e.message || e);
	process.exitCode = 1;
} finally {
	closeCdp();
	setTimeout(() => process.exit(process.exitCode ?? 0), 100);
}
