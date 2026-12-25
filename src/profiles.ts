import { ModelProfile, ProviderId } from './types';
import { PROVIDER_PRESETS } from './providers';

export const ALIAS_MAX_LEN = 32;
const ALIAS_RE = /^[\p{L}\p{N}_-]{1,32}$/u;

export function normalizeAlias(raw: string): string {
	return (raw ?? '').trim().replace(/^@+/, '').trim();
}

export function isValidAlias(raw: string): boolean {
	const alias = normalizeAlias(raw);
	return alias.length > 0 && alias.length <= ALIAS_MAX_LEN && ALIAS_RE.test(alias);
}

/** Стартовые профили для @-команд (можно редактировать и удалять в настройках). */
export function createDefaultProfiles(): ModelProfile[] {
	const p = PROVIDER_PRESETS;
	return [
		{ id: 'p-deep', alias: 'Deep', provider: 'openai', baseUrl: p.deepseek.baseUrl, model: p.deepseek.model, apiKeySecret: '' },
		{ id: 'p-gpt', alias: 'GPT', provider: 'openai', baseUrl: p.openai.baseUrl, model: p.openai.model, apiKeySecret: '' },
		{ id: 'p-giga', alias: 'Giga', provider: 'gigachat', baseUrl: p.gigachat.baseUrl, model: p.gigachat.model, apiKeySecret: '' },
		{ id: 'p-yandex', alias: 'Yandex', provider: 'openai', baseUrl: p.yandex.baseUrl, model: p.yandex.model, apiKeySecret: '' },
		{ id: 'p-local', alias: 'Local', provider: 'openai', baseUrl: p.ollama.baseUrl, model: p.ollama.model, apiKeySecret: '' },
		{ id: 'p-opencode', alias: 'OpenCode', provider: 'openai', baseUrl: p.opencode.baseUrl, model: p.opencode.model, apiKeySecret: '' },
	];
}

export function profileIdForAlias(alias: string, existingIds: Iterable<string>): string {
	const base = `p-${normalizeAlias(alias).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-') || 'profile'}`;
	const used = new Set(existingIds);
	if (!used.has(base)) return base;
	let n = 2;
	while (used.has(`${base}-${n}`)) n++;
	return `${base}-${n}`;
}

function isProvider(value: unknown): value is ProviderId {
	return value === 'openai' || value === 'gigachat';
}

/**
 * Нормализует список профилей из data.json: валидные алиасы/URL, уникальные id и алиасы
 * (без учёта регистра), provider только openai/gigachat.
 */
export function normalizeProfiles(raw: unknown): ModelProfile[] {
	if (!Array.isArray(raw)) return [];
	const out: ModelProfile[] = [];
	const ids = new Set<string>();
	const aliases = new Set<string>();
	for (const item of raw) {
		if (!item || typeof item !== 'object') continue;
		const obj = item as Record<string, unknown>;
		const alias = normalizeAlias(typeof obj.alias === 'string' ? obj.alias : '');
		if (!isValidAlias(alias)) continue;
		const aliasKey = alias.toLowerCase();
		if (aliases.has(aliasKey)) continue;
		const baseUrl = typeof obj.baseUrl === 'string' ? obj.baseUrl.trim() : '';
		if (!/^https?:\/\/\S+/i.test(baseUrl)) continue;
		const provider: ProviderId = isProvider(obj.provider) ? obj.provider : 'openai';
		const model = typeof obj.model === 'string' ? obj.model.trim() : '';
		const apiKeySecret = typeof obj.apiKeySecret === 'string' ? obj.apiKeySecret.trim() : '';
		let id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
		if (!id || ids.has(id)) {
			id = profileIdForAlias(alias, ids);
		}
		ids.add(id);
		aliases.add(aliasKey);
		out.push({ id, alias, provider, baseUrl, model, apiKeySecret });
	}
	return out;
}

export function findProfileByAlias(profiles: ModelProfile[], alias: string): ModelProfile | undefined {
	const key = normalizeAlias(alias).toLowerCase();
	if (!key) return undefined;
	return profiles.find((p) => p.alias.toLowerCase() === key);
}

export type ProfileValidationError = 'alias' | 'duplicate' | 'baseUrl';

/** Проверяет поля профиля (id исключается при проверке уникальности алиаса). */
export function validateProfile(
	profile: { alias: string; baseUrl: string; id?: string },
	others: ModelProfile[],
): ProfileValidationError | null {
	const alias = normalizeAlias(profile.alias);
	if (!isValidAlias(alias)) return 'alias';
	if (others.some((p) => p.alias.toLowerCase() === alias.toLowerCase() && (!profile.id || p.id !== profile.id))) {
		return 'duplicate';
	}
	if (!/^https?:\/\/\S+/i.test((profile.baseUrl ?? '').trim())) return 'baseUrl';
	return null;
}

/** Профили, подходящие под введённый после @ текст (для автодополнения). */
export function suggestProfileAliases(profiles: ModelProfile[], query: string): ModelProfile[] {
	const q = normalizeAlias(query).toLowerCase();
	return profiles
		.filter((p) => !q || p.alias.toLowerCase().startsWith(q))
		.slice()
		.sort((a, b) => a.alias.toLowerCase().localeCompare(b.alias.toLowerCase()));
}
