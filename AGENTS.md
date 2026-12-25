# AGENTS.md — правила для ИИ-агентов и контрибьюторов

Этот файл читают coding-агенты (OpenCode, Claude Code, Codex, Cursor и др.) перед изменением репозитория **AI Notes Assistant**.

## Проект
- Obsidian-плагин на TypeScript (esbuild → `main.js`), без фреймворка.
- Runtime-зависимости бандлятся в `main.js`: `minisearch`, `snowball-stemmers`. `obsidian` — external.
- Опциональный отдельный Node-скрипт: `scripts/opencode-openai-bridge.mjs` (не входит в бандл плагина).

## Обязательные проверки перед завершением задачи
```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run package
npm run test:e2e    # Playwright; локально можно с PLAYWRIGHT_CHANNEL=msedge
```
Все команды должны проходить без ошибок. Для изменений UI/интеграции с реальным Obsidian (если есть окно с `--remote-debugging-port=9222`) дополнительно прогоняются dev-скрипты из `scripts/dev/` (см. их заголовки).

## Правила кода
- **Плагин (`src/`) не использует Node.js/Electron API** (только `obsidian` и браузерные API) — иначе `isDesktopOnly` должен стать `true`.
- Сетевые запросы — только через `requestUrl` или `fetch` с фолбэком; никаких сторонних сетевых вызовов, аналитики и телеметрии.
- **Никаких `innerHTML`/`outerHTML`/`insertAdjacentHTML`/`eval`/`new Function`**; DOM только через `createEl/createDiv` и `setText`.
- **Не логировать** в консоль в коде плагина (исключение: `console.error` в отдельном мосте).
- **API-ключи только в SecretStorage** (`app.secretStorage`, `SecretComponent`); в `data.json` хранится только имя секрета (`apiKeySecret`). Не возвращать `apiKey` в настройки.
- Все пользовательские строки — через `src/i18n.ts` (`t('key')`), ключи должны быть в обеих локалях (`ru` и `en`); тест `tests/i18n.test.ts` проверяет паритет.
- Модальные окна: `this.modalEl.addClass('ai-notes-modal-container')` + `contentEl.addClass('ai-notes-modal')`; не задавать фиксированную `min-width`, проверять на узком окне.
- Активную заметку редактировать через Editor API; остальные — через `Vault.process`.
- Имена заметок создавать только через `sanitizeNoteParts` + `normalizePath`.
- Обновляя версию: синхронно менять `manifest.json`, `package.json`, `versions.json` и `CHANGELOG.md`; тег релиза должен совпадать с `manifest.version`.
- Секреты, токены и личные данные из хранилищ пользователя не коммитить; в тестах и скриншотах — только синтетические данные.

## Мост OpenCode
- По умолчанию используется встроенный агент `ai-notes` с `permissions: * -> deny` (без инструментов).
- Не ослаблять CORS: разрешены только Origin Obsidian (`app://obsidian.md`, `capacitor://localhost`, `http://localhost`, `https://localhost`); запросы с чужим `Origin` отклоняются.
- Слушать только `127.0.0.1`; сохранять очередь параллельных запросов и таймаут.
- Изменения моста проверять `node --check scripts/opencode-openai-bridge.mjs` и реальным запросом к `/health`, `/v1/models`, `/v1/chat/completions`.

## Документация и релиз
- `README.md` (English) и `README.ru.md` должны содержать раздел «Network & privacy / Сеть и приватность»; при изменении сетевого поведения обновлять его.
- Пользовательские изменения фиксировать в `CHANGELOG.md` и отмечать выполненное в `PLAN.md`.
- Не публиковать релизы и не менять внешние аккаунты без явного разрешения пользователя.

## Карта модулей
- `src/main.ts` — жизненный цикл, команды, миграция настроек, сессии, экспорт чата, создание заметок.
- `src/ai.ts` — клиент API, стриминг, таймауты, отмена, парсеры.
- `src/retrieval.ts` — индекс, стемминг, опциональный семантический ре-ранкинг, сборка контекста.
- `src/embeddings.ts` — клиент `/embeddings` и косинусная близость.
- `src/chatSessions.ts` — модель сессий, нормализация, обрезка, экспорт в Markdown.
- `src/templates.ts` — библиотека шаблонов промптов.
- `src/insert.ts` — вставка блока в заметку (Editor API / Vault.process).
- `src/modals.ts` — конструктор, результат (регенерация), выбор заметки.
- `src/chatView.ts` — чат-панель (стриминг, стоп, сессии, экспорт, в заметку, регенерация).
- `src/settings.ts` — вкладка настроек.
- `src/i18n.ts`, `src/types.ts`, `src/utils.ts` — словари, типы, чистые хелперы.
- `tests/` — unit-тесты (мок `obsidian` в `tests/obsidian-mock.ts`).
- `tests/e2e/` — Playwright: мок Obsidian API (`mock-obsidian.ts`), harness, mock SSE/embeddings-сервер, спеки.
- `scripts/` — релизные скрипты и мост; `scripts/dev/` — CDP E2E для живого Obsidian и mock-сервер.
- При изменении сетевого поведения (включая эмбеддинги) обновлять раздел «Network & privacy» в обоих README и `CHANGELOG.md`.
