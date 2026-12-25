import { FormatId } from './types';
import { t } from './i18n';

export interface PromptTemplate {
	id: string;
	label: string;
	instruction: string;
	/** Формат конструктора, который выбирается вместе с шаблоном. */
	format: FormatId;
}

const TEMPLATE_IDS = ['meeting', 'risks', 'actions', 'ideas', 'summary'] as const;

/** Встроенная библиотека шаблонов промптов (локализована через i18n). */
export function getTemplates(): PromptTemplate[] {
	return TEMPLATE_IDS.map(
		(id): PromptTemplate => ({
			id,
			label: t(`template.${id}.label`),
			instruction: t(`template.${id}.instruction`),
			format: 'custom',
		}),
	);
}

export function getTemplate(id: string): PromptTemplate | undefined {
	return getTemplates().find((tpl) => tpl.id === id);
}
