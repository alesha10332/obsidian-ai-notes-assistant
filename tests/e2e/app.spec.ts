import { expect, test, type Page } from '@playwright/test';

async function clickRibbon(page: Page, icon: string): Promise<void> {
	await page.locator(`.ribbon-btn[data-icon="${icon}"]`).click();
}

async function vaultRead(page: Page, path: string): Promise<string> {
	return await page.evaluate((p) => (window as any).__harness.vault.readFile(p), path);
}

async function vaultList(page: Page): Promise<string[]> {
	return await page.evaluate(() => (window as any).__harness.vault.listFiles());
}

async function runCommand(page: Page, id: string): Promise<void> {
	await page.evaluate((cid) => {
		const cmd = (window as any).__harness.app.commands[`ai-notes-assistant:${cid}`];
		if (!cmd) throw new Error(`Command not found: ${cid}`);
		cmd.callback?.();
	}, id);
}

const TINY_PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nH0AAAAASUVORK5CYII=',
	'base64',
);

test.beforeEach(async ({ page, request }) => {
	await request.post('/__reset');
	await page.addInitScript(() => {
		try {
			window.localStorage.setItem('language', 'en');
		} catch {
			// ignore
		}
	});
	await page.goto('/');
	await page.waitForFunction(() => (window as any).__harness?.ready === true);
});

test('builder: template, checklist generation, pick existing note, insert, regenerate and create new note', async ({
	page,
	request,
}) => {
	await clickRibbon(page, 'sparkles');
	await expect(page.locator('.ai-notes-modal .ai-notes-source')).toBeVisible();

	// Prompt template fills the custom instruction and switches the format.
	await page.locator('.ai-notes-template-select').selectOption('meeting');
	await expect(page.locator('.ai-notes-format-select')).toHaveValue('custom');
	await expect(page.locator('.ai-notes-instruction')).toHaveValue(/meeting notes/i);

	// Back to the checklist preset without extra instructions.
	await page.locator('.ai-notes-format-select').selectOption('checklist');
	await page.locator('.ai-notes-instruction').fill('');
	await page.locator('.ai-notes-source').fill('Call the supplier about packaging.');
	await page.locator('.ai-notes-modal button.mod-cta').click();

	await expect(page.locator('.ai-notes-result-preview')).toBeVisible();
	await expect(page.locator('.ai-notes-result')).toBeHidden();
	await expect(page.locator('.ai-notes-result')).toHaveValue(/\[ \] First action/);

	// Preview is rendered by default; switch to edit, change text, switch back to preview.
	await page.locator('.ai-notes-result-toggle').click();
	await expect(page.locator('.ai-notes-result')).toBeVisible();
	await page.locator('.ai-notes-result').fill('### Plan\n\n- [ ] First action\n- [ ] Edited action');
	await page.locator('.ai-notes-result-toggle').click();
	await expect(page.locator('.ai-notes-result-preview')).toBeVisible();
	await expect(page.locator('.ai-notes-result-preview')).toContainText('Edited action');

	// Choose an existing note via the note picker.
	await page.locator('.ai-notes-choose-note').click();
	await expect(page.locator('.prompt-input')).toBeVisible();
	await page.locator('.prompt-input').fill('Inbox');
	await expect(page.locator('.suggestion-item').first()).toContainText('Inbox');
	await page.locator('.suggestion-item', { hasText: 'Inbox' }).first().click();
	await expect(page.locator('.ai-notes-target-label')).toContainText('Inbox.md');
	await page.locator('.ai-notes-insert').click();
	await expect(page.locator('.ai-notes-result')).toHaveCount(0);

	const inbox = await vaultRead(page, 'Inbox.md');
	expect(inbox).toContain('# Inbox');
	expect(inbox).toContain('Existing content.');
	expect(inbox).toMatch(/## AI: Checklist — \d{2}\.\d{2}\.\d{4} \d{2}:\d{2}/);
	expect(inbox).toContain('- [ ] First action');

	// Second run: regenerate and create a new note in a new folder.
	await clickRibbon(page, 'sparkles');
	await page.locator('.ai-notes-source').fill('Second draft for a new note.');
	await page.locator('.ai-notes-modal button.mod-cta').click();
	await expect(page.locator('.ai-notes-result-preview')).toBeVisible();
	const before = (await (await request.get('/__stats')).json()).chatCalls;
	await page.locator('.ai-notes-regenerate').click();
	await expect.poll(async () => (await (await request.get('/__stats')).json()).chatCalls).toBeGreaterThan(before);
	await expect(page.locator('.ai-notes-result')).toHaveValue(/\[ \] First action/);

	await page.locator('.ai-notes-choose-note').click();
	await page.locator('.prompt-input').fill('Projects/New Note');
	await expect(page.locator('.suggestion-item', { hasText: 'Create note' })).toBeVisible();
	await page.locator('.suggestion-item', { hasText: 'Create note' }).click();
	await expect(page.locator('.ai-notes-target-label')).toContainText('Projects/New Note.md');
	await page.locator('.ai-notes-insert').click();
	await expect(page.locator('.ai-notes-result')).toHaveCount(0);

	const files = await vaultList(page);
	expect(files).toContain('Projects/New Note.md');
	const created = await vaultRead(page, 'Projects/New Note.md');
	expect(created).toContain('- [ ] First action');
});

test('chat: streaming vault answer, insert to note, regenerate, stop, sessions, export, delete', async ({
	page,
	request,
}) => {
	await clickRibbon(page, 'message-square');
	await expect(page.locator('.ai-chat')).toBeVisible();

	// Vault search + chat prompt template.
	await page.locator('.ai-chat-context-select').selectOption('vault');
	await page.locator('.ai-chat-template-select').selectOption('summary');
	await expect(page.locator('.ai-chat-input')).toHaveValue(/summary/i);
	await page.locator('.ai-chat-input').fill('Tell me about vampires');
	await page.locator('.ai-chat-send').click();

	await expect(page.locator('.ai-chat-msg-assistant .ai-chat-bubble').last()).toContainText(
		'Mock answer about the notes',
	);
	await expect(page.locator('.ai-chat-sources').last()).toContainText('Vampires');
	const stats1 = await (await request.get('/__stats')).json();
	expect(stats1.streamCalls).toBeGreaterThan(0);
	await expect(page.locator('.ai-chat-session-select option:checked')).toContainText('Tell me about vampires');

	// Insert assistant answer into a note.
	await page.locator('.ai-chat-insert').last().click();
	await page.locator('.prompt-input').fill('Inbox');
	await page.locator('.suggestion-item', { hasText: 'Inbox' }).first().click();
	await expect(page.locator('.notice').last()).toContainText('Answer added');
	const inbox = await vaultRead(page, 'Inbox.md');
	expect(inbox).toContain('Mock answer about the notes');
	expect(inbox).toMatch(/## AI: Note/);

	// Regenerate the last answer.
	const beforeRegen = (await (await request.get('/__stats')).json()).chatCalls;
	await page.locator('.ai-chat-regenerate').last().click();
	await expect.poll(async () => (await (await request.get('/__stats')).json()).chatCalls).toBeGreaterThan(beforeRegen);
	await expect(page.locator('.ai-chat-msg-assistant')).toHaveCount(1);
	await expect(page.locator('.ai-chat-msg-user')).toHaveCount(1);
	await expect(page.locator('.ai-chat-send')).not.toHaveClass(/mod-warning/);

	// New session + slow streaming + Stop.
	await page.locator('.ai-chat-new').click();
	await expect(page.locator('.ai-chat-empty')).toBeVisible();
	await expect(page.locator('.ai-chat-session-select option')).toHaveCount(2);
	await page.locator('.ai-chat-input').fill('SLOW_STREAM check');
	await page.locator('.ai-chat-send').click();
	await expect(page.locator('.ai-chat-send')).toHaveClass(/mod-warning/);
	await page.waitForTimeout(300);
	await page.locator('.ai-chat-send').click();
	await expect(page.locator('.ai-chat-send')).not.toHaveClass(/mod-warning/);
	await expect(page.locator('.ai-chat-msg-assistant').last()).toContainText(/Streaming start|stopped/i);

	// Switch back to the first session.
	const firstValue = await page
		.locator('.ai-chat-session-select option', { hasText: 'Tell me about vampires' })
		.getAttribute('value');
	expect(firstValue).toBeTruthy();
	await page.locator('.ai-chat-session-select').selectOption(firstValue!);
	await expect(page.locator('.ai-chat-msg-assistant .ai-chat-bubble').last()).toContainText(
		'Mock answer about the notes',
	);

	// Export the session to a Markdown note.
	await page.locator('.ai-chat-export').click();
	await expect(page.locator('.notice').last()).toContainText('Chat saved to');
	const files = await vaultList(page);
	const exported = files.find((f) => f.startsWith('AI Chats/') && f.endsWith('.md'));
	expect(exported).toBeTruthy();
	const exportedContent = await vaultRead(page, exported!);
	expect(exportedContent).toContain('Mock answer about the notes');
	expect(exportedContent).toContain('### AI');

	// Delete the current session through the confirmation modal.
	await page.locator('.ai-chat-delete').click();
	await expect(page.locator('.modal button.mod-warning')).toBeVisible();
	await page.locator('.modal button.mod-warning').click();
	await expect(page.locator('.ai-chat-session-select option')).toHaveCount(1);
});

test('semantic search re-ranks via embeddings when enabled', async ({ page, request }) => {
	await page.evaluate(async () => {
		const p = (window as any).__harness.plugin;
		p.settings.semanticSearch = true;
		p.settings.embeddingsModel = 'mock-embedding';
		await p.saveSettings();
	});
	await clickRibbon(page, 'message-square');
	await page.locator('.ai-chat-context-select').selectOption('vault');
	await expect(page.locator('.ai-chat-context-hint')).toContainText('semantic re-ranking');
	await page.locator('.ai-chat-input').fill('вампиры проект');
	await page.locator('.ai-chat-send').click();
	await expect(page.locator('.ai-chat-msg-assistant .ai-chat-bubble').last()).toContainText(
		'Mock answer about the notes',
	);
	const stats = await (await request.get('/__stats')).json();
	expect(stats.embeddingCalls).toBeGreaterThan(0);
	const sourcesText = await page.locator('.ai-chat-sources').last().textContent();
	expect(sourcesText).toMatch(/Vampires|Project/);
});

test('mobile viewport: modal and chat fit within 390px', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 780 });
	await clickRibbon(page, 'sparkles');
	await expect(page.locator('.ai-notes-source')).toBeVisible();
	const modal = page.locator('.ai-notes-modal-container');
	const box = await modal.boundingBox();
	expect(box).not.toBeNull();
	expect(box!.x).toBeGreaterThanOrEqual(0);
	expect(box!.x + box!.width).toBeLessThanOrEqual(390.5);
	const modalOverflow = await page.locator('.ai-notes-modal').evaluate((el) => el.scrollWidth - el.clientWidth);
	expect(modalOverflow).toBeLessThanOrEqual(1);
	await page.locator('.modal-close-button').click();

	await clickRibbon(page, 'message-square');
	await expect(page.locator('.ai-chat')).toBeVisible();
	const chatMetrics = await page.locator('.ai-chat').evaluate((el) => {
		const r = el.getBoundingClientRect();
		return { left: r.left, right: r.right, overflow: el.scrollWidth - el.clientWidth, vw: window.innerWidth };
	});
	expect(chatMetrics.left).toBeGreaterThanOrEqual(0);
	expect(chatMetrics.right).toBeLessThanOrEqual(chatMetrics.vw + 0.5);
	expect(chatMetrics.overflow).toBeLessThanOrEqual(1);
	const sendBox = await page.locator('.ai-chat-send').boundingBox();
	expect(sendBox).not.toBeNull();
	expect(sendBox!.x + sendBox!.width).toBeLessThanOrEqual(390.5);
});

test('1.2 builder: new formats, Tasks syntax with source backlink', async ({ page, request }) => {
	await page.evaluate(() => {
		const ws = (window as any).__harness.app.workspace;
		ws.activeMarkdown.editor.selection = 'Позвонить поставщику завтра';
	});
	await clickRibbon(page, 'sparkles');
	await expect(page.locator('.ai-notes-source')).toHaveValue(/Позвонить поставщику/);
	const options = await page
		.locator('.ai-notes-format-select option')
		.evaluateAll((opts) => opts.map((o) => (o as HTMLOptionElement).value));
	expect(options).toEqual(['checklist', 'tasks', 'ideas', 'summary', 'table', 'sop', 'decision', 'letter', 'custom']);

	await page.locator('.ai-notes-format-select').selectOption('tasks');
	await page.locator('.ai-notes-modal button.mod-cta').click();
	await expect(page.locator('.ai-notes-result-preview')).toBeVisible();
	await expect(page.locator('.ai-notes-result')).toHaveValue(/📅 2026-12-26/);
	await expect(page.locator('.ai-notes-result')).toHaveValue(/\[\[Notes\/Project\|Project\]\]/);

	const body = (await (await request.get('/__stats')).json()).lastChatBody;
	const user = String(body.messages[body.messages.length - 1].content);
	expect(user).toContain('Format: Tasks (Obsidian Tasks).');
	expect(user).toContain("Today's date:");
	expect(user).toContain('[[Notes/Project|Project]]');

	await page.locator('.ai-notes-modal .ai-notes-buttons button', { hasText: 'Cancel' }).click();

	// Table format returns a Markdown table from the mock server.
	await clickRibbon(page, 'sparkles');
	await page.locator('.ai-notes-format-select').selectOption('table');
	await page.locator('.ai-notes-source').fill('Box 10, pallet 2');
	await page.locator('.ai-notes-modal button.mod-cta').click();
	await expect(page.locator('.ai-notes-result')).toHaveValue(/\| Item \| Qty \|/);
});

test('1.2 vision: image attachment in builder and chat', async ({ page, request }) => {
	await clickRibbon(page, 'sparkles');
	await expect(page.locator('.ai-notes-source')).toHaveValue('');
	await page.locator('.ai-notes-image-input').setInputFiles({ name: 'screen.png', mimeType: 'image/png', buffer: TINY_PNG });
	await expect(page.locator('.ai-notes-image-preview.is-active')).toBeVisible();
	await page.locator('.ai-notes-modal button.mod-cta').click();
	await expect(page.locator('.ai-notes-result')).toHaveValue(/First action/);

	const genBody = (await (await request.get('/__stats')).json()).lastChatBody;
	const genParts = genBody.messages[genBody.messages.length - 1].content;
	expect(Array.isArray(genParts)).toBe(true);
	const imagePart = genParts.find((p: any) => p.type === 'image_url');
	expect(imagePart.image_url.url).toMatch(/^data:image\/png;base64,/);

	await page.locator('.ai-notes-modal .ai-notes-buttons button', { hasText: 'Cancel' }).click();

	// Chat with an image.
	await clickRibbon(page, 'message-square');
	await page.locator('.ai-chat-context-select').selectOption('none');
	await page.locator('.ai-chat-image-input').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: TINY_PNG });
	await expect(page.locator('.ai-chat-image-preview.is-active')).toBeVisible();
	await page.locator('.ai-chat-input').fill('Что на фото?');
	await page.locator('.ai-chat-send').click();
	await expect(page.locator('.ai-chat-msg-assistant .ai-chat-bubble').last()).toContainText(
		'Mock answer about the image.',
	);
	const chatBody = (await (await request.get('/__stats')).json()).lastChatBody;
	const chatParts = chatBody.messages[chatBody.messages.length - 1].content;
	expect(Array.isArray(chatParts)).toBe(true);
	expect(chatParts.some((p: any) => p.type === 'image_url' && String(p.image_url.url).startsWith('data:image/png;base64,'))).toBe(true);
	await expect(page.locator('.ai-chat-msg-user .ai-chat-bubble').last()).toContainText('[image]');
});

test('1.2 period review: collects daily notes from folder and inserts review', async ({ page, request }) => {
	await page.evaluate(() => {
		const h = (window as any).__harness;
		const pad = (n: number) => String(n).padStart(2, '0');
		const fmt = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
		const today = new Date();
		const old = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 45);
		h.vault.seed(`Daily/${fmt(today)}.md`, '# Daily\n\n- TODAY_REVIEW_MARKER приёмка товара\n');
		h.vault.seed(`Daily/${fmt(old)}.md`, '# Old daily\n\n- OLD_REVIEW_MARKER\n');
		h.vault.seed(`Archive/${fmt(today)}.md`, '# Archive\n\n- ARCHIVE_REVIEW_MARKER\n');
	});

	await runCommand(page, 'period-review');
	await expect(page.locator('.ai-notes-review-period')).toBeVisible();
	await page.locator('.ai-notes-review-folder').fill('Daily');
	await page.locator('.ai-notes-review-generate').click();
	await expect(page.locator('.ai-notes-result')).toHaveValue(/Weekly review result/);

	const body = (await (await request.get('/__stats')).json()).lastChatBody;
	const user = String(body.messages[body.messages.length - 1].content);
	expect(user).toContain('TODAY_REVIEW_MARKER');
	expect(user).not.toContain('OLD_REVIEW_MARKER');
	expect(user).not.toContain('ARCHIVE_REVIEW_MARKER');
	expect(user).toContain('This week (Mon–Sun)');

	await page.locator('.ai-notes-choose-note').click();
	await page.locator('.prompt-input').fill('Inbox');
	await page.locator('.suggestion-item', { hasText: 'Inbox' }).first().click();
	await page.locator('.ai-notes-insert').click();
	await expect(page.locator('.ai-notes-result')).toHaveCount(0);
	const inbox = await vaultRead(page, 'Inbox.md');
	expect(inbox).toMatch(/## AI: Period review — \d{2}\.\d{2}\.\d{4}/);
	expect(inbox).toContain('Weekly review result.');
});

test('1.2 route inbox: apply selected plan items to existing and new notes', async ({ page, request }) => {
	await runCommand(page, 'route-inbox');
	await page.locator('.ai-notes-route-source').fill('Замечание по проекту Альфа: сорвана поставка упаковки.');
	await page.locator('.ai-notes-route-analyze').click();
	await expect(page.locator('.ai-route-item')).toHaveCount(2);
	await expect(page.locator('.ai-route-item-toggle').first()).toBeChecked();
	await expect(page.locator('.ai-route-item-toggle').last()).toBeChecked();
	await expect(page.locator('.ai-route-path').first()).toContainText('.md');

	// Make active editor unavailable so inserts go through Vault.process in the mock.
	await page.evaluate(() => {
		const ws = (window as any).__harness.app.workspace;
		ws.activeMarkdown = null;
	});
	await page.locator('.ai-notes-route-apply').click();
	await expect(page.locator('.notice').last()).toContainText(/notes updated|updated/);

	const project = await vaultRead(page, 'Notes/Project.md');
	expect(project).toContain('Уточнить сроки поставки упаковки');
	const created = await vaultRead(page, 'Projects/Supply Risks.md');
	expect(created).toContain('Риск: срыв поставки упаковки');
});

test('1.2 audit: checks broken wiki links locally and appends report', async ({ page, request }) => {
	await page.evaluate(() => {
		const h = (window as any).__harness;
		h.vault.seed('Notes/Project.md', '# Project\n\nСм. [[Inbox]] и [[MissingNote]].\n\nШаги неполные.\n');
	});
	await runCommand(page, 'audit-note');
	await page.locator('.ai-notes-audit-extra').fill('Проверь полноту');
	await page.locator('.ai-notes-audit-generate').click();
	await expect(page.locator('.ai-notes-result')).toHaveValue(/Broken link \[\[MissingNote\]\]/);
	await expect(page.locator('.ai-notes-modal .ai-notes-buttons button', { hasText: 'Back' })).toHaveCount(0);

	const body = (await (await request.get('/__stats')).json()).lastChatBody;
	const user = String(body.messages[body.messages.length - 1].content);
	expect(user).toContain('Notes/Project.md');
	expect(user).toContain('broken links found — [[MissingNote]]');
	expect(user).toContain('Проверь полноту');

	await page.locator('.ai-notes-choose-note').click();
	await page.locator('.prompt-input').fill('Inbox');
	await page.locator('.suggestion-item', { hasText: 'Inbox' }).first().click();
	await page.locator('.ai-notes-insert').click();
	await expect(page.locator('.ai-notes-result')).toHaveCount(0);
	const inbox = await vaultRead(page, 'Inbox.md');
	expect(inbox).toMatch(/## AI: Note audit — \d{2}\.\d{2}\.\d{4}/);
	expect(inbox).toContain('Broken link [[MissingNote]]');
});

test('1.2 chat scope filters search and strict local mode blocks external calls', async ({ page, request }) => {
	await clickRibbon(page, 'message-square');
	await page.locator('.ai-chat-context-select').selectOption('vault');
	await expect(page.locator('.ai-chat-scope')).toBeVisible();
	await page.locator('.ai-chat-scope').fill('@Vampires');
	await expect(page.locator('.ai-chat-context-hint')).toContainText('@Vampires');
	await page.locator('.ai-chat-input').fill('альфа');
	await page.locator('.ai-chat-send').click();
	await expect(page.locator('.ai-chat-msg-assistant .ai-chat-bubble').last()).toContainText(
		'Mock answer about the notes.',
	);
	await expect(page.locator('.ai-chat-sources')).toHaveCount(0);

	// Strict local mode + external Base URL: badge is shown and request is blocked before network.
	await page.evaluate(async () => {
		const h = (window as any).__harness;
		h.plugin.settings.localOnly = true;
		h.plugin.settings.baseUrl = 'https://api.example.com/v1';
		await h.plugin.saveSettings();
		h.app.workspace.trigger('active-leaf-change');
	});
	await expect(page.locator('.ai-chat-local-badge')).toBeVisible();
	await expect(page.locator('.ai-chat-local-badge')).toContainText('Local mode: localhost only');
	const callsBefore = (await (await request.get('/__stats')).json()).chatCalls;
	await page.locator('.ai-chat-input').fill('Проверка локального режима');
	await page.locator('.ai-chat-send').click();
	await expect(page.locator('.ai-chat-msg.is-error').last()).toContainText('Strict local mode');
	const callsAfter = (await (await request.get('/__stats')).json()).chatCalls;
	expect(callsAfter).toBe(callsBefore);

	// Switching back to the local mock server lets the request through.
	await page.evaluate(async () => {
		const h = (window as any).__harness;
		h.plugin.settings.baseUrl = `${window.location.origin}/v1`;
		await h.plugin.saveSettings();
	});
	await page.locator('.ai-chat-input').fill('Локальный запрос');
	await page.locator('.ai-chat-send').click();
	await expect(page.locator('.ai-chat-msg-assistant .ai-chat-bubble').last()).toContainText(
		'Mock answer about the notes.',
	);
});

test('1.2 inline @command: replaces @line via profile model and follows related notes by depth', async ({
	page,
	request,
}) => {
	await page.evaluate(async () => {
		const h = (window as any).__harness;
		const p = h.plugin;
		p.settings.profiles = [
			{
				id: 'p-deep',
				alias: 'Deep',
				provider: 'openai',
				baseUrl: `${window.location.origin}/v1`,
				model: 'mock-model',
				apiKeySecret: '',
			},
		];
		p.settings.linkDepth = 2;
		await p.saveSettings();
		h.vault.seed('Notes/Linked1.md', '# Linked1\n\nМаркер LINKED_ONE и ссылка [[Linked2]].');
		h.vault.seed('Notes/Linked2.md', '# Linked2\n\nМаркер LINKED_TWO.');
		const content =
			'# Тест\n\n@Deep проанализируй заметку и предложи улучшение\n\nОсновной текст заметки MAIN_MARKER. Связанная [[Linked1]].';
		const file = h.vault.seed('Notes/InlineTest.md', content);
		const view = h.app.workspace.activeMarkdown;
		view.file = file;
		h.app.workspace.activeFile = file;
		view.editor.setValue(content);
		view.editor.selection = '';
		view.editor.setCursor({ line: 2, ch: 8 });
	});
	await page.evaluate(() => {
		const h = (window as any).__harness;
		const view = h.app.workspace.activeMarkdown;
		h.app.commands['ai-notes-assistant:run-inline-command'].editorCallback(view.editor, view);
	});
	await expect(page.locator('.ai-notes-result-preview')).toBeVisible();
	await expect(page.locator('.ai-notes-inline-replace')).toBeVisible();

	const body1 = (await (await request.get('/__stats')).json()).lastChatBody;
	const user1 = String(body1.messages[body1.messages.length - 1].content);
	expect(String(body1.messages[0].content)).toContain('command line like');
	expect(user1).toContain('Command (@Deep): проанализируй заметку и предложи улучшение');
	expect(user1).toContain('MAIN_MARKER');
	expect(user1).not.toContain('@Deep проанализируй');
	expect(user1).toContain('LINKED_ONE');
	expect(user1).toContain('LINKED_TWO');

	await page.locator('.ai-notes-inline-replace').click();
	await expect(page.locator('.ai-notes-result')).toHaveCount(0);
	const afterReplace = await page.evaluate(
		() => (window as any).__harness.app.workspace.activeMarkdown.editor.getValue(),
	);
	expect(afterReplace).toContain('## Обновлённый анализ');
	expect(afterReplace).toContain('- Улучшение 1');
	expect(afterReplace).not.toContain('@Deep');
	expect(afterReplace).toContain('MAIN_MARKER');
	expect(afterReplace.indexOf('## Обновлённый анализ')).toBeLessThan(afterReplace.indexOf('MAIN_MARKER'));

	// Depth 0: linked notes are not included; "Insert below" keeps the @-line.
	await page.evaluate(async () => {
		const h = (window as any).__harness;
		h.plugin.settings.linkDepth = 0;
		await h.plugin.saveSettings();
		const content = '# Второй тест\n\n@Deep сделай короче\n\nТекст MAIN2_MARKER со ссылкой [[Linked1]].';
		const file = h.vault.seed('Notes/InlineTest2.md', content);
		const view = h.app.workspace.activeMarkdown;
		view.file = file;
		h.app.workspace.activeFile = file;
		view.editor.setValue(content);
		view.editor.selection = '';
		view.editor.setCursor({ line: 2, ch: 6 });
		h.app.commands['ai-notes-assistant:run-inline-command'].editorCallback(view.editor, view);
	});
	await expect(page.locator('.ai-notes-result-preview')).toBeVisible();
	const body2 = (await (await request.get('/__stats')).json()).lastChatBody;
	const user2 = String(body2.messages[body2.messages.length - 1].content);
	expect(user2).toContain('MAIN2_MARKER');
	expect(user2).not.toContain('LINKED_ONE');
	expect(user2).not.toContain('@Deep сделай короче');

	await page.locator('.ai-notes-inline-below').click();
	await expect(page.locator('.ai-notes-result')).toHaveCount(0);
	const afterBelow = await page.evaluate(
		() => (window as any).__harness.app.workspace.activeMarkdown.editor.getValue(),
	);
	expect(afterBelow).toContain('@Deep сделай короче');
	expect(afterBelow).toContain('## Обновлённый анализ');
	expect(afterBelow.indexOf('@Deep сделай короче')).toBeLessThan(afterBelow.indexOf('## Обновлённый анализ'));
	expect(afterBelow.indexOf('## Обновлённый анализ')).toBeLessThan(afterBelow.indexOf('MAIN2_MARKER'));
});
