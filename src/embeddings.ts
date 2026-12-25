import { requestUrl } from 'obsidian';
import { apiHeaders, assertAllowedUrl, extractApiError, normalizeBaseUrl } from './ai';
import { t } from './i18n';

export interface EmbeddingConfig {
	baseUrl: string;
	apiKey: string;
	model: string;
	timeoutSec?: number;
	/** Строгий локальный режим: только localhost/127.0.0.1/::1. */
	localOnly?: boolean;
}

/** Запрос к OpenAI-совместимому /embeddings. */
export async function embedTexts(
	config: EmbeddingConfig,
	inputs: string[],
	signal?: AbortSignal,
): Promise<number[][]> {
	if (inputs.length === 0) return [];
	const baseUrl = normalizeBaseUrl(config.baseUrl);
	if (!baseUrl) throw new Error(t('ai.error.noBaseUrl'));
	const model = (config.model ?? '').trim();
	if (!model) throw new Error(t('settings.embeddingsModel.name'));
	const url = `${baseUrl}/embeddings`;
	assertAllowedUrl(url, config.localOnly);
	const timeoutSec = Math.max(5, config.timeoutSec ?? 30);
	const timeoutMs = timeoutSec * 1000;

	let timeoutId: number | undefined;
	let abortHandler: (() => void) | undefined;
	let timedOut = false;
	try {
		const requestPromise = requestUrl({
			url,
			method: 'POST',
			headers: apiHeaders({ apiKey: config.apiKey }, true),
			body: JSON.stringify({ model, input: inputs }),
			throw: false,
		});
		const guards: Promise<never>[] = [
			new Promise<never>((_, reject) => {
				timeoutId = window.setTimeout(() => {
					timedOut = true;
					reject(new Error(t('ai.error.timeout', { sec: timeoutSec })));
				}, timeoutMs);
			}),
		];
		if (signal) {
			const sig = signal;
			guards.push(
				new Promise<never>((_, reject) => {
					abortHandler = () => reject(new Error(t('ai.error.cancelled')));
					if (sig.aborted) abortHandler();
					else sig.addEventListener('abort', abortHandler, { once: true });
				}),
			);
		}
		const resp = await Promise.race([requestPromise, ...guards]);
		let data: unknown = null;
		try {
			data = resp.json;
		} catch {
			// ignore
		}
		if (resp.status >= 400) {
			const fallback = (resp.text || '').trim().slice(0, 200);
			throw new Error(
				t('ai.error.apiStatus', { status: resp.status, msg: extractApiError(data, fallback) || '—' }),
			);
		}
		const list = (data as { data?: Array<{ index?: number; embedding?: unknown }> } | null)?.data;
		if (!Array.isArray(list) || list.length !== inputs.length) {
			throw new Error(t('ai.error.emptyResponse'));
		}
		const sorted = list.slice().sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
		return sorted.map((item) => {
			const vector = item.embedding;
			if (!Array.isArray(vector) || vector.some((v) => typeof v !== 'number' || !Number.isFinite(v))) {
				throw new Error(t('ai.error.emptyResponse'));
			}
			return vector as number[];
		});
	} catch (e) {
		if (timedOut) throw new Error(t('ai.error.timeout', { sec: timeoutSec }));
		throw e;
	} finally {
		if (timeoutId) window.clearTimeout(timeoutId);
		if (signal && abortHandler) signal.removeEventListener('abort', abortHandler);
	}
}

/** Косинусная близость двух векторов; 0 для пустых/нулевых векторов. */
export function cosineSimilarity(a: number[], b: number[]): number {
	const n = Math.min(a.length, b.length);
	if (n === 0) return 0;
	let dot = 0;
	let na = 0;
	let nb = 0;
	for (let i = 0; i < n; i++) {
		const x = a[i];
		const y = b[i];
		dot += x * y;
		na += x * x;
		nb += y * y;
	}
	if (na === 0 || nb === 0) return 0;
	return dot / (Math.sqrt(na) * Math.sqrt(nb));
}
