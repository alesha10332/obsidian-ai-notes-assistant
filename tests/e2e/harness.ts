import AiNotesPlugin from '../../src/main';
import { createMockApp, augmentDom } from './mock-obsidian';

augmentDom();
window.localStorage.setItem('language', 'en');

const app = createMockApp({
	'Inbox.md': '# Inbox\n\nExisting content.\n',
	'Notes/Vampires.md': 'Вампиры обладают Ядром и рангами. Кровь и тьма ведут их по пути силы.',
	'Notes/Project.md': 'Проект Альфа: сроки, бюджет и риски. Нужно согласовать поставку до пятницы.',
	'Archive/Old.md': 'Старая заметка про отпуск и море.',
});

const manifest = {
	id: 'ai-notes-assistant',
	name: 'AI Notes Assistant',
	version: '1.1.0',
	minAppVersion: '1.11.4',
};

const plugin = new AiNotesPlugin(app, manifest as never);
const harness: any = { app, vault: app.vault, plugin, ready: false, manifest };
(window as any).__harness = harness;

(async () => {
	await plugin.onload();
	plugin.settings.baseUrl = `${window.location.origin}/v1`;
	plugin.settings.model = 'mock-model';
	plugin.settings.apiKeySecret = '';
	plugin.settings.language = 'en';
	plugin.settings.saveChatHistory = true;
	plugin.applyLocale();
	await plugin.saveSettings();
	harness.ready = true;
})();
