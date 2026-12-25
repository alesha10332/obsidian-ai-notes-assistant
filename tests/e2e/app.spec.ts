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

	await expect(page.locator('.ai-notes-result')).toBeVisible();
	await expect(page.locator('.ai-notes-result')).toHaveValue(/\[ \] First action/);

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
	await expect(page.locator('.ai-notes-result')).toBeVisible();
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
