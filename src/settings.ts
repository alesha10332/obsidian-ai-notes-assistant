import { App, Notice, PluginSettingTab, SecretComponent, Setting } from 'obsidian';
import type AiNotesPlugin from './main';
import { checkApiConnection, normalizeBaseUrl } from './ai';
import { t } from './i18n';
import { errText } from './utils';

export class AiNotesSettingTab extends PluginSettingTab {
	private plugin: AiNotesPlugin;
	private checking = false;

	constructor(app: App, plugin: AiNotesPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		containerEl.createEl('p', {
			cls: 'ai-notes-hint',
			text: t('settings.hint'),
		});

		// Общие настройки — без заголовка (гайдлайн Obsidian).
		new Setting(containerEl)
			.setName(t('settings.baseUrl.name'))
			.setDesc(t('settings.baseUrl.desc'))
			.addText((text) =>
				text
					.setPlaceholder('https://api.openai.com/v1')
					.setValue(this.plugin.settings.baseUrl)
					.onChange(async (value) => {
						this.plugin.settings.baseUrl = value.trim();
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName(t('settings.apiKey.name'))
			.setDesc(t('settings.apiKey.desc'))
			.addComponent((el) =>
				new SecretComponent(this.app, el)
					.setValue(this.plugin.settings.apiKeySecret)
					.onChange(async (value) => {
						this.plugin.settings.apiKeySecret = value ?? '';
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName(t('settings.model.name'))
			.setDesc(t('settings.model.desc'))
			.addText((text) =>
				text
					.setPlaceholder('gpt-4o-mini')
					.setValue(this.plugin.settings.model)
					.onChange(async (value) => {
						this.plugin.settings.model = value.trim();
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName(t('settings.language.name'))
			.setDesc(t('settings.language.desc'))
			.addDropdown((dd) => {
				dd.addOption('auto', t('settings.language.auto'));
				dd.addOption('ru', t('settings.language.ru'));
				dd.addOption('en', t('settings.language.en'));
				dd.setValue(this.plugin.settings.language);
				dd.onChange(async (value) => {
					this.plugin.settings.language = value === 'ru' || value === 'en' ? value : 'auto';
					this.plugin.applyLocale();
					await this.plugin.saveSettings();
					this.display();
				});
			});

		new Setting(containerEl).setName(t('settings.section.request')).setHeading();

		new Setting(containerEl)
			.setName(t('settings.temperature.name'))
			.setDesc(t('settings.temperature.desc'))
			.addText((text) => {
				text.inputEl.type = 'number';
				text.inputEl.min = '0';
				text.inputEl.max = '1';
				text.inputEl.step = '0.1';
				text.setValue(String(this.plugin.settings.temperature)).onChange(async (value) => {
					const parsed = Number(value.replace(',', '.'));
					this.plugin.settings.temperature = Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed)) : 0.4;
					await this.plugin.saveSettings();
				});
			});

		new Setting(containerEl)
			.setName(t('settings.timeout.name'))
			.setDesc(t('settings.timeout.desc'))
			.addText((text) => {
				text.inputEl.type = 'number';
				text.inputEl.min = '5';
				text.inputEl.max = '600';
				text.inputEl.step = '5';
				text.setValue(String(this.plugin.settings.timeoutSec)).onChange(async (value) => {
					const parsed = Number(value.replace(',', '.'));
					this.plugin.settings.timeoutSec = Number.isFinite(parsed) ? Math.round(Math.min(600, Math.max(5, parsed))) : 120;
					await this.plugin.saveSettings();
				});
			});

		new Setting(containerEl)
			.setName(t('settings.streaming.name'))
			.setDesc(t('settings.streaming.desc'))
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.streaming).onChange(async (value) => {
					this.plugin.settings.streaming = value;
					await this.plugin.saveSettings();
				}),
			);

		new Setting(containerEl)
			.setName(t('settings.sendTemperature.name'))
			.setDesc(t('settings.sendTemperature.desc'))
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.sendTemperature).onChange(async (value) => {
					this.plugin.settings.sendTemperature = value;
					await this.plugin.saveSettings();
				}),
			);

		new Setting(containerEl)
			.setName(t('settings.maxTokens.name'))
			.setDesc(t('settings.maxTokens.desc'))
			.addText((text) => {
				text.inputEl.type = 'number';
				text.inputEl.min = '0';
				text.inputEl.step = '50';
				text.setValue(String(this.plugin.settings.maxTokens)).onChange(async (value) => {
					const parsed = Number(value.replace(',', '.'));
					this.plugin.settings.maxTokens = Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 0;
					await this.plugin.saveSettings();
				});
			});

		new Setting(containerEl)
			.setName(t('settings.contextChars.name'))
			.setDesc(t('settings.contextChars.desc'))
			.addText((text) => {
				text.inputEl.type = 'number';
				text.inputEl.min = '2000';
				text.inputEl.max = '100000';
				text.inputEl.step = '1000';
				text.setValue(String(this.plugin.settings.contextChars)).onChange(async (value) => {
					const parsed = Number(value.replace(',', '.'));
					this.plugin.settings.contextChars = Number.isFinite(parsed) ? Math.round(Math.min(100000, Math.max(2000, parsed))) : 16000;
					await this.plugin.saveSettings();
				});
			});

		new Setting(containerEl).setName(t('settings.section.chat')).setHeading();

		new Setting(containerEl)
			.setName(t('settings.saveChatHistory.name'))
			.setDesc(t('settings.saveChatHistory.desc'))
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.saveChatHistory).onChange(async (value) => {
					this.plugin.settings.saveChatHistory = value;
					if (!value) {
						// Сразу убираем сохранённую историю из data.json.
						await this.plugin.saveSettings();
					} else {
						await this.plugin.persistChatHistory();
					}
				}),
			);

		new Setting(containerEl)
			.setName(t('settings.semanticSearch.name'))
			.setDesc(t('settings.semanticSearch.desc'))
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.semanticSearch).onChange(async (value) => {
					this.plugin.settings.semanticSearch = value;
					await this.plugin.saveSettings();
				}),
			);

		new Setting(containerEl)
			.setName(t('settings.embeddingsModel.name'))
			.setDesc(t('settings.embeddingsModel.desc'))
			.addText((text) =>
				text
					.setPlaceholder('text-embedding-3-small')
					.setValue(this.plugin.settings.embeddingsModel)
					.onChange(async (value) => {
						this.plugin.settings.embeddingsModel = value.trim();
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName(t('settings.exportFolder.name'))
			.setDesc(t('settings.exportFolder.desc'))
			.addText((text) =>
				text
					.setPlaceholder('AI Chats')
					.setValue(this.plugin.settings.chatExportFolder)
					.onChange(async (value) => {
						this.plugin.settings.chatExportFolder = value.trim();
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl).setName(t('settings.section.insert')).setHeading();

		new Setting(containerEl)
			.setName(t('settings.addHeading.name'))
			.setDesc(t('settings.addHeading.desc'))
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.addHeading).onChange(async (value) => {
					this.plugin.settings.addHeading = value;
					await this.plugin.saveSettings();
				}),
			);

		new Setting(containerEl)
			.setName(t('settings.headingTemplate.name'))
			.setDesc(t('settings.headingTemplate.desc'))
			.addText((text) => {
				text.inputEl.classList.add('ai-notes-template-input');
				text
					.setPlaceholder('## AI: {format} — {date}')
					.setValue(this.plugin.settings.headingTemplate)
					.onChange(async (value) => {
						this.plugin.settings.headingTemplate = value.trim();
						await this.plugin.saveSettings();
					});
			});

		new Setting(containerEl).setName(t('settings.section.check')).setHeading();

		new Setting(containerEl)
			.setName(t('settings.check.name'))
			.setDesc(t('settings.check.desc'))
			.addButton((btn) => {
				btn.setButtonText(t('settings.check.btn')).onClick(async () => {
					if (this.checking) return;
					this.checking = true;
					btn.setDisabled(true);
					btn.setButtonText(t('settings.check.checking'));
					try {
						await checkApiConnection(this.plugin.getAiConfig());
						btn.setButtonText(t('settings.check.ok'));
					} catch (e) {
						btn.setButtonText(t('settings.check.error'));
						new Notice(t('settings.check.failed', { err: errText(e) }));
					} finally {
						this.checking = false;
						btn.setDisabled(false);
						window.setTimeout(() => {
							if (btn.buttonEl.isConnected) btn.setButtonText(t('settings.check.btn'));
						}, 2500);
					}
				});
			});

		// Валидация URL, чтобы пользователь сразу видел опечатку.
		const base = normalizeBaseUrl(this.plugin.settings.baseUrl);
		if (base && !/^https?:\/\//i.test(base)) {
			containerEl.createDiv({ cls: 'ai-notes-error', text: t('settings.invalidUrl') });
		}
	}
}
