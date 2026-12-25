// Dev-only E2E test for the "add to notes" flow in the open Obsidian window.
import { evaluate, closeCdp } from './cdp.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(desc, expr, timeout = 60000) {
	const start = Date.now();
	let last = null;
	while (Date.now() - start < timeout) {
		last = await evaluate(expr);
		if (last) return last;
		await sleep(300);
	}
	throw new Error(`Timeout waiting for: ${desc}. last=${JSON.stringify(last)}`);
}

try {
	// Prepare target note
	await evaluate(`(async () => {
		const p = app.plugins.plugins['ai-notes-assistant'];
		p.settings.baseUrl = 'http://127.0.0.1:8765/v1';
		await p.saveSettings();
		const old = app.vault.getAbstractFileByPath('_ai_test_target.md');
		if (old) await app.vault.delete(old, true);
		await app.vault.create('_ai_test_target.md', '# Тестовая заметка\\n\\nЗдесь пока пусто.\\n');
		return 'prepared';
	})()`);

	// Open builder command
	await evaluate(`app.commands.executeCommandById('ai-notes-assistant:open-notes-builder')`);
	await waitFor('process modal', `!!document.querySelector('.ai-notes-modal .ai-notes-source')`);
	await sleep(200);

	// Fill source, choose checklist, click generate
	await evaluate(`(() => {
		const m = document.querySelector('.ai-notes-modal');
		const ta = m.querySelector('.ai-notes-source');
		ta.value = 'Надо заказать упаковку у поставщика до пятницы, проверить остатки на складе и обсудить с логистом доставку нового товара.';
		const sel = m.querySelector('select');
		sel.value = 'checklist';
		sel.dispatchEvent(new Event('change', { bubbles: true }));
		const btn = [...m.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Сгенерировать');
		btn.click();
		return true;
	})()`);

	// Wait for result or error
	let result = null;
	const start = Date.now();
	while (Date.now() - start < 90000) {
		const state = await evaluate(`(() => {
			const m = document.querySelector('.ai-notes-modal');
			if (!m) return null;
			const res = m.querySelector('.ai-notes-result');
			const err = m.querySelector('.ai-notes-error');
			return { hasResult: !!res, result: res ? res.value : null, error: err ? err.textContent : null };
		})()`);
		if (state && state.hasResult) {
			result = state;
			break;
		}
		if (state && state.error && state.error.trim()) {
			throw new Error('Generation error in modal: ' + state.error);
		}
		await sleep(400);
	}
	if (!result) throw new Error('Result modal did not open');
	console.log('Generated result:\n' + result.result);

	// Pick target note
	await evaluate(`(() => {
		const m = document.querySelector('.ai-notes-modal');
		const btn = [...m.querySelectorAll('button')].find((b) => b.textContent.includes('Выбрать заметку'));
		btn.click();
		return true;
	})()`);
	await waitFor('note picker input', `!!document.querySelector('.prompt-input')`);
	await evaluate(`(() => {
		const inp = document.querySelector('.prompt-input');
		inp.value = '_ai_test_target';
		inp.dispatchEvent(new Event('input', { bubbles: true }));
		return true;
	})()`);
	await sleep(500);
	const suggestions = await evaluate(
		`[...document.querySelectorAll('.suggestion-item')].slice(0, 8).map((e) => e.textContent.trim())`,
	);
	console.log('Picker suggestions:', JSON.stringify(suggestions));
	const clicked = await evaluate(`(() => {
		const items = [...document.querySelectorAll('.suggestion-item')];
		const el = items.find((e) => e.textContent.includes('_ai_test_target'));
		if (!el) return false;
		el.click();
		return true;
	})()`);
	if (!clicked) throw new Error('Target suggestion not found');

	await waitFor(
		'target selected',
		`(() => { const l = document.querySelector('.ai-notes-target-label'); return l && l.textContent.includes('_ai_test_target'); })()`,
	);
	const targetLabel = await evaluate(`document.querySelector('.ai-notes-target-label').textContent`);
	console.log('Target label:', targetLabel);

	// Insert
	await evaluate(`(() => {
		const m = document.querySelector('.ai-notes-modal');
		const btn = [...m.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Добавить в заметку');
		if (!btn || btn.disabled) return false;
		btn.click();
		return true;
	})()`);
	await sleep(900);
	const content = await evaluate(`(async () => await app.vault.adapter.read('_ai_test_target.md'))()`);
	console.log('--- target note after insert ---\n' + content);
	const ok = /## ИИ: Чек-лист — \d{2}\.\d{2}\.\d{4} \d{2}:\d{2}/.test(content) && /- \[ \]/.test(content);
	console.log('CHECKLIST_E2E_OK=' + ok);
	process.exitCode = ok ? 0 : 1;
} catch (e) {
	console.error('E2E failed:', e.message || e);
	process.exitCode = 1;
} finally {
	closeCdp();
	setTimeout(() => process.exit(process.exitCode ?? 0), 100);
}
