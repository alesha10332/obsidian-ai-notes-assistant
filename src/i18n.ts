import { getLanguage } from 'obsidian';

export type Locale = 'ru' | 'en';

let currentLocale: Locale = 'ru';

/** Язык интерфейса Obsidian через официальный API getLanguage(). */
export function detectLocale(): Locale {
	try {
		const lang = getLanguage();
		if (lang) return lang.toLowerCase().startsWith('ru') ? 'ru' : 'en';
	} catch {
		// ignore
	}
	const nav = typeof navigator !== 'undefined' ? navigator.language : '';
	return nav && nav.toLowerCase().startsWith('ru') ? 'ru' : 'en';
}

export function setLocale(locale: Locale): void {
	currentLocale = locale;
}

export function getLocale(): Locale {
	return currentLocale;
}

const ru: Record<string, string> = {
	'default.heading': '## ИИ: {format} — {date}',

	'ribbon.addNotes': 'ИИ: добавить в заметки',
	'ribbon.chat': 'ИИ-чат по заметкам',
	'cmd.openBuilder': 'Добавить в заметки с ИИ…',
	'cmd.processSelection': 'ИИ: обработать выделенный текст…',
	'cmd.openChat': 'Открыть ИИ-чат по заметкам',
	'menu.processSelection': 'ИИ: обработать выделенное…',
	'menu.chatSelection': 'ИИ-чат: спросить по выделению',
	'notice.rightSidebarFail': 'Не удалось открыть правую боковую панель.',
	'notice.apiError': 'Ошибка API',

	'format.checklist.label': 'Чек-лист',
	'format.checklist.heading': 'Чек-лист',
	'format.checklist.instruction':
		'Преврати исходный текст в конкретный чек-лист действий. Оформление: при необходимости короткий заголовок `### ...`, затем пункты строго в формате `- [ ] действие`. Пункты краткие, начинаются с глагола в инфинитиве; сроки, имена и важные детали сохраняй. Не больше 12 пунктов.',
	'format.ideas.label': 'Идеи',
	'format.ideas.heading': 'Идеи',
	'format.ideas.instruction':
		'Сформулируй идеи, варианты или предложения на основе исходного текста. Оформление: маркированный список `- **Короткая идея** — пояснение в одном предложении.` От 3 до 10 идей; при необходимости можно сгруппировать подзаголовками `### ...`.',
	'format.summary.label': 'Конспект',
	'format.summary.heading': 'Конспект',
	'format.summary.instruction':
		'Сделай структурированный конспект исходного текста. Оформление: `### Кратко` — 1–2 предложения; `### Ключевые тезисы` — маркированный список; при наличии — `### Решения и шаги` — чек-лист `- [ ] ...`. Сохрани важные имена, даты и числа.',
	'format.custom.label': 'Своя инструкция',
	'format.custom.heading': 'Заметка',

	'modal.builder.title': 'ИИ: добавить в заметки',
	'modal.builder.hint':
		'Вставьте или напишите текст и выберите формат. ИИ подготовит Markdown, вы проверите результат и выберете заметку, куда его добавить.',
	'modal.sourceLabel': 'Исходный текст',
	'modal.sourcePlaceholder': 'Вставьте сюда мысли, заметку или задачу…',
	'modal.formatName': 'Формат',
	'modal.formatDesc': 'Чек-лист, идеи, конспект или своя инструкция',
	'modal.templateName': 'Шаблон',
	'modal.templateDesc': 'Готовые инструкции для типовых задач',
	'modal.instructionCustomName': 'Своя инструкция (обязательно)',
	'modal.instructionCustomDesc': 'Опишите, что ИИ должен сделать с исходным текстом',
	'modal.instructionCustomPlaceholder': 'Например: выдели риски и открытые вопросы, оформи списком',
	'modal.instructionExtraName': 'Дополнительное пожелание (необязательно)',
	'modal.instructionExtraDesc': 'Например: добавить сроки и ответственных; короче; с примерами',
	'modal.instructionExtraPlaceholder': 'Необязательно',
	'modal.btn.cancel': 'Отмена',
	'modal.btn.generate': 'Сгенерировать',
	'modal.btn.generating': 'Генерирую…',
	'modal.error.emptySource': 'Вставьте текст или выделите фрагмент в заметке.',
	'modal.error.emptyInstruction': 'Для формата «Своя инструкция» напишите инструкцию для ИИ.',
	'modal.error.emptyResult': 'ИИ вернул пустой ответ.',
	'modal.error.emptyResultText': 'Пустой текст — нечего добавлять.',
	'modal.error.noTarget': 'Сначала выберите заметку.',
	'modal.error.noteGone': 'Заметка «{path}» больше не существует.',
	'modal.result.title': 'Результат ИИ',
	'modal.result.hint':
		'Проверьте и при необходимости отредактируйте текст. Затем выберите заметку, куда его добавить — в конец заметки будет дописан блок с датой.',
	'modal.result.noTarget': 'Заметка не выбрана',
	'modal.result.targetPrefix': 'Куда: {path}',
	'modal.btn.chooseNote': 'Выбрать заметку…',
	'modal.btn.back': 'Назад',
	'modal.btn.insert': 'Добавить в заметку',
	'modal.btn.inserting': 'Добавляю…',
	'modal.notice.inserted': 'Добавлено в «{name}»',
	'modal.notice.insertFailed': 'Не удалось добавить: {err}',
	'picker.placeholder': 'Найти заметку или ввести имя новой…',
	'picker.empty': 'Ничего не найдено — введите имя, чтобы создать заметку',
	'picker.createItem': '＋ Создать заметку «{name}»',
	'picker.createHint': 'новая заметка',
	'picker.rootFolder': 'корень хранилища',
	'picker.createFailed': 'Не удалось создать заметку: {err}',

	'chat.title': 'ИИ-чат по заметкам',
	'chat.new': 'Новый чат',
	'chat.newTitle': 'Очистить историю чата',
	'chat.contextLabel': 'Контекст:',
	'chat.ctx.current': 'Текущая заметка',
	'chat.ctx.selection': 'Выделенный текст',
	'chat.ctx.vault': 'Поиск по заметкам',
	'chat.ctx.none': 'Без контекста',
	'chat.placeholder': 'Задайте вопрос по заметкам… (Enter — отправить, Shift+Enter — новая строка)',
	'chat.send': 'Отправить',
	'chat.stop': 'Остановить',
	'chat.thinking': 'Думает…',
	'chat.searching': 'Ищу по заметкам и думаю…',
	'chat.emptyTitle': 'Спросите что-нибудь по заметкам',
	'chat.emptyText':
		'Например: «Кратко перескажи эту заметку», «Какие идеи можно развить?», «Что в материалах сказано про …». Выберите контекст сверху.',
	'chat.hint.current': 'Текущая заметка: {name}',
	'chat.hint.noNote': 'Нет открытой заметки — вопрос будет без контекста',
	'chat.hint.selection': 'Выделено {n} симв.',
	'chat.hint.selectionIn': ' ({name})',
	'chat.hint.selectionEmpty': 'Выделение пустое — выберите текст в заметке',
	'chat.hint.vault': 'Поиск по всем заметкам хранилища ({n} шт.) по каждому вопросу',
	'chat.hint.none': 'Без контекста — только ваш вопрос',
	'chat.sourcesPrefix': 'Источники: ',
	'chat.copy': 'Копировать',
	'chat.copied': 'Скопировано',
	'chat.clearTitle': 'Очистить чат?',
	'chat.clearText': 'История текущего чата будет удалена.',
	'chat.clearConfirm': 'Очистить',
	'chat.btn.cancel': 'Отмена',
	'chat.stopped': 'Остановлено',
	'chat.errorPrefix': 'Не удалось получить ответ: {err}',
	'chat.noApiUrl': 'Не указан API Base URL. Откройте «Настройки → AI Notes Assistant».',

	'settings.baseUrl.name': 'API Base URL',
	'settings.baseUrl.desc':
		'Полный адрес до /v1. Примеры: https://api.openai.com/v1 · https://openrouter.ai/api/v1 · https://api.deepseek.com/v1 · http://localhost:11434/v1 · http://127.0.0.1:8765/v1 (мост OpenCode).',
	'settings.apiKey.name': 'API-ключ',
	'settings.apiKey.desc':
		'Хранится в SecretStorage Obsidian, а не в data.json плагина. Выберите существующий секрет или создайте новый (например, «AI Notes Assistant»). Для локального сервера или моста OpenCode можно оставить пустым.',
	'settings.model.name': 'Модель',
	'settings.model.desc':
		'Например: gpt-4o-mini, openai/gpt-4o-mini, deepseek-chat, qwen2.5. Для моста OpenCode модель не важна — он использует модель OpenCode по умолчанию.',
	'settings.temperature.name': 'Температура',
	'settings.temperature.desc': 'От 0 до 1: меньше — точнее и стабильнее, больше — креативнее.',
	'settings.language.name': 'Язык интерфейса',
	'settings.language.desc': 'Авто — по языку Obsidian. Изменение применится к новым окнам и командам после перезагрузки плагина.',
	'settings.language.auto': 'Авто',
	'settings.language.ru': 'Русский',
	'settings.language.en': 'English',
	'settings.section.request': 'Параметры запроса',
	'settings.timeout.name': 'Таймаут запроса (сек)',
	'settings.timeout.desc': 'Если сервер не ответил за это время, запрос прерывается.',
	'settings.streaming.name': 'Потоковый ответ (стриминг)',
	'settings.streaming.desc':
		'Показывать ответ по мере генерации (SSE). Если провайдер не поддерживает CORS, запрос автоматически повторится без стриминга через requestUrl.',
	'settings.sendTemperature.name': 'Отправлять temperature',
	'settings.sendTemperature.desc':
		'Отключите для reasoning-моделей (o1/o3/gpt-5 и подобных), которые не принимают параметр temperature.',
	'settings.maxTokens.name': 'Лимит вывода (max_tokens)',
	'settings.maxTokens.desc': '0 — не отправлять параметр. Иначе — максимальное число токенов ответа.',
	'settings.contextChars.name': 'Лимит контекста (символов)',
	'settings.contextChars.desc':
		'Сколько символов заметок максимум отправлять вместе с вопросом (текущая заметка, выделение или найденные фрагменты). История чата ограничивается отдельно.',
	'settings.section.chat': 'Чат',
	'settings.saveChatHistory.name': 'Сохранять историю чата',
	'settings.saveChatHistory.desc':
		'Хранить последние сообщения в data.json плагина, чтобы история переживала перезапуск Obsidian (до 40 сообщений).',
	'settings.section.insert': 'Оформление вставки',
	'settings.addHeading.name': 'Заголовок с датой',
	'settings.addHeading.desc': 'Перед вставленным блоком добавлять заголовок, например «## ИИ: Чек-лист — 25.12.2026 18:00».',
	'settings.headingTemplate.name': 'Шаблон заголовка',
	'settings.headingTemplate.desc': 'Плейсхолдеры: {format} — название формата, {date} — дата и время вставки. Пусто — шаблон по умолчанию.',
	'settings.section.check': 'Проверка',
	'settings.check.name': 'Проверить подключение',
	'settings.check.desc': 'Запрос GET {Base URL}/models — проверяет адрес, доступность сервера и API-ключ.',
	'settings.check.btn': 'Проверить',
	'settings.check.checking': 'Проверяю…',
	'settings.check.ok': 'OK ✓',
	'settings.check.error': 'Ошибка',
	'settings.check.failed': 'Проверка не удалась: {err}',
	'settings.hint':
		'Подсказка: DeepSeek — https://api.deepseek.com/v1 и модель deepseek-chat; OpenRouter — https://openrouter.ai/api/v1 и модель вида openai/gpt-4o-mini; Ollama — http://localhost:11434/v1; мост OpenCode — http://127.0.0.1:8765/v1 (ключ пустой).',
	'settings.invalidUrl': 'Base URL должен начинаться с http:// или https://',

	'ai.error.noBaseUrl': 'Не указан API Base URL. Откройте «Настройки → AI Notes Assistant».',
	'ai.error.connectFailed': 'Не удалось подключиться к {url}: {err}',
	'ai.error.apiStatus': 'API вернул ошибку {status}: {msg}.',
	'ai.hint.401': ' Проверьте API-ключ в настройках.',
	'ai.hint.404': ' Проверьте Base URL и название модели.',
	'ai.hint.429': ' Слишком много запросов или закончился лимит.',
	'ai.error.emptyResponse': 'API вернул пустой или неожиданный ответ.',
	'ai.error.timeout': 'Запрос прерван по таймауту ({sec} с).',
	'ai.error.cancelled': 'Запрос отменён.',
	'ai.error.refusal': 'Модель отказалась отвечать: {msg}',
	'ai.check.noBaseUrl': 'Не указан API Base URL.',
	'ai.check.failedConnect': 'Нет связи с {url}: {err}',
	'ai.check.failedStatus': 'Сервер ответил {status}: {msg}',
	'ai.check.okModels': 'Подключение OK, доступно моделей: {count}',
	'ai.check.ok': 'Подключение OK',

	'prompt.gen.system':
		'Ты — аккуратный ассистент по работе с заметками Obsidian. Ты превращаешь черновики и фрагменты в готовый Markdown для вставки в заметку. Отвечай ТОЛЬКО готовым Markdown-результатом: без вступительных фраз, без пояснений и без обёртки ```markdown. Не выдумывай факты, которых нет в исходном тексте; если данных не хватает, формулируй нейтрально. Язык результата — язык исходного текста (по умолчанию русский).',
	'prompt.gen.format': 'Формат: {label}.',
	'prompt.gen.instruction': 'Инструкция: {instruction}',
	'prompt.gen.customFallback': 'Оформи исходный текст аккуратной заметкой в Markdown.',
	'prompt.gen.extra': 'Дополнительное пожелание пользователя: {extra}',
	'prompt.gen.source': 'Исходный текст:',
	'prompt.chat.system':
		'Ты — ИИ-помощник внутри Obsidian. Отвечай на вопросы пользователя по его заметкам и материалам.',
	'prompt.chat.contextRule':
		'Если ниже передан контекст из заметок — опирайся в первую очередь на него. Ссылайся на источники в виде [[Имя заметки]] (без пути и расширения .md), когда это уместно.',
	'prompt.chat.noContextRule':
		'Если в контексте нет нужной информации — прямо скажи об этом; можешь ответить из общих знаний, но пометь это отдельно. Не выдумывай цитаты и факты из заметок.',
	'prompt.chat.style': 'Отвечай на языке вопроса, по делу; используй Markdown, когда он помогает (списки, таблицы, короткие цитаты).',
	'prompt.chat.contextTitle': 'Контекст из заметок:',
	'prompt.chat.noContext': 'Контекст из заметок не предоставлен.',

	'retrieval.noteHeader': '### Заметка «{name}» ({path})',
	'retrieval.currentNote': '### Текущая заметка «{name}» ({path})',
	'retrieval.selectionFrom': '### Выделенный фрагмент из «{name}»',
	'retrieval.selectionOnly': '### Выделенный фрагмент',
	'retrieval.nothingFound': 'По запросу в заметках хранилища ничего не найдено.',
	'note.error.empty': 'Пустое имя заметки.',
	'note.error.dot': 'Имя заметки не должно начинаться с точки.',
	'note.error.existsFolder': 'По этому пути уже есть папка.',

	'chat.untitled': 'Новый чат',
	'chat.newSessionTitle': 'Создать новый чат',
	'chat.exportTitle': 'Экспортировать чат в заметку',
	'chat.exported': 'Чат сохранён в «{name}»',
	'chat.exportFailed': 'Не удалось экспортировать чат: {err}',
	'chat.exportEmpty': 'Чат пуст — нечего экспортировать.',
	'chat.export.defaultTitle': 'История чата с ИИ',
	'chat.export.user': 'Вы',
	'chat.export.assistant': 'ИИ',
	'chat.export.date': 'Дата',
	'chat.export.fileName': 'Чат с ИИ {date}',
	'chat.deleteTitle': 'Удалить чат?',
	'chat.deleteText': 'Текущий диалог будет удалён без возможности восстановления.',
	'chat.deleteConfirm': 'Удалить',
	'chat.deleteBtnTitle': 'Удалить текущий чат',
	'chat.insertBtn': 'В заметку',
	'chat.insertBtnTitle': 'Вставить ответ в заметку…',
	'chat.inserted': 'Ответ добавлен в «{name}»',
	'chat.regenerate': 'Ещё раз',
	'chat.regenerateTitle': 'Сгенерировать ответ заново',
	'chat.template.placeholder': 'Шаблон запроса…',
	'chat.hint.vaultSemantic': 'Поиск по заметкам ({n} шт.) с семантическим ранжированием',
	'modal.regenerate': 'Сгенерировать ещё раз',

	'template.none': 'Без шаблона',
	'template.meeting.label': 'Протокол встречи',
	'template.meeting.instruction':
		'Составь протокол встречи по исходному тексту: участники и тема (если есть), краткое резюме, принятые решения и список задач в формате `- [ ] задача — ответственный — срок` (если указаны). Оформляй как Markdown с подзаголовками `###`.',
	'template.risks.label': 'Риски и вопросы',
	'template.risks.instruction':
		'Выдели из исходного текста риски, противоречия, неясности и открытые вопросы. Оформи двумя разделами `### Риски` и `### Открытые вопросы`; каждый пункт — кратко, с пояснением и, если возможно, вариантом решения.',
	'template.actions.label': 'План действий',
	'template.actions.instruction':
		'Преврати исходный текст в пошаговый план действий: пронумерованные шаги с ожидаемым результатом, затем чек-лист `- [ ] ...` для немедленного выполнения. Сохрани сроки, имена и зависимости между шагами.',
	'template.ideas.label': 'Идеи и варианты',
	'template.ideas.instruction':
		'Предложи 5–8 идей и вариантов развития темы из исходного текста. Оформляй списком `- **Идея** — суть и ожидаемый эффект`. Сгруппируй идеи по смыслу, если это уместно.',
	'template.summary.label': 'Краткий конспект',
	'template.summary.instruction':
		'Сделай краткий структурированный конспект исходного текста: 1–2 предложения сути, ключевые тезисы списком и вывод/следующий шаг. Сохрани важные имена, даты, числа и термины.',

	'settings.semanticSearch.name': 'Семантический поиск (эмбеддинги)',
	'settings.semanticSearch.desc':
		'Опционально: переранжировать найденные заметки по семантической близости через `{Base URL}/embeddings`. Запрос и фрагменты заметок-кандидатов отправляются на API. Если эндпоинт недоступен — используется обычный поиск.',
	'settings.embeddingsModel.name': 'Модель эмбеддингов',
	'settings.embeddingsModel.desc': 'Например: text-embedding-3-small (OpenAI), nomic-embed-text (Ollama), bge-m3. Используется только при включённом семантическом поиске.',
	'settings.exportFolder.name': 'Папка для экспорта чата',
	'settings.exportFolder.desc': 'Куда сохранять Markdown-заметки при экспорте чата. Пусто — в корень хранилища.',
};

const en: Record<string, string> = {
	'default.heading': '## AI: {format} — {date}',

	'ribbon.addNotes': 'AI: add to notes',
	'ribbon.chat': 'AI notes chat',
	'cmd.openBuilder': 'Add to notes with AI…',
	'cmd.processSelection': 'AI: process selected text…',
	'cmd.openChat': 'Open AI notes chat',
	'menu.processSelection': 'AI: process selection…',
	'menu.chatSelection': 'AI chat: ask about selection',
	'notice.rightSidebarFail': 'Could not open the right sidebar.',
	'notice.apiError': 'API error',

	'format.checklist.label': 'Checklist',
	'format.checklist.heading': 'Checklist',
	'format.checklist.instruction':
		'Turn the source text into a concrete action checklist. Format: optional short `### ...` heading, then items strictly as `- [ ] action`. Keep items short, start with a verb; preserve deadlines, names and important details. At most 12 items.',
	'format.ideas.label': 'Ideas',
	'format.ideas.heading': 'Ideas',
	'format.ideas.instruction':
		'Generate ideas, options or suggestions based on the source text. Format: bullet list `- **Short idea** — one-sentence explanation.` 3 to 10 ideas; group with `### ...` subheadings if useful.',
	'format.summary.label': 'Summary',
	'format.summary.heading': 'Summary',
	'format.summary.instruction':
		'Write a structured summary of the source text. Format: `### Brief` — 1–2 sentences; `### Key points` — bullet list; if applicable `### Decisions and next steps` — checklist `- [ ] ...`. Keep important names, dates and numbers.',
	'format.custom.label': 'Custom instruction',
	'format.custom.heading': 'Note',

	'modal.builder.title': 'AI: add to notes',
	'modal.builder.hint':
		'Paste or type text and choose a format. The AI will prepare Markdown; you review the result and choose the note to append it to.',
	'modal.sourceLabel': 'Source text',
	'modal.sourcePlaceholder': 'Paste thoughts, a note or a task here…',
	'modal.formatName': 'Format',
	'modal.formatDesc': 'Checklist, ideas, summary or a custom instruction',
	'modal.templateName': 'Template',
	'modal.templateDesc': 'Ready-made instructions for common tasks',
	'modal.instructionCustomName': 'Custom instruction (required)',
	'modal.instructionCustomDesc': 'Describe what the AI should do with the source text',
	'modal.instructionCustomPlaceholder': 'For example: extract risks and open questions as a list',
	'modal.instructionExtraName': 'Extra instruction (optional)',
	'modal.instructionExtraDesc': 'For example: add deadlines and owners; make it shorter; add examples',
	'modal.instructionExtraPlaceholder': 'Optional',
	'modal.btn.cancel': 'Cancel',
	'modal.btn.generate': 'Generate',
	'modal.btn.generating': 'Generating…',
	'modal.error.emptySource': 'Paste some text or select a fragment in a note.',
	'modal.error.emptyInstruction': 'Write an instruction for the custom format.',
	'modal.error.emptyResult': 'The AI returned an empty response.',
	'modal.error.emptyResultText': 'Empty text — nothing to add.',
	'modal.error.noTarget': 'Choose a note first.',
	'modal.error.noteGone': 'Note "{path}" no longer exists.',
	'modal.result.title': 'AI result',
	'modal.result.hint':
		'Review and edit the text if needed. Then choose the note to add it to — a dated block will be appended to the end of the note.',
	'modal.result.noTarget': 'No note selected',
	'modal.result.targetPrefix': 'Target: {path}',
	'modal.btn.chooseNote': 'Choose note…',
	'modal.btn.back': 'Back',
	'modal.btn.insert': 'Add to note',
	'modal.btn.inserting': 'Adding…',
	'modal.notice.inserted': 'Added to "{name}"',
	'modal.notice.insertFailed': 'Could not add: {err}',
	'picker.placeholder': 'Search a note or type a new name…',
	'picker.empty': 'Nothing found — type a name to create a note',
	'picker.createItem': '＋ Create note "{name}"',
	'picker.createHint': 'new note',
	'picker.rootFolder': 'vault root',
	'picker.createFailed': 'Could not create note: {err}',

	'chat.title': 'AI notes chat',
	'chat.new': 'New chat',
	'chat.newTitle': 'Clear chat history',
	'chat.contextLabel': 'Context:',
	'chat.ctx.current': 'Current note',
	'chat.ctx.selection': 'Selected text',
	'chat.ctx.vault': 'Search notes',
	'chat.ctx.none': 'No context',
	'chat.placeholder': 'Ask a question about your notes… (Enter to send, Shift+Enter for a new line)',
	'chat.send': 'Send',
	'chat.stop': 'Stop',
	'chat.thinking': 'Thinking…',
	'chat.searching': 'Searching notes and thinking…',
	'chat.emptyTitle': 'Ask something about your notes',
	'chat.emptyText':
		'For example: "Summarize this note", "What ideas could be developed?", "What do the materials say about …". Choose the context above.',
	'chat.hint.current': 'Current note: {name}',
	'chat.hint.noNote': 'No open note — questions will be without context',
	'chat.hint.selection': '{n} characters selected',
	'chat.hint.selectionIn': ' ({name})',
	'chat.hint.selectionEmpty': 'Selection is empty — select text in a note',
	'chat.hint.vault': 'Searches all {n} notes in the vault for each question',
	'chat.hint.none': 'No context — just your question',
	'chat.sourcesPrefix': 'Sources: ',
	'chat.copy': 'Copy',
	'chat.copied': 'Copied',
	'chat.clearTitle': 'Clear chat?',
	'chat.clearText': 'The current chat history will be deleted.',
	'chat.clearConfirm': 'Clear',
	'chat.btn.cancel': 'Cancel',
	'chat.stopped': 'Stopped',
	'chat.errorPrefix': 'Failed to get a reply: {err}',
	'chat.noApiUrl': 'API Base URL is not set. Open "Settings → AI Notes Assistant".',

	'settings.baseUrl.name': 'API Base URL',
	'settings.baseUrl.desc':
		'Full URL up to /v1. Examples: https://api.openai.com/v1 · https://openrouter.ai/api/v1 · https://api.deepseek.com/v1 · http://localhost:11434/v1 · http://127.0.0.1:8765/v1 (OpenCode bridge).',
	'settings.apiKey.name': 'API key',
	'settings.apiKey.desc':
		'Stored in Obsidian SecretStorage, not in the plugin data.json. Choose an existing secret or create a new one (e.g. "AI Notes Assistant"). Leave empty for a local server or the OpenCode bridge.',
	'settings.model.name': 'Model',
	'settings.model.desc':
		'For example: gpt-4o-mini, openai/gpt-4o-mini, deepseek-chat, qwen2.5. The OpenCode bridge ignores this and uses OpenCode default model.',
	'settings.temperature.name': 'Temperature',
	'settings.temperature.desc': 'From 0 to 1: lower is more precise and stable, higher is more creative.',
	'settings.language.name': 'Interface language',
	'settings.language.desc': 'Auto follows Obsidian language. Changes apply to new windows and commands after reloading the plugin.',
	'settings.language.auto': 'Auto',
	'settings.language.ru': 'Русский',
	'settings.language.en': 'English',
	'settings.section.request': 'Request options',
	'settings.timeout.name': 'Request timeout (sec)',
	'settings.timeout.desc': 'If the server does not respond within this time, the request is aborted.',
	'settings.streaming.name': 'Streaming response',
	'settings.streaming.desc':
		'Show the reply as it is generated (SSE). If the provider does not support CORS, the request is automatically retried without streaming via requestUrl.',
	'settings.sendTemperature.name': 'Send temperature',
	'settings.sendTemperature.desc':
		'Turn off for reasoning models (o1/o3/gpt-5 and similar) that reject the temperature parameter.',
	'settings.maxTokens.name': 'Output limit (max_tokens)',
	'settings.maxTokens.desc': '0 — do not send the parameter. Otherwise the maximum number of answer tokens.',
	'settings.contextChars.name': 'Context limit (characters)',
	'settings.contextChars.desc':
		'Maximum characters of notes sent with a question (current note, selection or retrieved excerpts). Chat history has a separate limit.',
	'settings.section.chat': 'Chat',
	'settings.saveChatHistory.name': 'Save chat history',
	'settings.saveChatHistory.desc':
		'Keep the last messages in the plugin data.json so history survives Obsidian restarts (up to 40 messages).',
	'settings.section.insert': 'Note insertion',
	'settings.addHeading.name': 'Dated heading',
	'settings.addHeading.desc': 'Add a heading before the inserted block, e.g. "## AI: Checklist — 25.12.2026 18:00".',
	'settings.headingTemplate.name': 'Heading template',
	'settings.headingTemplate.desc': 'Placeholders: {format} — format name, {date} — insertion date and time. Empty — use the default template.',
	'settings.section.check': 'Connection',
	'settings.check.name': 'Test connection',
	'settings.check.desc': 'GET {Base URL}/models — verifies the URL, server availability and API key.',
	'settings.check.btn': 'Test',
	'settings.check.checking': 'Testing…',
	'settings.check.ok': 'OK ✓',
	'settings.check.error': 'Error',
	'settings.check.failed': 'Connection test failed: {err}',
	'settings.hint':
		'Hint: DeepSeek — https://api.deepseek.com/v1 and model deepseek-chat; OpenRouter — https://openrouter.ai/api/v1 and a model like openai/gpt-4o-mini; Ollama — http://localhost:11434/v1; OpenCode bridge — http://127.0.0.1:8765/v1 (empty key).',
	'settings.invalidUrl': 'Base URL must start with http:// or https://',

	'ai.error.noBaseUrl': 'API Base URL is not set. Open "Settings → AI Notes Assistant".',
	'ai.error.connectFailed': 'Could not connect to {url}: {err}',
	'ai.error.apiStatus': 'API returned error {status}: {msg}.',
	'ai.hint.401': ' Check the API key in settings.',
	'ai.hint.404': ' Check the Base URL and model name.',
	'ai.hint.429': ' Too many requests or quota exceeded.',
	'ai.error.emptyResponse': 'The API returned an empty or unexpected response.',
	'ai.error.timeout': 'Request timed out ({sec} s).',
	'ai.error.cancelled': 'Request cancelled.',
	'ai.error.refusal': 'The model refused: {msg}',
	'ai.check.noBaseUrl': 'API Base URL is not set.',
	'ai.check.failedConnect': 'Cannot reach {url}: {err}',
	'ai.check.failedStatus': 'Server responded {status}: {msg}',
	'ai.check.okModels': 'Connection OK, models available: {count}',
	'ai.check.ok': 'Connection OK',

	'prompt.gen.system':
		'You are a careful assistant for Obsidian notes. You turn drafts and fragments into ready-to-paste Markdown. Reply ONLY with the ready Markdown result: no preamble, no explanations and no ```markdown wrapper. Do not invent facts that are not in the source text; if information is missing, phrase it neutrally. The result language must match the source text language (English unless the source is in another language).',
	'prompt.gen.format': 'Format: {label}.',
	'prompt.gen.instruction': 'Instruction: {instruction}',
	'prompt.gen.customFallback': 'Format the source text as a neat Markdown note.',
	'prompt.gen.extra': 'Additional user instruction: {extra}',
	'prompt.gen.source': 'Source text:',
	'prompt.chat.system': 'You are an AI assistant inside Obsidian. Answer the user questions about their notes and materials.',
	'prompt.chat.contextRule':
		'If note context is provided below, rely on it first. Reference sources as [[Note name]] (without path or .md extension) when appropriate.',
	'prompt.chat.noContextRule':
		'If the context does not contain the answer, say so clearly; you may answer from general knowledge but mark that separately. Do not invent quotes or facts from notes.',
	'prompt.chat.style': 'Answer in the language of the question, to the point; use Markdown when helpful (lists, tables, short quotes).',
	'prompt.chat.contextTitle': 'Context from notes:',
	'prompt.chat.noContext': 'No note context provided.',

	'retrieval.noteHeader': '### Note "{name}" ({path})',
	'retrieval.currentNote': '### Current note "{name}" ({path})',
	'retrieval.selectionFrom': '### Selected fragment from "{name}"',
	'retrieval.selectionOnly': '### Selected fragment',
	'retrieval.nothingFound': 'No matching notes were found in the vault for this query.',
	'note.error.empty': 'Note name is empty.',
	'note.error.dot': 'Note name must not start with a dot.',
	'note.error.existsFolder': 'A folder already exists at this path.',

	'chat.untitled': 'New chat',
	'chat.newSessionTitle': 'Create a new chat',
	'chat.exportTitle': 'Export chat to a note',
	'chat.exported': 'Chat saved to "{name}"',
	'chat.exportFailed': 'Could not export chat: {err}',
	'chat.exportEmpty': 'Chat is empty — nothing to export.',
	'chat.export.defaultTitle': 'AI chat history',
	'chat.export.user': 'You',
	'chat.export.assistant': 'AI',
	'chat.export.date': 'Date',
	'chat.export.fileName': 'AI Chat {date}',
	'chat.deleteTitle': 'Delete chat?',
	'chat.deleteText': 'The current conversation will be deleted permanently.',
	'chat.deleteConfirm': 'Delete',
	'chat.deleteBtnTitle': 'Delete current chat',
	'chat.insertBtn': 'To note',
	'chat.insertBtnTitle': 'Append answer to a note…',
	'chat.inserted': 'Answer added to "{name}"',
	'chat.regenerate': 'Regenerate',
	'chat.regenerateTitle': 'Regenerate answer',
	'chat.template.placeholder': 'Prompt template…',
	'chat.hint.vaultSemantic': 'Searches {n} notes with semantic re-ranking',
	'modal.regenerate': 'Regenerate',

	'template.none': 'No template',
	'template.meeting.label': 'Meeting notes',
	'template.meeting.instruction':
		'Create meeting notes from the source text: participants and topic (if present), a short summary, decisions made, and action items as `- [ ] task — owner — due date` (when provided). Use Markdown with `###` subheadings.',
	'template.risks.label': 'Risks & questions',
	'template.risks.instruction':
		'Extract risks, contradictions, gaps and open questions from the source text. Format as two sections `### Risks` and `### Open questions`; keep each item short with an explanation and, if possible, a suggested option.',
	'template.actions.label': 'Action plan',
	'template.actions.instruction':
		'Turn the source text into a step-by-step action plan: numbered steps with expected outcome, then a checklist `- [ ] ...` for immediate actions. Keep deadlines, owners and dependencies.',
	'template.ideas.label': 'Ideas & options',
	'template.ideas.instruction':
		'Propose 5–8 ideas and options to develop the topic from the source text. Format as `- **Idea** — summary and expected effect`. Group related ideas when useful.',
	'template.summary.label': 'Quick summary',
	'template.summary.instruction':
		'Write a concise structured summary of the source text: 1–2 sentences of essence, key points as a list, and a conclusion/next step. Keep important names, dates, numbers and terms.',

	'settings.semanticSearch.name': 'Semantic search (embeddings)',
	'settings.semanticSearch.desc':
		'Optional: re-rank retrieved notes by semantic similarity via `{Base URL}/embeddings`. The query and candidate note excerpts are sent to the API. Falls back to lexical search if the endpoint fails.',
	'settings.embeddingsModel.name': 'Embeddings model',
	'settings.embeddingsModel.desc': 'For example: text-embedding-3-small (OpenAI), nomic-embed-text (Ollama), bge-m3. Used only when semantic search is enabled.',
	'settings.exportFolder.name': 'Chat export folder',
	'settings.exportFolder.desc': 'Folder for Markdown notes created by chat export. Empty — vault root.',
};

const dicts: Record<Locale, Record<string, string>> = { ru, en };

export function t(key: string, params?: Record<string, string | number>): string {
	const value = dicts[currentLocale][key] ?? ru[key] ?? key;
	if (!params) return value;
	return value.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

/** Экспорт словарей для тестов паритета ключей. */
export const DICTIONARIES = dicts;
