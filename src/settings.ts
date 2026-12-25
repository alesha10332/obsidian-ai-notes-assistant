import { App, ButtonComponent, Notice, PluginSettingTab, SettingDefinitionItem, SettingGroupItem, SuggestModal } from 'obsidian';
import type AiNotesPlugin from './main';
import { checkApiConnection, fetchModels } from './ai';
import { applyProviderPreset, detectProviderPreset, getPresetOptions } from './providers';
import { ProfileManagerModal } from './profileModal';
import { t } from './i18n';
import { clamp, errText } from './utils';

class ModelPickerModal extends SuggestModal<string> {
	private models: string[];
	private onPick: (model: string) => void;

	constructor(app: App, models: string[], onPick: (model: string) => void) {
		super(app);
		this.models = models;
		this.onPick = onPick;
		this.setPlaceholder(t('settings.pickModel.placeholder'));
		this.emptyStateText = t('settings.pickModel.empty');
	}

	getSuggestions(query: string): string[] {
		const q = query.trim().toLowerCase();
		if (!q) return this.models.slice(0, 100);
		return this.models.filter((model) => model.toLowerCase().includes(q)).slice(0, 100);
	}

	renderSuggestion(model: string, el: HTMLElement): void {
		el.setText(model);
	}

	onChooseSuggestion(model: string, _evt: MouseEvent | KeyboardEvent): void {
		this.onPick(model);
	}
}

export class AiNotesSettingTab extends PluginSettingTab {
	private plugin: AiNotesPlugin;
	private checking = false;

	constructor(app: App, plugin: AiNotesPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	override getControlValue(key: string): unknown {
		if (key === 'providerPreset') return detectProviderPreset(this.plugin.settings);
		return (this.plugin.settings as unknown as Record<string, unknown>)[key];
	}

	override async setControlValue(key: string, value: unknown): Promise<void> {
		if (key === 'providerPreset') {
			applyProviderPreset(this.plugin.settings, typeof value === 'string' ? value : '');
			await this.plugin.saveSettings();
			window.setTimeout(() => this.update(), 0);
			return;
		}
		const settings = this.plugin.settings as unknown as Record<string, unknown>;
		settings[key] = value;
		const s = this.plugin.settings;
		const str = typeof value === 'string' ? value : '';
		if (key === 'temperature') s.temperature = clamp(Number(value), 0, 1);
		else if (key === 'timeoutSec') s.timeoutSec = Math.round(clamp(Number(value), 5, 600));
		else if (key === 'contextChars') s.contextChars = Math.round(clamp(Number(value), 2000, 100000));
		else if (key === 'linkDepth') s.linkDepth = Math.round(clamp(Number(value), 0, 3));
		else if (key === 'maxTokens') s.maxTokens = Math.max(0, Math.round(Number(value) || 0));
		else if (key === 'baseUrl') s.baseUrl = str.trim();
		else if (key === 'model') s.model = str.trim();
		else if (key === 'embeddingsModel') s.embeddingsModel = str.trim();
		else if (key === 'chatExportFolder') s.chatExportFolder = str.trim();
		else if (key === 'headingTemplate') s.headingTemplate = str.trim();
		else if (key === 'apiKeySecret') s.apiKeySecret = str.trim();
		if (key === 'language') {
			s.language = value === 'ru' || value === 'en' ? value : 'auto';
			this.plugin.applyLocale();
		}
		await this.plugin.saveSettings();
		if (key === 'language') {
			window.setTimeout(() => this.update(), 0);
		}
	}

	override getSettingDefinitions(): SettingDefinitionItem[] {
		const group = (heading: string, items: SettingGroupItem[]): SettingDefinitionItem => ({
			type: 'group',
			heading,
			items,
		});

		return [
			{
				name: t('settings.providerPreset.name'),
				desc: t('settings.providerPreset.desc'),
				control: { type: 'dropdown', key: 'providerPreset', options: getPresetOptions() },
			},
			{
				name: t('settings.baseUrl.name'),
				desc: `${t('settings.baseUrl.desc')}\n\n${t('settings.hint')}`,
				control: { type: 'text', key: 'baseUrl', placeholder: 'https://api.openai.com/v1' },
			},
			{
				name: t('settings.apiKey.name'),
				desc: t('settings.apiKey.desc'),
				control: { type: 'secret', key: 'apiKeySecret' },
			},
			{
				name: t('settings.model.name'),
				desc: t('settings.model.desc'),
				control: { type: 'text', key: 'model', placeholder: 'gpt-4o-mini' },
			},
			{
				name: t('settings.pickModel.name'),
				desc: t('settings.pickModel.desc'),
				render: (setting) => {
					setting.addButton((btn) => {
						btn.setButtonText(t('settings.pickModel.btn')).onClick(() => {
							void this.openModelPicker();
						});
					});
				},
			},
			{
				name: t('settings.language.name'),
				desc: t('settings.language.desc'),
				control: {
					type: 'dropdown',
					key: 'language',
					options: {
						auto: t('settings.language.auto'),
						ru: t('settings.language.ru'),
						en: t('settings.language.en'),
					},
				},
			},
			group(t('settings.section.request'), [
				{
					name: t('settings.temperature.name'),
					desc: t('settings.temperature.desc'),
					control: { type: 'number', key: 'temperature', min: 0, max: 1, step: 0.1, placeholder: '0.4' },
				},
				{
					name: t('settings.timeout.name'),
					desc: t('settings.timeout.desc'),
					control: { type: 'number', key: 'timeoutSec', min: 5, max: 600, step: 5, placeholder: '120' },
				},
				{
					name: t('settings.streaming.name'),
					desc: t('settings.streaming.desc'),
					control: { type: 'toggle', key: 'streaming' },
				},
				{
					name: t('settings.sendTemperature.name'),
					desc: t('settings.sendTemperature.desc'),
					control: { type: 'toggle', key: 'sendTemperature' },
				},
				{
					name: t('settings.maxTokens.name'),
					desc: t('settings.maxTokens.desc'),
					control: { type: 'number', key: 'maxTokens', min: 0, step: 50, placeholder: '0' },
				},
				{
					name: t('settings.contextChars.name'),
					desc: t('settings.contextChars.desc'),
					control: { type: 'number', key: 'contextChars', min: 2000, max: 100000, step: 1000, placeholder: '16000' },
				},
				{
					name: t('settings.linkDepth.name'),
					desc: t('settings.linkDepth.desc'),
					control: { type: 'number', key: 'linkDepth', min: 0, max: 3, step: 1, placeholder: '1' },
				},
			]),
			group(t('settings.section.chat'), [
				{
					name: t('settings.saveChatHistory.name'),
					desc: t('settings.saveChatHistory.desc'),
					control: { type: 'toggle', key: 'saveChatHistory' },
				},
				{
					name: t('settings.semanticSearch.name'),
					desc: t('settings.semanticSearch.desc'),
					control: { type: 'toggle', key: 'semanticSearch' },
				},
				{
					name: t('settings.embeddingsModel.name'),
					desc: t('settings.embeddingsModel.desc'),
					control: { type: 'text', key: 'embeddingsModel', placeholder: 'text-embedding-3-small' },
				},
				{
					name: t('settings.exportFolder.name'),
					desc: t('settings.exportFolder.desc'),
					control: { type: 'text', key: 'chatExportFolder', placeholder: 'AI Chats' },
				},
			]),
			group(t('settings.section.inline'), [
				{
					name: t('settings.profiles.name'),
					desc: t('settings.profiles.desc', {
						aliases: this.plugin.settings.profiles.map((p) => `@${p.alias}`).join(', ') || '—',
					}),
					render: (setting) => {
						setting.addButton((btn) => {
							btn.setButtonText(t('settings.profiles.btn')).onClick(() => {
								new ProfileManagerModal(this.app, this.plugin, () => {
									window.setTimeout(() => this.update(), 0);
								}).open();
							});
						});
					},
				},
			]),
			group(t('settings.section.insert'), [
				{
					name: t('settings.addHeading.name'),
					desc: t('settings.addHeading.desc'),
					control: { type: 'toggle', key: 'addHeading' },
				},
				{
					name: t('settings.headingTemplate.name'),
					desc: t('settings.headingTemplate.desc'),
					control: { type: 'text', key: 'headingTemplate', placeholder: '## AI: {format} — {date}' },
				},
			]),
			group(t('settings.section.privacy'), [
				{
					name: t('settings.localOnly.name'),
					desc: t('settings.localOnly.desc'),
					control: { type: 'toggle', key: 'localOnly' },
				},
			]),
			group(t('settings.section.check'), [
				{
					name: t('settings.check.name'),
					desc: t('settings.check.desc'),
					render: (setting) => {
						setting.addButton((btn) => {
							btn.setButtonText(t('settings.check.btn')).onClick(() => {
								void this.testConnection(btn);
							});
						});
					},
				},
			]),
		];
	}

	private async openModelPicker(): Promise<void> {
		const loading = new Notice(t('settings.pickModel.loading'), 0);
		try {
			const models = await fetchModels(this.plugin.getAiConfig());
			loading.hide();
			if (models.length === 0) {
				new Notice(t('settings.pickModel.empty'));
				return;
			}
			new ModelPickerModal(this.app, models, (model) => {
				this.plugin.settings.model = model;
				void this.plugin.saveSettings().then(() => this.update());
			}).open();
		} catch (e) {
			loading.hide();
			new Notice(t('settings.pickModel.failed', { err: errText(e) }));
		}
	}

	private async testConnection(btn: ButtonComponent): Promise<void> {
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
	}
}
