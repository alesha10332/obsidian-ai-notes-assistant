import { requestUrl } from 'obsidian';
import { AiConfig, ChatMessage, FormatId, getFormat } from './types';
import { clamp, errText } from './utils';
import { t } from './i18n';

export interface ApiMessage {
	role: 'system' | 'user' | 'assistant';
	content: string;
}

export interface ChatCompletionOptions {
	signal?: AbortSignal;
	/** Вызывается по мере поступления текста (только при config.streaming и fetch-пути). */
	onDelta?: (delta: string, full: string) => void;
}

export class AiCancelledError extends Error {
	constructor() {
		super(t('ai.error.cancelled'));
		this.name = 'AiCancelledError';
	}
}

export class AiTimeoutError extends Error {
	constructor(timeoutSec: number) {
		super(t('ai.error.timeout', { sec: timeoutSec }));
		this.name = 'AiTimeoutError';
	}
}

/** Ошибка HTTP-статуса API (не надо повторять запрос через requestUrl). */
export class AiApiError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'AiApiError';
	}
}

/** Семантическая ошибка ответа: отказ модели, пустой ответ и т.п. */
export class AiResponseError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'AiResponseError';
	}
}

export function normalizeBaseUrl(baseUrl: string): string {
	return (baseUrl ?? '').trim().replace(/\/+$/, '');
}

export function apiHeaders(config: Pick<AiConfig, 'apiKey'>, withJson = true, stream = false): Record<string, string> {
	const headers: Record<string, string> = {};
	if (withJson) headers['Content-Type'] = 'application/json';
	if (stream) headers['Accept'] = 'text/event-stream';
	const key = (config.apiKey ?? '').trim();
	if (key) headers['Authorization'] = `Bearer ${key}`;
	return headers;
}

export function extractApiError(data: unknown, fallback: string): string {
	if (data && typeof data === 'object') {
		const obj = data as Record<string, unknown>;
		const err = obj.error;
		if (typeof err === 'string') return err;
		if (err && typeof err === 'object') {
			const msg = (err as Record<string, unknown>).message;
			if (typeof msg === 'string') return msg;
		}
		if (typeof obj.message === 'string') return obj.message;
		if (typeof obj.detail === 'string') return obj.detail;
	}
	return fallback;
}

function apiStatusError(status: number, message: string): Error {
	let hint = '';
	if (status === 401 || status === 403) hint = t('ai.hint.401');
	else if (status === 404) hint = t('ai.hint.404');
	else if (status === 429) hint = t('ai.hint.429');
	return new AiApiError(t('ai.error.apiStatus', { status, msg: message || '—' }) + hint);
}

function typedError(error: unknown, timedOut: boolean, timeoutSec: number, externalAborted: boolean): Error {
	if (externalAborted) return new AiCancelledError();
	if (timedOut) return new AiTimeoutError(timeoutSec);
	return error instanceof Error ? error : new Error(String(error));
}

function contentFromValue(content: unknown): string {
	if (typeof content === 'string') return content;
	if (Array.isArray(content)) {
		return content
			.map((part) => {
				if (typeof part === 'string') return part;
				if (part && typeof part === 'object') {
					const text = (part as { text?: unknown }).text;
					if (typeof text === 'string') return text;
				}
				return '';
			})
			.join('');
	}
	return '';
}

/** Достаёт content из полного ответа /chat/completions; бросает при refusal. */
export function extractResponseContent(data: unknown): string {
	if (!data || typeof data !== 'object') return '';
	const choice = (data as { choices?: Array<Record<string, unknown>> }).choices?.[0];
	if (!choice) return '';
	const message = (choice.message ?? {}) as Record<string, unknown>;
	if (typeof message.refusal === 'string' && message.refusal.trim()) {
		throw new AiResponseError(t('ai.error.refusal', { msg: message.refusal.trim() }));
	}
	const content = message.content ?? choice.text;
	return contentFromValue(content).trim();
}

/** Достаёт delta.content из SSE-чанка; бросает при refusal. */
export function extractDeltaContent(chunk: unknown): string {
	if (!chunk || typeof chunk !== 'object') return '';
	const obj = chunk as Record<string, unknown>;
	if (obj.error) throw new AiResponseError(extractApiError(obj, 'stream error'));
	const choice = (obj.choices as Array<Record<string, unknown>> | undefined)?.[0];
	if (!choice) return '';
	const delta = (choice.delta ?? choice.message ?? {}) as Record<string, unknown>;
	if (typeof delta.refusal === 'string' && delta.refusal.trim()) {
		throw new AiResponseError(t('ai.error.refusal', { msg: delta.refusal.trim() }));
	}
	return contentFromValue(delta.content);
}

async function readSseStream(
	body: ReadableStream<Uint8Array>,
	timeoutSignal: AbortSignal,
	onDelta?: (delta: string, full: string) => void,
): Promise<string> {
	const reader = body.getReader();
	const decoder = new TextDecoder();
	let buffer = '';
	let full = '';
	const processLine = (rawLine: string): void => {
		const line = rawLine.replace(/\r$/, '');
		if (!line.startsWith('data:')) return;
		const payload = line.slice(5).trim();
		if (!payload || payload === '[DONE]') return;
		let chunk: unknown;
		try {
			chunk = JSON.parse(payload);
		} catch {
			return;
		}
		const delta = extractDeltaContent(chunk);
		if (delta) {
			full += delta;
			onDelta?.(delta, full);
		}
	};
	try {
		for (;;) {
			if (timeoutSignal.aborted) break;
			const { done, value } = await reader.read();
			if (done) break;
			buffer += decoder.decode(value, { stream: true });
			let idx: number;
			while ((idx = buffer.indexOf('\n')) >= 0) {
				const line = buffer.slice(0, idx);
				buffer = buffer.slice(idx + 1);
				processLine(line);
			}
		}
		buffer += decoder.decode();
		if (buffer.trim()) processLine(buffer);
	} finally {
		try {
			reader.releaseLock();
		} catch {
			// ignore
		}
	}
	return full.trim();
}

function parseSseText(text: string, onDelta?: (delta: string, full: string) => void): string {
	let full = '';
	for (const line of text.split(/\r?\n/)) {
		if (!line.startsWith('data:')) continue;
		const payload = line.slice(5).trim();
		if (!payload || payload === '[DONE]') continue;
		try {
			const chunk = JSON.parse(payload);
			const delta = extractDeltaContent(chunk);
			if (delta) {
				full += delta;
				onDelta?.(delta, full);
			}
		} catch (e) {
			if (e instanceof AiResponseError) throw e;
		}
	}
	return full.trim();
}

async function requestViaRequestUrl(
	baseUrl: string,
	url: string,
	headers: Record<string, string>,
	body: Record<string, unknown>,
	timeoutMs: number,
	options: ChatCompletionOptions,
): Promise<string> {
	const timeoutSec = Math.max(1, Math.round(timeoutMs / 1000));
	const nonStreamBody = { ...body, stream: false };
	let timeoutId: ReturnType<typeof setTimeout> | undefined;
	let abortHandler: (() => void) | undefined;
	let timedOut = false;
	try {
		const requestPromise = requestUrl({
			url,
			method: 'POST',
			headers,
			body: JSON.stringify(nonStreamBody),
			throw: false,
		});
		const guards: Promise<never>[] = [];
		guards.push(
			new Promise<never>((_, reject) => {
				timeoutId = setTimeout(() => {
					timedOut = true;
					reject(new AiTimeoutError(timeoutSec));
				}, timeoutMs);
			}),
		);
		if (options.signal) {
			const signal = options.signal;
			guards.push(
				new Promise<never>((_, reject) => {
					abortHandler = () => reject(new AiCancelledError());
					if (signal.aborted) abortHandler();
					else signal.addEventListener('abort', abortHandler, { once: true });
				}),
			);
		}
		const resp = await Promise.race([requestPromise, ...guards]);
		if (options.signal?.aborted) throw new AiCancelledError();
		let data: unknown = null;
		try {
			data = resp.json;
		} catch {
			// ignore
		}
		if (resp.status >= 400) {
			const fallback = (resp.text || '').trim().slice(0, 300);
			throw apiStatusError(resp.status, extractApiError(data, fallback));
		}
		const text = extractResponseContent(data);
		if (!text) throw new AiResponseError(t('ai.error.emptyResponse'));
		options.onDelta?.(text, text);
		return text;
	} catch (e) {
		if (
			e instanceof AiCancelledError ||
			e instanceof AiTimeoutError ||
			e instanceof AiApiError ||
			e instanceof AiResponseError
		) {
			throw e;
		}
		if (options.signal?.aborted) throw new AiCancelledError();
		if (timedOut) throw new AiTimeoutError(timeoutSec);
		throw new Error(t('ai.error.connectFailed', { url: baseUrl, err: errText(e) }));
	} finally {
		if (timeoutId) clearTimeout(timeoutId);
		if (abortHandler) options.signal?.removeEventListener('abort', abortHandler);
	}
}

/**
 * Запрос к OpenAI-совместимому /chat/completions.
 * Поддерживает таймаут, отмену (AbortSignal), стриминг (fetch + SSE) и фолбэк на requestUrl.
 */
export async function chatCompletion(
	config: AiConfig,
	messages: ApiMessage[],
	options: ChatCompletionOptions = {},
): Promise<string> {
	const baseUrl = normalizeBaseUrl(config.baseUrl);
	if (!baseUrl) throw new Error(t('ai.error.noBaseUrl'));
	const timeoutSec = Number.isFinite(config.timeoutSec) && config.timeoutSec >= 5 ? config.timeoutSec : 120;
	const timeoutMs = timeoutSec * 1000;
	const url = `${baseUrl}/chat/completions`;
	const wantsStream = Boolean(options.onDelta && config.streaming);
	const body: Record<string, unknown> = { messages, stream: wantsStream };
	const model = (config.model ?? '').trim();
	if (model) body.model = model;
	if (config.sendTemperature) body.temperature = clamp(config.temperature, 0, 2);
	if (Number.isFinite(config.maxTokens) && config.maxTokens > 0) body.max_tokens = Math.floor(config.maxTokens);
	const headers = apiHeaders(config, true, wantsStream);

	if (options.signal?.aborted) throw new AiCancelledError();
	const controller = new AbortController();
	let timedOut = false;
	let externalAborted = false;
	const timer = setTimeout(() => {
		timedOut = true;
		controller.abort();
	}, timeoutMs);
	const onExternalAbort = (): void => {
		externalAborted = true;
		controller.abort();
	};
	options.signal?.addEventListener('abort', onExternalAbort, { once: true });

	try {
		if (typeof fetch !== 'function') {
			return await requestViaRequestUrl(baseUrl, url, headers, body, timeoutMs, options);
		}
		let resp: Response | null = null;
		let fetchError: unknown = null;
		try {
			resp = await fetch(url, {
				method: 'POST',
				headers,
				body: JSON.stringify(body),
				signal: controller.signal,
			});
		} catch (e) {
			fetchError = e;
		}
		if (fetchError || !resp) {
			if (externalAborted) throw new AiCancelledError();
			if (timedOut) throw new AiTimeoutError(timeoutSec);
			// Ошибка сети/CORS до получения ответа — пробуем requestUrl без стриминга.
			return await requestViaRequestUrl(baseUrl, url, headers, body, timeoutMs, options);
		}
		if (!resp.ok) {
			const rawText = await resp.text().catch(() => '');
			let data: unknown = null;
			try {
				data = JSON.parse(rawText);
			} catch {
				// ignore
			}
			throw apiStatusError(resp.status, extractApiError(data, rawText.trim().slice(0, 300)));
		}
		const contentType = (resp.headers.get('content-type') || '').toLowerCase();
		try {
			if (wantsStream && resp.body && contentType.includes('text/event-stream')) {
				const text = await readSseStream(resp.body, controller.signal, options.onDelta);
				if (!text) throw new AiResponseError(t('ai.error.emptyResponse'));
				return text;
			}
			if (contentType.includes('text/event-stream')) {
				const text = parseSseText(await resp.text(), options.onDelta);
				if (!text) throw new AiResponseError(t('ai.error.emptyResponse'));
				return text;
			}
			const data: unknown = await resp.json();
			const text = extractResponseContent(data);
			if (!text) throw new AiResponseError(t('ai.error.emptyResponse'));
			options.onDelta?.(text, text);
			return text;
		} catch (e) {
			if (e instanceof AiCancelledError || e instanceof AiResponseError || e instanceof AiApiError) throw e;
			if (externalAborted) throw new AiCancelledError();
			if (timedOut) throw new AiTimeoutError(timeoutSec);
			throw e instanceof Error ? e : new Error(errText(e));
		}
	} finally {
		clearTimeout(timer);
		options.signal?.removeEventListener('abort', onExternalAbort);
	}
}

/** Проверка подключения: GET {baseUrl}/models. */
export async function checkApiConnection(config: Pick<AiConfig, 'baseUrl' | 'apiKey'>): Promise<string> {
	const baseUrl = normalizeBaseUrl(config.baseUrl);
	if (!baseUrl) throw new Error(t('ai.check.noBaseUrl'));
	let resp;
	try {
		resp = await requestUrl({
			url: `${baseUrl}/models`,
			method: 'GET',
			headers: apiHeaders(config, false),
			throw: false,
		});
	} catch (e) {
		throw new Error(t('ai.check.failedConnect', { url: baseUrl, err: errText(e) }));
	}
	let data: unknown = null;
	try {
		data = resp.json;
	} catch {
		// ignore
	}
	if (resp.status >= 400) {
		const fallback = (resp.text || '').trim().slice(0, 200);
		throw new Error(t('ai.check.failedStatus', { status: resp.status, msg: extractApiError(data, fallback) || '—' }));
	}
	const list = (data as { data?: unknown[] } | null)?.data;
	if (Array.isArray(list)) return t('ai.check.okModels', { count: list.length });
	return t('ai.check.ok');
}

/** Сообщения для конструктора заметок. */
export function buildGenerationMessages(formatId: FormatId, source: string, extraInstruction: string): ApiMessage[] {
	const fmt = getFormat(formatId);
	const instruction = formatId === 'custom' ? extraInstruction.trim() : fmt.instruction;
	const extra = formatId === 'custom' ? '' : extraInstruction.trim();
	const parts = [
		t('prompt.gen.format', { label: fmt.label }),
		t('prompt.gen.instruction', { instruction: instruction || t('prompt.gen.customFallback') }),
	];
	if (extra) parts.push(t('prompt.gen.extra', { extra }));
	parts.push(t('prompt.gen.source'), '"""', source.trim(), '"""');
	return [
		{ role: 'system', content: t('prompt.gen.system') },
		{ role: 'user', content: parts.join('\n\n') },
	];
}

/** Сообщения для чата по материалам (с историей и контекстом заметок). */
export function buildChatMessages(params: {
	history: ChatMessage[];
	userText: string;
	contextBlock: string;
	historyBudgetChars?: number;
}): ApiMessage[] {
	const { history, userText, contextBlock } = params;
	const budgetTotal = params.historyBudgetChars ?? 8000;
	const systemParts = [t('prompt.chat.system'), t('prompt.chat.contextRule'), t('prompt.chat.noContextRule'), t('prompt.chat.style')];
	if (contextBlock.trim()) {
		systemParts.push('', t('prompt.chat.contextTitle'), '', contextBlock.trim());
	} else {
		systemParts.push('', t('prompt.chat.noContext'));
	}

	const trimmed: ApiMessage[] = [];
	let budget = budgetTotal;
	for (let i = history.length - 1; i >= 0; i--) {
		const m = history[i];
		if (m.error || !m.content) continue;
		const content = m.content.length > 4000 ? m.content.slice(-4000) : m.content;
		if (trimmed.length >= 2 && budget - content.length < 0) break;
		budget -= content.length;
		trimmed.unshift({ role: m.role, content });
		if (trimmed.length >= 20) break;
	}

	return [{ role: 'system', content: systemParts.join('\n') }, ...trimmed, { role: 'user', content: userText }];
}
