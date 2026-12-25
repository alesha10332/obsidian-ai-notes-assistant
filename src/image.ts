import { t } from './i18n';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

/** Проверяет тип и размер файла изображения; бросает локализованную ошибку. */
export function validateImageFile(file: { type?: string; size?: number }): void {
	const type = (file.type ?? '').toLowerCase();
	if (!ALLOWED_IMAGE_TYPES.has(type)) throw new Error(t('modal.error.imageType'));
	if ((file.size ?? 0) > MAX_IMAGE_BYTES) {
		throw new Error(t('modal.error.imageTooLarge', { mb: Math.round(MAX_IMAGE_BYTES / 1024 / 1024) }));
	}
}

/** Читает изображение в data URL (data:image/...;base64,...). */
export function readImageFile(file: File): Promise<string> {
	return new Promise((resolve, reject) => {
		try {
			validateImageFile(file);
		} catch (e) {
			reject(e instanceof Error ? e : new Error(String(e)));
			return;
		}
		const reader = new FileReader();
		reader.onerror = () => reject(new Error(t('modal.error.imageRead')));
		reader.onload = () => {
			const result = typeof reader.result === 'string' ? reader.result : '';
			if (!result.startsWith('data:image/')) {
				reject(new Error(t('modal.error.imageType')));
				return;
			}
			resolve(result);
		};
		reader.readAsDataURL(file);
	});
}

/** Достаёт изображение из буфера обмена (вставка скриншота). */
export function imageFromClipboard(data: DataTransfer | null | undefined): File | null {
	if (!data) return null;
	if (data.items) {
		for (let i = 0; i < data.items.length; i++) {
			const item = data.items[i];
			if (item.kind === 'file' && item.type.startsWith('image/')) {
				const file = item.getAsFile();
				if (file) return file;
			}
		}
	}
	if (data.files) {
		for (let i = 0; i < data.files.length; i++) {
			const file = data.files[i];
			if ((file.type ?? '').startsWith('image/')) return file;
		}
	}
	return null;
}
