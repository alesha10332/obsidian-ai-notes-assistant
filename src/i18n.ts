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
		'Вставьте или напишите текст и выберите формат. Можно прикрепить скриншот или фото. ИИ подготовит Markdown, вы проверите результат и выберете заметку, куда его добавить.',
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
	'modal.result.edit': 'Редактировать',
	'modal.result.preview': 'Предпросмотр',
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
	'chat.hint.related': ' · связанные заметки: глубина {depth}',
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
		'Хранится в SecretStorage Obsidian, а не в data.json плагина. Выберите существующий секрет или создайте новый (например, «AI Notes Assistant»). Для локального сервера или моста OpenCode можно оставить пустым. Для GigaChat укажите ключ авторизации (Base64) — плагин сам получит access_token.',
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
	'retrieval.relatedNoteHeader': '### Связанная заметка «{name}» ({path}, уровень {depth})',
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

	// ---------- 1.2: команды ----------
	'cmd.periodReview': 'ИИ: итоги периода по ежедневным заметкам…',
	'cmd.routeInbox': 'ИИ: разложить текст по заметкам…',
	'cmd.auditNote': 'ИИ: аудит текущей заметки…',
	'menu.auditNote': 'ИИ: аудит заметки…',

	// ---------- 1.2: форматы ----------
	'format.tasks.label': 'Задачи (Obsidian Tasks)',
	'format.tasks.heading': 'Задачи',
	'format.tasks.instruction':
		'Преврати исходный текст в задачи в синтаксисе Obsidian Tasks. Каждая задача — отдельная строка `- [ ] формулировка` (начинается с глагола). Если в тексте есть срок — добавь `📅 ГГГГ-ММ-ДД` (относительные даты вроде «завтра» считай от сегодняшней даты из контекста), приоритет — `🔺`/`⏫`/`🔼`/`🔽`/`⏬`, ответственного — `[owner:: Имя]`, теги — `#тег`. Если указана исходная заметка — в конце каждой задачи добавляй обратную ссылку на неё. Не придумывай сроки, имена и приоритеты, которых нет в тексте. Без вводных фраз и лишних заголовков.',
	'format.table.label': 'Таблица',
	'format.table.heading': 'Таблица',
	'format.table.instruction':
		'Преврати исходный текст в аккуратную Markdown-таблицу: выдели 2–5 столбцов по смыслу (например, объект, параметр, значение, срок), первую строку сделай заголовком. Если табличных данных мало — добавь короткий список пояснений до или после неё. Сохрани все числа, имена, даты и единицы измерения.',
	'format.sop.label': 'Инструкция (SOP)',
	'format.sop.heading': 'Инструкция',
	'format.sop.instruction':
		'Оформи исходный текст как пошаговую рабочую инструкцию (SOP) в Markdown: `### Цель`, `### Область применения`, `### Шаги` — нумерованные шаги с ожидаемым результатом; при наличии данных — `### Ответственные` и `### Критерии готовности`; отметь риски или частые ошибки, если они следуют из текста. Пиши конкретно и кратко, не выдумывай факты.',
	'format.decision.label': 'Протокол решения',
	'format.decision.heading': 'Протокол решения',
	'format.decision.instruction':
		'Оформи исходный текст как протокол решения в Markdown: `### Контекст`, `### Варианты` (список с плюсами и минусами), `### Решение`, `### Последствия и риски`, `### Следующие шаги` (чек-лист `- [ ] ...`). Опирайся только на исходный текст; если данных не хватает, укажи это одним предложением.',
	'format.letter.label': 'Письмо / сообщение',
	'format.letter.heading': 'Письмо',
	'format.letter.instruction':
		'Составь по исходному тексту готовое деловое письмо или сообщение: тема (если уместно), приветствие, суть в 2–4 коротких абзацах или списках, чёткая просьба или следующий шаг, подпись-заготовка. Тон вежливый и деловой, без канцелярита и выдуманных деталей.',
	'format.review.label': 'Итоги периода',
	'format.review.heading': 'Итоги периода',
	'format.audit.label': 'Аудит заметки',
	'format.audit.heading': 'Аудит заметки',

	// ---------- 1.2: изображения ----------
	'modal.image.attach': 'Прикрепить изображение',
	'modal.image.remove': 'Убрать изображение',
	'modal.image.alt': 'Прикреплённое изображение',
	'modal.error.imageTooLarge': 'Изображение больше {mb} МБ — выберите файл поменьше.',
	'modal.error.imageType': 'Поддерживаются только изображения PNG, JPEG, WebP или GIF.',
	'modal.error.imageRead': 'Не удалось прочитать изображение.',

	// ---------- 1.2: чат ----------
	'chat.scopePlaceholder': 'Область: папка/, #тег или @заметка',
	'chat.scopeAria': 'Область поиска по заметкам',
	'chat.hint.vaultScoped': 'Поиск по заметкам ({n} шт.) в области {scope}',
	'chat.hint.vaultScopedSemantic': 'Поиск по заметкам ({n} шт.) в области {scope} с семантическим ранжированием',
	'chat.imageAttach': 'Прикрепить изображение',
	'chat.imageRemove': 'Убрать изображение',
	'chat.imageOnlyPrompt': 'Опиши изображение и оформи результат.',
	'chat.imageLabel': 'изображение',
	'chat.localBadge': 'Локальный режим: только localhost',

	// ---------- 1.2: настройки ----------
	'settings.providerPreset.name': 'Провайдер',
	'settings.providerPreset.desc':
		'Быстрая настройка: выберите сервис — адрес, модель и модель эмбеддингов подставятся автоматически. После выбора поля можно менять вручную.',
	'presets.openai': 'OpenAI',
	'presets.deepseek': 'DeepSeek',
	'presets.openrouter': 'OpenRouter',
	'presets.yandex': 'Yandex AI Studio (YandexGPT)',
	'presets.gigachat': 'GigaChat (Сбер)',
	'presets.ollama': 'Ollama (локально)',
	'presets.lmstudio': 'LM Studio (локально)',
	'presets.opencode': 'Мост OpenCode (локально)',
	'presets.custom': 'Другой / вручную',
	'settings.pickModel.name': 'Модель из API',
	'settings.pickModel.desc': 'Загрузить список моделей с {Base URL}/models и выбрать нужную.',
	'settings.pickModel.btn': 'Выбрать модель…',
	'settings.pickModel.loading': 'Загружаю модели…',
	'settings.pickModel.failed': 'Не удалось получить список моделей: {err}',
	'settings.pickModel.empty': 'Сервер не вернул моделей — введите название вручную.',
	'settings.pickModel.placeholder': 'Найти модель…',
	'settings.linkDepth.name': 'Глубина связанных заметок',
	'settings.linkDepth.desc':
		'Сколько уровней по вики-ссылкам проходить от текущей или найденных заметок: 0 — не добавлять связанные, 1 — прямые ссылки, 2 — ссылки из ссылок, 3 — максимум. Связанные заметки (до 6) добавляются в контекст чата и @-команд.',
	'settings.section.privacy': 'Приватность',
	'settings.localOnly.name': 'Строгий локальный режим',
	'settings.localOnly.desc':
		'Разрешать запросы только к localhost / 127.0.0.1 / ::1 (Ollama, LM Studio, мост OpenCode). Внешние адреса блокируются до отправки.',
	'settings.hint':
		'Подсказка: DeepSeek — https://api.deepseek.com/v1 и deepseek-chat; OpenRouter — https://openrouter.ai/api/v1 и openai/gpt-4o-mini; Yandex AI Studio — https://llm.api.cloud.yandex.net/v1 и модель вида gpt://<folder_id>/yandexgpt-lite/latest; GigaChat — ключ авторизации из личного кабинета; Ollama — http://localhost:11434/v1; мост OpenCode — http://127.0.0.1:8765/v1.',

	// ---------- 1.2: ошибки AI ----------
	'ai.error.localOnly':
		'Строгий локальный режим включён: разрешены только запросы к localhost / 127.0.0.1 / ::1. Отключите его в настройках или укажите локальный сервер.',
	'ai.error.gigachatAuth': 'Не удалось авторизоваться в GigaChat: {err}. Проверьте ключ авторизации в настройках.',

	// ---------- 1.2: промпты ----------
	'prompt.gen.sourceNote': 'Ссылка на исходную заметку для обратных ссылок: {link}',
	'prompt.gen.today': 'Сегодняшняя дата: {date}',
	'prompt.gen.imageRule':
		'Если к сообщению приложено изображение — распознай его текст, таблицы, ошибки или структуру и используй вместе с исходным текстом; если текста нет, опирайся на изображение.',
	'prompt.chat.imageRule':
		'К сообщению пользователя может быть приложено изображение: распознай текст, таблицы и детали на нём и учти в ответе.',

	'route.title': 'ИИ: разложить по заметкам',
	'route.hint':
		'Вставьте исходный текст — ИИ подберёт, в какие существующие заметки его дописать, или предложит новые, и покажет план перед применением.',
	'route.sourceLabel': 'Текст для разбора',
	'route.sourcePlaceholder': 'Например: замечание, задача, фрагмент переписки…',
	'route.btn.analyze': 'Разложить',
	'route.btn.analyzing': 'Разбираю…',
	'route.error.emptySource': 'Вставьте текст для разбора.',
	'route.error.invalid': 'ИИ вернул ответ не в формате JSON — попробуйте ещё раз или смените модель.',
	'route.error.noItems': 'ИИ не предложил, куда добавить этот текст.',
	'route.result.title': 'План раскладки',
	'route.result.hint':
		'Отметьте, что применить. Блоки будут дописаны в выбранные заметки с заголовком и датой; новые заметки будут созданы.',
	'route.result.apply': 'Применить выбранное',
	'route.result.applying': 'Применяю…',
	'route.result.applied': 'Готово: обновлено заметок — {count}',
	'route.result.append': 'В существующую заметку',
	'route.result.create': 'Новая заметка',
	'route.result.empty': 'Ничего не выбрано.',
	'route.result.failed': 'Не удалось применить: {err}',
	'prompt.route.system':
		'Ты — маршрутизатор заметок Obsidian. Проанализируй исходный текст и реши, к каким существующим заметкам его дописать (от 0 до 3) или какие новые заметки создать (от 0 до 2). Для существующих заметок используй только пути из списка кандидатов (без .md). Для новой заметки придумай короткое имя, можно с папкой через `/`. content — готовый Markdown-блок по смыслу (без заголовка с датой: его добавит плагин), не дублируй то, что уже есть в заметке; reason — короткое пояснение. Если ничего подходящего нет — верни пустой список. Ответь ТОЛЬКО валидным JSON без markdown-обёртки: {"items":[{"action":"append","path":"существующий/путь","content":"Markdown-блок","reason":"почему сюда"},{"action":"create","path":"Папка/Новая заметка","content":"Markdown-блок","reason":"почему новая"}]}',
	'prompt.route.source': 'Исходный текст:',
	'prompt.route.candidates': 'Кандидаты — существующие заметки (path, title, excerpt):',
	'prompt.route.noCandidates': 'Подходящих существующих заметок не найдено — при необходимости создай новые.',

	'review.title': 'ИИ: итоги периода',
	'review.hint':
		'Соберёт ежедневные заметки за период (дата в имени файла: ГГГГ-ММ-ДД или ДД.ММ.ГГГГ), сделает сводку и добавит её в выбранную заметку.',
	'review.period.name': 'Период',
	'review.period.desc': 'Какие дни включить в сводку.',
	'review.period.thisWeek': 'Эта неделя (пн–вс)',
	'review.period.lastWeek': 'Прошлая неделя',
	'review.period.last7': 'Последние 7 дней',
	'review.period.last30': 'Последние 30 дней',
	'review.period.thisMonth': 'Этот месяц',
	'review.folder.name': 'Папка с ежедневными заметками',
	'review.folder.desc': 'Пусто — искать по всему хранилищу.',
	'review.folder.placeholder': 'Например: Daily',
	'review.extra.name': 'Пожелания к сводке (необязательно)',
	'review.extra.placeholder': 'Например: выделить риски и задачи на следующую неделю',
	'review.error.noNotes':
		'За выбранный период не найдено ежедневных заметок (ищите дату в имени файла: ГГГГ-ММ-ДД или ДД.ММ.ГГГГ).',
	'prompt.review.system':
		'Ты — помощник по обзору личных заметок. Составь структурированные итоги периода по ежедневным заметкам. Оформление: `### Кратко` (1–2 предложения), `### Сделано` (маркированный список), `### В работе и не сделано`, `### Решения`, `### Риски и вопросы`, `### Следующие шаги` (чек-лист `- [ ] ...`). Опирайся только на заметки, сохраняй имена, даты и числа; если раздел пуст — пропусти его. Отвечай только готовым Markdown.',
	'prompt.review.period': 'Период: {period}.',
	'prompt.review.today': 'Сегодня: {date}.',
	'prompt.review.extra': 'Пожелания пользователя: {extra}',
	'prompt.review.notes': 'Ежедневные заметки:',

	'audit.title': 'ИИ: аудит заметки',
	'audit.hint':
		'ИИ проверит заметку или регламент на противоречия, пробелы и устаревшие детали, а плагин локально проверит вики-ссылки. Отчёт можно вставить в заметку.',
	'audit.note': 'Заметка: «{name}» ({path})',
	'audit.extraName': 'На что обратить внимание (необязательно)',
	'audit.extraPlaceholder': 'Например: проверить шаги приёмки и критерии готовности',
	'audit.error.noNote': 'Откройте заметку Markdown — аудит работает с активной заметкой.',
	'prompt.audit.system':
		'Ты — требовательный аудитор заметок и рабочих регламентов в Obsidian. Проверь текст на: 1) противоречия и нестыковки; 2) дубли и повторы; 3) пробелы (цель, область применения, шаги, ответственный, сроки, критерии готовности, безопасность — если это уместно для документа); 4) устаревшие или подозрительные детали; 5) риски. Оформление результата: `### Критические замечания`, `### Пробелы и риски`, `### Мелкие правки`, `### Что хорошо`. Для каждого замечания — короткая цитата или место из текста и конкретное предложение, что исправить. Не переписывай документ целиком, не выдумывай факты. Если замечаний нет — напиши это в одном предложении. Отвечай только готовым Markdown.',
	'prompt.audit.note': 'Проверь заметку «{name}» ({path}).',
	'prompt.audit.extra': 'Пожелания пользователя: {extra}',
	'prompt.audit.linksBroken': 'Локальная проверка вики-ссылок: найдены битые ссылки — {links}.',
	'prompt.audit.linksOk': 'Локальная проверка вики-ссылок: битых ссылок не найдено.',
	'prompt.audit.content': 'Текст заметки:',

	// ---------- 1.2: инлайн-команды @Алиас ----------
	'cmd.runInline': 'ИИ: выполнить @-команду в заметке',
	'menu.runInline': 'ИИ: выполнить @{alias} в заметке',
	'format.inline.label': 'Правка ИИ',
	'format.inline.heading': 'Правка ИИ',
	'settings.section.inline': 'ИИ-команды в заметках',
	'settings.profiles.name': 'Профили моделей',
	'settings.profiles.desc':
		'Алиасы для вызова ИИ прямо в заметке (строка «@Алиас инструкция»). Профили: {aliases}',
	'settings.profiles.btn': 'Управление профилями…',
	'profiles.title': 'Профили моделей для @-команд',
	'profiles.hint':
		'Профиль связывает алиас (например, @Deep) с провайдером, Base URL, моделью и ключом. В заметке напишите: @Deep проанализируй заметку и предложи улучшение — затем выполните команду «ИИ: выполнить @-команду в заметке» (назначьте ей горячую клавишу) или выберите пункт в контекстном меню.',
	'profiles.empty': 'Профилей пока нет. Нажмите «Добавить профиль».',
	'profiles.add': 'Добавить профиль',
	'profiles.edit': 'Изменить',
	'profiles.delete': 'Удалить',
	'profiles.close': 'Закрыть',
	'profiles.deleted': 'Профиль @{alias} удалён',
	'profiles.addTitle': 'Новый профиль',
	'profiles.editTitle': 'Профиль @{alias}',
	'profiles.aliasName': 'Алиас',
	'profiles.aliasDesc': 'Имя после @ в заметке: буквы, цифры, «_» или «-», без пробелов. Например: Deep.',
	'profiles.aliasPlaceholder': 'Deep',
	'profiles.presetName': 'Провайдер',
	'profiles.presetDesc': 'Шаблон для быстрого заполнения адреса и модели; поля ниже можно править.',
	'profiles.baseUrlName': 'API Base URL',
	'profiles.modelName': 'Модель',
	'profiles.secretName': 'API-ключ',
	'profiles.secretDesc':
		'Секрет из SecretStorage Obsidian (не сам ключ). Для локальных моделей и моста можно не выбирать.',
	'profiles.save': 'Сохранить',
	'profiles.error.alias': 'Укажите алиас: 1–32 символа (буквы, цифры, «_», «-»).',
	'profiles.error.duplicate': 'Профиль с алиасом @{alias} уже существует.',
	'profiles.error.baseUrl': 'API Base URL должен начинаться с http:// или https://.',
	'inline.runningTitle': 'ИИ: @{alias} в заметке',
	'inline.status': 'Выполняю запрос ({model})…',
	'inline.failed': 'Не удалось выполнить команду',
	'inline.retry': 'Повторить',
	'inline.error.noProfile':
		'Профиль «@{alias}» не найден. Доступные: {aliases}. Добавьте или исправьте профиль в «Настройки → AI Notes Assistant → Профили моделей».',
	'inline.error.empty': 'В строке нет @-команды. Пример: @Deep проанализируй заметку и предложи улучшение',
	'inline.error.noNote': 'Откройте заметку Markdown — @-команда выполняется в активной заметке.',
	'inline.error.lineGone': 'Строка с @-командой была изменена или удалена — результат не применён.',
	'inline.error.apply': 'Не удалось применить результат: {err}',
	'inline.replaced': 'Строка @{alias} заменена результатом ИИ',
	'inline.insertedBelow': 'Результат вставлен под строкой @{alias}',
	'inline.result.hint': 'Проверьте и отредактируйте результат. По умолчанию он заменит строку с @-командой в заметке.',
	'inline.result.target': 'Заметка: {path} · команда @{alias}',
	'inline.result.replace': 'Заменить @-строку',
	'inline.result.below': 'Вставить под строкой',
	'inline.result.other': 'В другую заметку…',
	'prompt.inline.system':
		'Ты — ИИ-помощник внутри заметки Obsidian. Пользователь оставил в заметке строку-команду вида «@Алиас инструкция». Выполни инструкцию применительно к содержимому заметки или выделенного фрагмента. Ответь ТОЛЬКО готовым Markdown-результатом, который заменит эту строку: без вступительных фраз, без пояснений и без обёртки ```. Не выдумывай факты; если данных не хватает, прямо укажи это. Сохраняй язык инструкции и исходного текста.',
	'prompt.inline.instruction': 'Команда (@{alias}): {instruction}',
	'prompt.inline.note': 'Заметка: «{name}» ({path})',
	'prompt.inline.today': 'Сегодня: {date}.',
	'prompt.inline.context': 'Содержимое заметки (или выделение):',
	'prompt.inline.noContext': 'Контекст пуст — выполни инструкцию как общий запрос.',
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
		'Paste or type text and choose a format. You can attach a screenshot or photo. The AI will prepare Markdown; you review the result and choose the note to append it to.',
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
	'modal.result.edit': 'Edit',
	'modal.result.preview': 'Preview',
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
	'chat.hint.related': ' · related notes: depth {depth}',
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
		'Stored in Obsidian SecretStorage, not in the plugin data.json. Choose an existing secret or create a new one (e.g. "AI Notes Assistant"). Leave empty for a local server or the OpenCode bridge. For GigaChat paste the authorization key (Base64) — the plugin obtains the access_token itself.',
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
	'retrieval.relatedNoteHeader': '### Related note "{name}" ({path}, depth {depth})',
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

	// ---------- 1.2: commands ----------
	'cmd.periodReview': 'AI: period review from daily notes…',
	'cmd.routeInbox': 'AI: route text to notes…',
	'cmd.auditNote': 'AI: audit current note…',
	'menu.auditNote': 'AI: audit note…',

	// ---------- 1.2: formats ----------
	'format.tasks.label': 'Tasks (Obsidian Tasks)',
	'format.tasks.heading': 'Tasks',
	'format.tasks.instruction':
		'Turn the source text into tasks in Obsidian Tasks syntax. Each task is a separate line `- [ ] wording` (start with a verb). If the text has a due date, add `📅 YYYY-MM-DD` (compute relative dates like "tomorrow" from today\'s date given in the context); priority — `🔺`/`⏫`/`🔼`/`🔽`/`⏬`; owner — `[owner:: Name]`; tags — `#tag`. If a source note is provided, add a backlink to it at the end of each task. Do not invent dates, names or priorities that are not in the text. No preamble or extra headings.',
	'format.table.label': 'Table',
	'format.table.heading': 'Table',
	'format.table.instruction':
		'Turn the source text into a neat Markdown table: infer 2–5 meaningful columns (for example item, parameter, value, due date) and make the first row a header. If there is little tabular data, add a short bullet list of notes before or after it. Preserve all numbers, names, dates and units.',
	'format.sop.label': 'SOP / Procedure',
	'format.sop.heading': 'Procedure',
	'format.sop.instruction':
		'Format the source text as a step-by-step standard operating procedure (SOP) in Markdown: `### Purpose`, `### Scope`, `### Steps` — numbered steps with expected outcome; when applicable `### Owners` and `### Acceptance criteria`; note risks or common mistakes if they follow from the text. Be specific and concise, do not invent facts.',
	'format.decision.label': 'Decision record',
	'format.decision.heading': 'Decision record',
	'format.decision.instruction':
		'Format the source text as a decision record in Markdown: `### Context`, `### Options` (list with pros and cons), `### Decision`, `### Consequences and risks`, `### Next steps` (checklist `- [ ] ...`). Rely only on the source text; if data is missing, say so in one sentence.',
	'format.letter.label': 'Letter / message',
	'format.letter.heading': 'Letter',
	'format.letter.instruction':
		'Write a ready-to-send business letter or message from the source text: subject (if appropriate), greeting, essence in 2–4 short paragraphs or lists, a clear request or next step, and a signature placeholder. Keep a polite business tone, avoid bureaucracy and invented details.',
	'format.review.label': 'Period review',
	'format.review.heading': 'Period review',
	'format.audit.label': 'Note audit',
	'format.audit.heading': 'Note audit',

	// ---------- 1.2: images ----------
	'modal.image.attach': 'Attach image',
	'modal.image.remove': 'Remove image',
	'modal.image.alt': 'Attached image',
	'modal.error.imageTooLarge': 'Image is larger than {mb} MB — choose a smaller file.',
	'modal.error.imageType': 'Only PNG, JPEG, WebP or GIF images are supported.',
	'modal.error.imageRead': 'Could not read the image.',

	// ---------- 1.2: chat ----------
	'chat.scopePlaceholder': 'Scope: folder/, #tag or @note',
	'chat.scopeAria': 'Note search scope',
	'chat.hint.vaultScoped': 'Searches {n} notes within {scope}',
	'chat.hint.vaultScopedSemantic': 'Searches {n} notes within {scope} with semantic re-ranking',
	'chat.imageAttach': 'Attach image',
	'chat.imageRemove': 'Remove image',
	'chat.imageOnlyPrompt': 'Describe the image and format the result.',
	'chat.imageLabel': 'image',
	'chat.localBadge': 'Local mode: localhost only',

	// ---------- 1.2: settings ----------
	'settings.providerPreset.name': 'Provider',
	'settings.providerPreset.desc':
		'Quick setup: pick a service — base URL, model and embeddings model are filled in automatically. You can edit the fields afterwards.',
	'presets.openai': 'OpenAI',
	'presets.deepseek': 'DeepSeek',
	'presets.openrouter': 'OpenRouter',
	'presets.yandex': 'Yandex AI Studio (YandexGPT)',
	'presets.gigachat': 'GigaChat (Sber)',
	'presets.ollama': 'Ollama (local)',
	'presets.lmstudio': 'LM Studio (local)',
	'presets.opencode': 'OpenCode bridge (local)',
	'presets.custom': 'Other / custom',
	'settings.pickModel.name': 'Model from API',
	'settings.pickModel.desc': 'Load the model list from {Base URL}/models and pick one.',
	'settings.pickModel.btn': 'Choose model…',
	'settings.pickModel.loading': 'Loading models…',
	'settings.pickModel.failed': 'Could not load the model list: {err}',
	'settings.pickModel.empty': 'The server returned no models — type the name manually.',
	'settings.pickModel.placeholder': 'Search a model…',
	'settings.linkDepth.name': 'Related notes depth',
	'settings.linkDepth.desc':
		'How many wiki-link levels to follow from the current or found notes: 0 — no related notes, 1 — direct links, 2 — links of links, 3 — maximum. Related notes (up to 6) are added to the chat and @-command context.',
	'settings.section.privacy': 'Privacy',
	'settings.localOnly.name': 'Strict local mode',
	'settings.localOnly.desc':
		'Allow requests only to localhost / 127.0.0.1 / ::1 (Ollama, LM Studio, OpenCode bridge). External URLs are blocked before sending.',
	'settings.hint':
		'Hint: DeepSeek — https://api.deepseek.com/v1 and model deepseek-chat; OpenRouter — https://openrouter.ai/api/v1 and openai/gpt-4o-mini; Yandex AI Studio — https://llm.api.cloud.yandex.net/v1 and a model like gpt://<folder_id>/yandexgpt-lite/latest; GigaChat — authorization key from your account; Ollama — http://localhost:11434/v1; OpenCode bridge — http://127.0.0.1:8765/v1.',

	// ---------- 1.2: AI errors ----------
	'ai.error.localOnly':
		'Strict local mode is on: only requests to localhost / 127.0.0.1 / ::1 are allowed. Turn it off in settings or use a local server.',
	'ai.error.gigachatAuth': 'GigaChat authorization failed: {err}. Check the authorization key in settings.',

	// ---------- 1.2: prompts ----------
	'prompt.gen.sourceNote': 'Source note link for backlinks: {link}',
	'prompt.gen.today': "Today's date: {date}",
	'prompt.gen.imageRule':
		'If an image is attached, recognise its text, tables, errors or structure and use it together with the source text; if the source text is empty, rely on the image.',
	'prompt.chat.imageRule':
		'A user message may include an attached image: recognise its text, tables and details and take them into account in the answer.',

	'route.title': 'AI: route to notes',
	'route.hint':
		'Paste the source text — the AI will pick existing notes to append it to or suggest new ones, and show a plan before applying.',
	'route.sourceLabel': 'Text to route',
	'route.sourcePlaceholder': 'For example: a remark, task or chat excerpt…',
	'route.btn.analyze': 'Route',
	'route.btn.analyzing': 'Routing…',
	'route.error.emptySource': 'Paste some text to route.',
	'route.error.invalid': 'The AI returned a non-JSON answer — try again or switch the model.',
	'route.error.noItems': 'The AI did not suggest where to add this text.',
	'route.result.title': 'Routing plan',
	'route.result.hint':
		'Select what to apply. Blocks will be appended to the chosen notes with a heading and date; new notes will be created.',
	'route.result.apply': 'Apply selected',
	'route.result.applying': 'Applying…',
	'route.result.applied': 'Done: notes updated — {count}',
	'route.result.append': 'Into existing note',
	'route.result.create': 'New note',
	'route.result.empty': 'Nothing is selected.',
	'route.result.failed': 'Could not apply: {err}',
	'prompt.route.system':
		'You are a router for Obsidian notes. Analyse the source text and decide which existing notes to append it to (0 to 3) or which new notes to create (0 to 2). For existing notes use only paths from the candidate list (without .md). For a new note invent a short name, optionally with a folder via `/`. content is a ready Markdown block (without a dated heading: the plugin adds it); do not duplicate what is already in the note; reason is a short explanation. If nothing fits, return an empty list. Reply ONLY with valid JSON without markdown fences: {"items":[{"action":"append","path":"existing/path","content":"Markdown block","reason":"why here"},{"action":"create","path":"Folder/New note","content":"Markdown block","reason":"why new"}]}',
	'prompt.route.source': 'Source text:',
	'prompt.route.candidates': 'Candidates — existing notes (path, title, excerpt):',
	'prompt.route.noCandidates': 'No suitable existing notes found — create new ones if needed.',

	'review.title': 'AI: period review',
	'review.hint':
		'Collects daily notes for the period (date in the file name: YYYY-MM-DD or DD.MM.YYYY), builds a review and appends it to a note.',
	'review.period.name': 'Period',
	'review.period.desc': 'Which days to include in the review.',
	'review.period.thisWeek': 'This week (Mon–Sun)',
	'review.period.lastWeek': 'Last week',
	'review.period.last7': 'Last 7 days',
	'review.period.last30': 'Last 30 days',
	'review.period.thisMonth': 'This month',
	'review.folder.name': 'Daily notes folder',
	'review.folder.desc': 'Empty — search the whole vault.',
	'review.folder.placeholder': 'For example: Daily',
	'review.extra.name': 'Review preferences (optional)',
	'review.extra.placeholder': 'For example: highlight risks and next week tasks',
	'review.error.noNotes':
		'No daily notes found for the selected period (look for a date in the file name: YYYY-MM-DD or DD.MM.YYYY).',
	'prompt.review.system':
		'You are an assistant reviewing personal notes. Build a structured period review from daily notes. Format: `### Brief` (1–2 sentences), `### Done` (bullet list), `### In progress and not done`, `### Decisions`, `### Risks and questions`, `### Next steps` (checklist `- [ ] ...`). Rely only on the notes, keep names, dates and numbers; skip an empty section. Reply only with ready Markdown.',
	'prompt.review.period': 'Period: {period}.',
	'prompt.review.today': 'Today: {date}.',
	'prompt.review.extra': 'User preferences: {extra}',
	'prompt.review.notes': 'Daily notes:',

	'audit.title': 'AI: audit note',
	'audit.hint':
		'The AI checks the note or procedure for contradictions, gaps and outdated details, and the plugin verifies wiki links locally. The report can be appended to the note.',
	'audit.note': 'Note: "{name}" ({path})',
	'audit.extraName': 'Focus (optional)',
	'audit.extraPlaceholder': 'For example: check receiving steps and acceptance criteria',
	'audit.error.noNote': 'Open a Markdown note — audit works on the active note.',
	'prompt.audit.system':
		'You are a demanding auditor of Obsidian notes and working procedures. Check the text for: 1) contradictions and inconsistencies; 2) duplicates and repetitions; 3) gaps (purpose, scope, steps, owner, deadlines, acceptance criteria, safety — when relevant for the document); 4) outdated or suspicious details; 5) risks. Output format: `### Critical issues`, `### Gaps and risks`, `### Minor fixes`, `### What works well`. For each finding give a short quote or location in the text and a concrete suggested fix. Do not rewrite the whole document and do not invent facts. If there are no findings, say so in one sentence. Reply only with ready Markdown.',
	'prompt.audit.note': 'Audit the note "{name}" ({path}).',
	'prompt.audit.extra': 'User preferences: {extra}',
	'prompt.audit.linksBroken': 'Local wiki-link check: broken links found — {links}.',
	'prompt.audit.linksOk': 'Local wiki-link check: no broken links found.',
	'prompt.audit.content': 'Note text:',

	// ---------- 1.2: inline @alias commands ----------
	'cmd.runInline': 'AI: run @-command in note',
	'menu.runInline': 'AI: run @{alias} in note',
	'format.inline.label': 'AI edit',
	'format.inline.heading': 'AI edit',
	'settings.section.inline': 'Inline AI commands',
	'settings.profiles.name': 'Model profiles',
	'settings.profiles.desc': 'Aliases to call AI directly in a note (line "@Alias instruction"). Profiles: {aliases}',
	'settings.profiles.btn': 'Manage profiles…',
	'profiles.title': 'Model profiles for @-commands',
	'profiles.hint':
		'A profile maps an alias (e.g. @Deep) to a provider, Base URL, model and key. In a note write: @Deep analyse the note and suggest improvements — then run "AI: run @-command in note" (assign a hotkey) or use the editor context menu.',
	'profiles.empty': 'No profiles yet. Click "Add profile".',
	'profiles.add': 'Add profile',
	'profiles.edit': 'Edit',
	'profiles.delete': 'Delete',
	'profiles.close': 'Close',
	'profiles.deleted': 'Profile @{alias} deleted',
	'profiles.addTitle': 'New profile',
	'profiles.editTitle': 'Profile @{alias}',
	'profiles.aliasName': 'Alias',
	'profiles.aliasDesc': 'Name after @ in a note: letters, digits, "_" or "-", no spaces. For example: Deep.',
	'profiles.aliasPlaceholder': 'Deep',
	'profiles.presetName': 'Provider',
	'profiles.presetDesc': 'Template to fill the URL and model; the fields below stay editable.',
	'profiles.baseUrlName': 'API Base URL',
	'profiles.modelName': 'Model',
	'profiles.secretName': 'API key',
	'profiles.secretDesc': 'Secret from Obsidian SecretStorage (not the key itself). Can be empty for local models and the bridge.',
	'profiles.save': 'Save',
	'profiles.error.alias': 'Enter an alias: 1–32 characters (letters, digits, "_", "-").',
	'profiles.error.duplicate': 'A profile with alias @{alias} already exists.',
	'profiles.error.baseUrl': 'API Base URL must start with http:// or https://.',
	'inline.runningTitle': 'AI: @{alias} in note',
	'inline.status': 'Running request ({model})…',
	'inline.failed': 'Command failed',
	'inline.retry': 'Retry',
	'inline.error.noProfile':
		'Profile "@{alias}" was not found. Available: {aliases}. Add or edit profiles in "Settings → AI Notes Assistant → Model profiles".',
	'inline.error.empty': 'No @-command on this line. Example: @Deep analyse the note and suggest improvements',
	'inline.error.noNote': 'Open a Markdown note — the @-command runs in the active note.',
	'inline.error.lineGone': 'The @-command line was changed or removed — the result was not applied.',
	'inline.error.apply': 'Could not apply the result: {err}',
	'inline.replaced': '@{alias} line replaced with the AI result',
	'inline.insertedBelow': 'Result inserted below the @{alias} line',
	'inline.result.hint': 'Review and edit the result. By default it will replace the @-command line in the note.',
	'inline.result.target': 'Note: {path} · command @{alias}',
	'inline.result.replace': 'Replace @-line',
	'inline.result.below': 'Insert below line',
	'inline.result.other': 'To another note…',
	'prompt.inline.system':
		'You are an AI assistant inside an Obsidian note. The user left a command line like "@Alias instruction" in the note. Follow the instruction using the note content or the selected fragment. Reply ONLY with the ready Markdown result that will replace that line: no preamble, no explanations and no ``` fences. Do not invent facts; if information is missing, say so explicitly. Keep the language of the instruction and source text.',
	'prompt.inline.instruction': 'Command (@{alias}): {instruction}',
	'prompt.inline.note': 'Note: "{name}" ({path})',
	'prompt.inline.today': 'Today: {date}.',
	'prompt.inline.context': 'Note content (or selection):',
	'prompt.inline.noContext': 'Context is empty — follow the instruction as a general request.',
};

const dicts: Record<Locale, Record<string, string>> = { ru, en };

export function t(key: string, params?: Record<string, string | number>): string {
	const value = dicts[currentLocale][key] ?? ru[key] ?? key;
	if (!params) return value;
	return value.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

/** Экспорт словарей для тестов паритета ключей. */
export const DICTIONARIES = dicts;
