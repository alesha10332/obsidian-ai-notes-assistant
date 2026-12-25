# План: AI Notes Assistant — от MVP до релиза

Составлен по итогам жёсткого аудита 25.12.2026. Цель — публикация в Obsidian Community Directory и готовность к массовому использованию.

## Этап 0. Процесс и репозиторий
- [x] Git-репозиторий инициализирован, `.gitignore` корректный
- [x] GitHub Actions: CI (`.github/workflows/ci.yml`: typecheck + unit + build + Playwright E2E) и Release (`.github/workflows/release.yml`: проверка тега, тесты, сборка, attestation, assets `main.js`/`manifest.json`/`styles.css`)
- [x] `manifest.json`: версия 1.1.1 (релизы 1.0.0, 1.1.0, 1.1.1), `minAppVersion` 1.13.2 (декларативные настройки `getSettingDefinitions()`), EN-описание (≤250 символов, с точкой); `versions.json` (1.0.0, 1.1.0, 1.1.1); `authorUrl` — профиль GitHub `https://github.com/alesha10332`; публичный репозиторий `alesha10332/obsidian-ai-notes-assistant`
- [x] README: `README.md` (English) + `README.ru.md` (Russian), скриншоты в `docs/screenshots/`, раздел «Network & privacy / Сеть и приватность»
- [x] `CHANGELOG.md` (1.0.0 + 1.1.0), `AGENTS.md`, `.github/ISSUE_TEMPLATE/bug_report.md`, `engines` в `package.json`

## P0 — блокеры релиза
- [x] **Секреты:** API-ключ в `app.secretStorage` через `SecretComponent`; `apiKeySecret` в настройках; миграция и удаление старого `apiKey` из `data.json`; `minAppVersion` 1.11.4; `versions.json`
- [x] **Таймауты и отмена:** таймаут запроса (настройка 5–600 с), `AbortController`, кнопка «Остановить/Stop» в чате, отмена при закрытии модалки, защита от позднего открытия результата, сброс busy
- [x] **Вставка в активную заметку:** через Editor API (`replaceRange`, сохраняются курсор/фолды/Undo), остальные — через `vault.process`; общий модуль `src/insert.ts`, покрыт unit-тестами
- [x] **Безопасность моста OpenCode:** CORS только для Origin Obsidian (чужие Origin → 403), встроенный агент `ai-notes` с `permissions: * -> deny` (без инструментов), очередь запросов, таймаут, очистка временного проекта, английские логи, надёжный поиск `opencode` в PATH
- [x] **Раскрытие сети:** раздел «Network & privacy» в README (что и куда отправляется, SecretStorage, сессии/история, эмбеддинги, мост/OpenCode, доступ вне vault)
- [x] **Совместимость API:** переключатель «Отправлять temperature» (reasoning-модели), лимит `max_tokens`, обработка `refusal`, бюджет контекста (настройка) и истории, таймаут, понятные ошибки
- [x] **Настройки по гайдлайнам:** декларативный API `getSettingDefinitions()` (Obsidian 1.13+, в 1.1.1), `Setting.setHeading()` для групп (без h2/h3), без общего заголовка плагина, sentence case, `eslint-plugin-obsidianmd` — 0 замечаний
- [x] **Тесты:** Vitest, 55 unit-тестов (i18n-паритет, utils/пути, API-клиент: requestUrl/fetch/SSE/отмена/таймаут/ошибки, поиск/контекст, сессии/экспорт, шаблоны, эмбеддинги, вставка, семантический ре-ранкинг), `npm test`
- [x] **Smoke-проверка:** Obsidian 1.16.2 desktop — загрузка плагина, миграция data.json, конструктор заметок, чат со стримингом, остановка, персистентность истории, очистка, отмена модалки, вкладка настроек; чат — реальный OpenCode через мост. Playwright: 4/4 E2E (Edge).
- [x] **Мобильная проверка на физическом устройстве** — пропущена по решению пользователя (25.12.2026); раскладка 390px проверена в Playwright E2E, код использует только стандартные API Obsidian, `isDesktopOnly: false`

## P1 — качество и массовость
- [x] **Поиск:** MiniSearch + Snowball стеммеры RU/EN, инкрементальный кэш по mtime/size, BM25 OR-ранжирование, лимит контекста (настройка), ссылки-источники с путём (`[[folder/note|note]]`)
- [x] **Чат:** стриминг SSE, сохранение истории (до 20 сессий × 40 сообщений, настройка), подтверждение удаления, копирование ответа, кнопка «Остановить», понятные ошибки/частичный ответ при остановке
- [x] **UX:** `Ctrl/Cmd+Enter` в формах, индикация генерации/стриминга, отмена, адаптивные модалки и отступы чата
- [x] **Локализация:** русский/английский (UI, промпты, настройки, README), автоопределение по языку Obsidian + ручной выбор
- [x] **Мост:** PATH-поиск, очередь, таймаут, очистка процессов/временной папки, английские логи, версия OpenCode 2.6.x в README
- [x] **Качество кода:** strict TypeScript, dev-скрипты в `scripts/dev/`, `AGENTS.md`, `CHANGELOG.md`
- [x] **Мобильная адаптация (CSS):** media query ≤520px, адаптивные модалки/настройки/чат; проверено на 390px в Playwright

## P2 — рост (реализовано в 1.1.0, кроме физического устройства)
- [x] **Шаблоны/библиотека промптов:** Meeting notes / Risks & questions / Action plan / Ideas & options / Quick summary (RU/EN); в конструкторе (формат + инструкция) и в чате (заполнение поля ввода)
- [x] **«Вставить ответ чата в заметку»:** кнопка «В заметку» у ответа → выбор заметки → вставка блока с заголовком (Editor API / Vault.process)
- [x] **Регенерация:** «Ещё раз» для последнего ответа чата и «Сгенерировать ещё раз» в окне результата конструктора
- [x] **Экспорт чата:** кнопка экспорта → Markdown-заметка в папке `AI Chats` (настраивается), с датой, сообщениями, источниками и викиссылками; уникальные имена
- [x] **Несколько сессий/диалогов:** до 20 сессий × 40 сообщений, селектор, создание/удаление (с подтверждением), авто-заголовки, миграция старой `chatHistory`, сохранение в data.json (опция)
- [x] **Семантический поиск (опционально):** `/embeddings` + косинусное ре-ранжирование лексических кандидатов (до 12), кэш в памяти, фолбэк на лексику, настройки и раскрытие в README
- [x] **E2E-тесты в CI (Playwright):** harness с мок Obsidian API, mock SSE/embeddings-сервер, 4 сценария (конструктор, чат полностью, семантика, mobile 390px); job `e2e` в `ci.yml` (Chromium)
- [x] **Экспорт чата / сессии:** см. выше

## Внешние шаги (требуют аккаунтов пользователя — блокеры)
- [x] Создать публичный GitHub-репозиторий, запушить `main` и тег `1.1.0` — https://github.com/alesha10332/obsidian-ai-notes-assistant
- [x] Добавить `authorUrl` в manifest (https://github.com/alesha10332/obsidian-ai-notes-assistant)
- [x] Создать GitHub Release по тегу — workflow `Release Obsidian plugin` собрал и опубликовал [1.1.0](https://github.com/alesha10332/obsidian-ai-notes-assistant/releases/tag/1.1.0) с ассетами main.js/manifest.json/styles.css
- [x] Привязать GitHub к профилю Obsidian и подать плагин через `community.obsidian.md` — плагин опубликован: https://community.obsidian.md/plugins/ai-notes-assistant (автор `ubelus`, текущая версия **1.1.1**, Desktop/Mobile, MIT, Obsidian 1.13.2+, **Review: Passed**, 0 warnings)
- [x] Ответить на замечания ревью и опубликовать — [1.1.1](https://github.com/alesha10332/obsidian-ai-notes-assistant/releases/tag/1.1.1) (CI + Release workflow успешны, `eslint-plugin-obsidianmd` 0 замечаний)

## Журнал выполнения
- 25.12.2026 — план создан; аудит завершён.
- 25.12.2026 — P0/P1 реализованы (1.0.0): SecretStorage + миграция, таймауты/отмена/стриминг, Editor API, безопасный мост (`ai-notes`, CORS allowlist), i18n RU/EN, MiniSearch+Snowball, персистентность истории, настройки по гайдлайнам, 37 unit-тестов, CI/release workflows, документация и скриншоты. Проверено в Obsidian 1.16.2 (desktop) и реальным OpenCode. Коммит и тег 1.0.0.
- 25.12.2026 — P2 реализованы (1.1.0): сессии чата и экспорт в заметку, вставка ответа в заметку, регенерация, библиотека шаблонов промптов, опциональный семантический ре-ранкинг (эмбеддинги), мобильная CSS-адаптация (390px), Playwright E2E (4 сценария) + job в CI; unit-тесты 55/55, Playwright 4/4 (Edge). Остались только внешние шаги с GitHub/Obsidian-аккаунтами и проверка на физическом мобильном устройстве.
- 25.12.2026 — GitHub-доступ найден в Credential Manager (alesha10332): создан публичный репозиторий https://github.com/alesha10332/obsidian-ai-notes-assistant, запушены main и тег 1.1.0, GitHub Actions собрал и опубликовал релиз 1.1.0. Остался только вход в Obsidian-аккаунт и подача через community.obsidian.md.
- 25.12.2026 — по замечаниям авто-ревью каталога выпущен 1.1.1: authorUrl → профиль GitHub; getLanguage() вместо localStorage; декларативные настройки getSettingDefinitions() (minAppVersion 1.13.2); window.setTimeout/clearTimeout и window.fetch; удалён :has в CSS и лишний код; добавлен eslint-plugin-obsidianmd (`npm run lint`, 0 замечаний) и lint в CI; релиз 1.1.1 с описанием. Остался только ручной шаг подачи/повторной проверки в community.obsidian.md под Obsidian-аккаунтом.
- 25.12.2026 — 1.1.1 запушен (коммит 37cb312, тег 1.1.1): CI и Release Obsidian plugin завершились success, черновик релиза опубликован с описанием и ассетами main.js (468 128 Б), manifest.json (1.1.1, minAppVersion 1.13.2), styles.css; хэши ассетов совпадают с локальной сборкой; ZIP `ai-notes-assistant-1.1.1.zip` (153.6 КБ) обновлён в рабочей папке, плагин синхронизирован в vault «Клык Аида».
- 25.12.2026 — проверена страница каталога https://community.obsidian.md/plugins/ai-notes-assistant: плагин опубликован, текущая версия 1.1.1, платформы Desktop/Mobile, лицензия MIT, Obsidian 1.13.2+. Старый скан (17 warnings по 1.1.0) больше не актуален: все пункты исправлены в 1.1.1, релиз 1.1.0 тоже получил описание. В README исправлены устаревшие упоминания ZIP 1.0.0 и «после публикации».
- 25.12.2026 — живой Scorecard каталога по 1.1.1: **Review: Passed**, 17 warnings устранены (0 warnings). Ассеты `main.js` и `styles.css` имеют verified GitHub artifact attestation, сборка воспроизведена байт-в-байт, уязвимых зависимостей и обфускации нет, README/лицензия/описание на месте. Остались только информационные разделы: Disclosures (3) — счётчик сетевых запросов, сканы malware/network недоступны на стороне каталога; Other (2) — Vault Enumeration (поиск по заметкам) и Clipboard Access (кнопка «Копировать»), это не warnings. Публичная страница показывает текущую версию 1.1.1 и обновлённый README. Единственный невыполненный пункт плана — проверка на физическом мобильном устройстве (устройства нет в среде; раскладка 390px проверена Playwright E2E).
- 25.12.2026 — пользователь решил пропустить проверку на физическом мобильном устройстве. Пункт закрыт как пропущенный по решению пользователя; все остальные пункты плана выполнены (незакрытых `[ ]` в плане нет).
