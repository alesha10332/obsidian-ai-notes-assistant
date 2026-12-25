import { App, Modal, Notice, SecretComponent, Setting } from 'obsidian';
import type AiNotesPlugin from './main';
import { ModelProfile, ProviderId } from './types';
import { PRESET_IDS, PROVIDER_PRESETS, PresetId, detectProviderPreset, getPresetOptions } from './providers';
import { normalizeAlias, profileIdForAlias, validateProfile } from './profiles';
import { t } from './i18n';

export class ProfileManagerModal extends Modal {
	private plugin: AiNotesPlugin;
	private onChanged: (() => void) | undefined;
	private listEl!: HTMLElement;

	constructor(app: App, plugin: AiNotesPlugin, onChanged?: () => void) {
		super(app);
		this.plugin = plugin;
		this.onChanged = onChanged;
	}

	onOpen(): void {
		const { contentEl } = this;
		this.modalEl.addClass('ai-notes-modal-container');
		contentEl.addClass('ai-notes-modal');
		contentEl.createEl('h2', { text: t('profiles.title') });
		contentEl.createEl('p', { cls: 'ai-notes-hint', text: t('profiles.hint') });
		this.listEl = contentEl.createDiv({ cls: 'ai-profiles-list' });
		this.renderList();
		const btnRow = contentEl.createDiv({ cls: 'ai-notes-buttons' });
		const addBtn = btnRow.createEl('button', { cls: 'mod-cta ai-profiles-add', text: t('profiles.add') });
		addBtn.onclick = () => {
			new ProfileEditModal(this.app, this.plugin, null, (profile) => {
				void this.saveProfile(profile);
			}).open();
		};
		const closeBtn = btnRow.createEl('button', { text: t('profiles.close') });
		closeBtn.onclick = () => this.close();
	}

	private renderList(): void {
		this.listEl.empty();
		const profiles = this.plugin.settings.profiles;
		if (profiles.length === 0) {
			this.listEl.createDiv({ cls: 'ai-notes-hint', text: t('profiles.empty') });
			return;
		}
		for (const profile of profiles) {
			const row = this.listEl.createDiv({ cls: 'ai-profiles-row' });
			const info = row.createDiv({ cls: 'ai-profiles-info' });
			info.createDiv({ cls: 'ai-profiles-alias', text: `@${profile.alias}` });
			info.createDiv({
				cls: 'ai-profiles-meta',
				text: `${profile.provider === 'gigachat' ? 'GigaChat' : 'OpenAI-compatible'} · ${profile.model || '—'} · ${profile.baseUrl}`,
			});
			const actions = row.createDiv({ cls: 'ai-profiles-actions' });
			const editBtn = actions.createEl('button', { text: t('profiles.edit'), cls: 'ai-profiles-edit' });
			editBtn.onclick = () => {
				new ProfileEditModal(this.app, this.plugin, profile, (updated) => {
					void this.saveProfile(updated);
				}).open();
			};
			const delBtn = actions.createEl('button', { text: t('profiles.delete'), cls: 'ai-profiles-delete mod-warning' });
			delBtn.onclick = () => {
				void this.deleteProfile(profile);
			};
		}
	}

	private async saveProfile(profile: ModelProfile): Promise<void> {
		const list = this.plugin.settings.profiles.slice();
		const idx = list.findIndex((p) => p.id === profile.id);
		if (idx >= 0) list[idx] = profile;
		else list.push(profile);
		this.plugin.settings.profiles = list;
		await this.plugin.saveSettings();
		this.onChanged?.();
		this.renderList();
	}

	private async deleteProfile(profile: ModelProfile): Promise<void> {
		this.plugin.settings.profiles = this.plugin.settings.profiles.filter((p) => p.id !== profile.id);
		await this.plugin.saveSettings();
		this.onChanged?.();
		this.renderList();
		new Notice(t('profiles.deleted', { alias: profile.alias }));
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

interface ProfileDraft {
	id: string;
	alias: string;
	provider: ProviderId;
	baseUrl: string;
	model: string;
	apiKeySecret: string;
}

export class ProfileEditModal extends Modal {
	private plugin: AiNotesPlugin;
	private source: ModelProfile | null;
	private onSave: (profile: ModelProfile) => void;
	private draft: ProfileDraft;
	private aliasInput!: HTMLInputElement;
	private baseUrlInput!: HTMLInputElement;
	private modelInput!: HTMLInputElement;
	private errorEl!: HTMLElement;

	constructor(app: App, plugin: AiNotesPlugin, profile: ModelProfile | null, onSave: (profile: ModelProfile) => void) {
		super(app);
		this.plugin = plugin;
		this.source = profile;
		this.onSave = onSave;
		this.draft = profile
			? { ...profile }
			: {
					id: '',
					alias: '',
					provider: 'openai',
					baseUrl: PROVIDER_PRESETS.openai.baseUrl,
					model: PROVIDER_PRESETS.openai.model,
					apiKeySecret: '',
				};
	}

	onOpen(): void {
		const { contentEl } = this;
		this.modalEl.addClass('ai-notes-modal-container');
		contentEl.addClass('ai-notes-modal');
		contentEl.createEl('h2', {
			text: this.source ? t('profiles.editTitle', { alias: this.source.alias }) : t('profiles.addTitle'),
		});

		new Setting(contentEl)
			.setName(t('profiles.aliasName'))
			.setDesc(t('profiles.aliasDesc'))
			.addText((text) => {
				text.inputEl.addClass('ai-notes-profile-alias');
				text.setPlaceholder(t('profiles.aliasPlaceholder'));
				text.setValue(this.draft.alias);
				text.onChange((value) => {
					this.draft.alias = value;
				});
				this.aliasInput = text.inputEl;
			});

		const presetNow = detectProviderPreset({ baseUrl: this.draft.baseUrl, provider: this.draft.provider });
		new Setting(contentEl)
			.setName(t('profiles.presetName'))
			.setDesc(t('profiles.presetDesc'))
			.addDropdown((dd) => {
				dd.selectEl.addClass('ai-notes-profile-preset');
				const options = getPresetOptions();
				for (const id of PRESET_IDS) dd.addOption(id, options[id]);
				dd.setValue(presetNow);
				dd.onChange((value) => this.applyPreset(value));
			});

		new Setting(contentEl)
			.setName(t('profiles.baseUrlName'))
			.addText((text) => {
				text.inputEl.addClass('ai-notes-profile-baseurl');
				text.setPlaceholder('https://api.example.com/v1');
				text.setValue(this.draft.baseUrl);
				text.onChange((value) => {
					this.draft.baseUrl = value;
				});
				this.baseUrlInput = text.inputEl;
			});

		new Setting(contentEl)
			.setName(t('profiles.modelName'))
			.addText((text) => {
				text.inputEl.addClass('ai-notes-profile-model');
				text.setPlaceholder('gpt-4o-mini');
				text.setValue(this.draft.model);
				text.onChange((value) => {
					this.draft.model = value;
				});
				this.modelInput = text.inputEl;
			});

		const secretSetting = new Setting(contentEl)
			.setName(t('profiles.secretName'))
			.setDesc(t('profiles.secretDesc'));
		secretSetting.addComponent((el) => {
			const secret = new SecretComponent(this.app, el);
			secret.setValue(this.draft.apiKeySecret);
			secret.onChange((value) => {
				this.draft.apiKeySecret = (value ?? '').trim();
			});
			return secret;
		});

		this.errorEl = contentEl.createDiv({ cls: 'ai-notes-error' });
		const btnRow = contentEl.createDiv({ cls: 'ai-notes-buttons' });
		const cancelBtn = btnRow.createEl('button', { text: t('modal.btn.cancel') });
		cancelBtn.onclick = () => this.close();
		const saveBtn = btnRow.createEl('button', { cls: 'mod-cta ai-notes-profile-save', text: t('profiles.save') });
		saveBtn.onclick = () => this.save();
		this.aliasInput.focus();
	}

	private applyPreset(id: string): void {
		if (id === 'custom') return;
		if (!PRESET_IDS.includes(id as PresetId)) return;
		const preset = PROVIDER_PRESETS[id as Exclude<PresetId, 'custom'>];
		this.draft.provider = preset.provider;
		this.draft.baseUrl = preset.baseUrl;
		this.draft.model = preset.model;
		if (this.baseUrlInput) this.baseUrlInput.value = preset.baseUrl;
		if (this.modelInput) this.modelInput.value = preset.model;
	}

	private save(): void {
		const profile: ModelProfile = {
			id: this.draft.id,
			alias: normalizeAlias(this.aliasInput?.value ?? this.draft.alias),
			provider: this.draft.provider,
			baseUrl: (this.baseUrlInput?.value ?? this.draft.baseUrl).trim(),
			model: (this.modelInput?.value ?? this.draft.model).trim(),
			apiKeySecret: this.draft.apiKeySecret.trim(),
		};
		const others = this.plugin.settings.profiles.filter((p) => p.id !== profile.id);
		const error = validateProfile(profile, others);
		if (error) {
			this.errorEl.setText(t(`profiles.error.${error}`, { alias: profile.alias }));
			return;
		}
		if (!profile.id) {
			profile.id = profileIdForAlias(profile.alias, this.plugin.settings.profiles.map((p) => p.id));
		}
		this.onSave(profile);
		this.close();
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
