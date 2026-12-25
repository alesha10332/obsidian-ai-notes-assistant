# Changelog

All notable changes to AI Notes Assistant are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [1.2.0] — 2026-12-25

A set of capabilities rarely found in other Obsidian AI plugins: provider presets with OAuth support, structured Obsidian Tasks output, period reviews from daily notes, inbox routing, vision input, note auditing, chat search scopes and a strict local mode.

### Added
- **Provider presets** in settings: OpenAI, DeepSeek, OpenRouter, Yandex AI Studio (YandexGPT), GigaChat (Sber), Ollama, LM Studio, OpenCode bridge, or custom. Selecting a preset fills Base URL, model and embeddings model; editing fields afterwards switches the dropdown to "Other / custom".
- **GigaChat support**: exchanges the authorization key (Base64 `client_id:client_secret`) for an access token via OAuth (`ngw.devices.sberbank.ru:9443/api/v2/oauth`, scope `GIGACHAT_API_PERS`), caches the token in memory until expiry and sends chat/model requests with the Bearer token. Embeddings are not used with GigaChat (semantic search falls back to lexical).
- **Model picker from API**: a "Choose model…" button loads `GET {Base URL}/models` and lets you pick a model from a searchable list (OpenAI-compatible servers, Ollama, LM Studio, OpenRouter, OpenCode bridge).
- **New note builder formats**: **Tasks (Obsidian Tasks)** — `- [ ]` items with `📅` due dates, priority emojis, `[owner:: Name]`, `#tags` and a backlink to the source note; **Table** (Markdown table); **SOP / Procedure** (purpose, scope, steps, owners, acceptance criteria); **Decision record** (context, options, decision, consequences, next steps); **Letter / message**. The builder now passes today's date and the source note link to the prompt.
- **Period review from daily notes** (command "AI: period review from daily notes…"): presets This week / Last week / Last 7 days / Last 30 days / This month, optional daily-notes folder filter, date parsed from the file name (`YYYY-MM-DD` or `DD.MM.YYYY`), structured review generated from the notes and appended with the "Period review" heading; the result uses the existing preview modal, regenerate button and note picker.
- **AI inbox routing** (command "AI: route text to notes…"): analyses raw text, retrieves up to 6 candidate existing notes with the local search index, asks the model for a strict JSON plan (`append` to existing notes and/or `create` new notes), validates it locally (append is allowed only to candidate notes; new note names are sanitized; duplicates and empty blocks dropped) and shows a review modal with checkboxes and editable blocks before applying. New notes are created, blocks are inserted via Editor API / `Vault.process`.
- **Vision input (screenshot / photo)**: attach PNG, JPEG, WebP or GIF images (up to 5 MB) in the note builder or the chat via the attach button, file picker or pasting from the clipboard. Images are sent as `image_url` data URLs only with that request; they are not saved to `data.json` or chat history (the history keeps a short "[image]" marker). Result regeneration keeps the image in memory for the current preview.
- **Rendered result preview**: the result window now renders Markdown by default (headings, bold text, lists, tables, checklists) with an **Edit / Preview** toggle for raw Markdown edits; applies to the note builder, period review, note audit and inline `@`-commands, and updates after **Regenerate**.
- **English screenshots** (`docs/screenshots/builder-en.png`, `chat-en.png`) for the English README; the Russian README keeps the Russian UI screenshots (`builder.png`, `chat.png`).
- **Inline `@Alias` commands in notes** (command "AI: run @-command in note", editor context menu, `@` alias autocomplete): write a line like `@Deep проанализируй заметку и предложи улучшение` in a note. The alias resolves to a **model profile** — settings section "Inline AI commands → Model profiles" lets you create/edit/delete profiles (alias, provider preset, Base URL, model, API-key secret from SecretStorage). Starter profiles: `@Deep` (DeepSeek), `@GPT` (OpenAI), `@Giga` (GigaChat), `@Yandex` (Yandex AI Studio), `@Local` (Ollama), `@OpenCode` (OpenCode bridge). Context is the selected text or the whole note without the `@`-line; linked notes are added according to *Related notes depth*. The result preview offers **Replace @-line** (default — replaces the whole command line via Editor API/Vault.process), **Insert below line**, **To another note…** and **Regenerate**; nothing is changed until a button is pressed. Added validation (alias, uniqueness, Base URL), token-free profile ids, and inline local-only guard for profile requests.
- **Related notes depth** setting (0–3, default 1) in Settings → Chat: follows `[[wiki links]]` from the current note (chat *Current note* mode) or from the notes found by search (*Search notes* mode) and from the active note for `@`-commands. Up to 6 linked notes with excerpts within the context limit are added to the context and sources; 0 disables related notes. BFS traversal resolves links by basename, path suffix, or relative path; attachment/non-Markdown links and duplicates are ignored.
- **AI note audit** (command and editor context menu "AI: audit note…"): locally checks wiki links for missing targets (`[[...]]`), then asks the model to find contradictions, duplicates, gaps (purpose, scope, steps, owners, deadlines, acceptance criteria, safety) and risks, with quotes and concrete fixes. The report is previewed and can be appended with the "Note audit" heading.
- **Chat search scope**: an input under the context selector supports `folder/` (folder and subfolders), `#tag` (inline or frontmatter tags, including subtags) and `@Note` or `[[Note]]` (single note; basename or path). The scope filters candidates before lexical ranking and semantic re-ranking; the hint line shows the active scope.
- **Strict local mode** (Settings → Privacy): when enabled, all requests (chat, generation, models, embeddings) are allowed only to `localhost`, `127.0.0.1` or `::1`; external URLs are blocked before any network call, with a clear error. The chat shows a "Local mode: localhost only" badge while it is on.

### Security & privacy
- Attached images are sent only to the configured API as part of the request in which they were attached and are never persisted by the plugin.
- GigaChat OAuth token exchange sends the authorization key (Basic auth) only to `https://ngw.devices.sberbank.ru:9443/api/v2/oauth`; the access token is cached in memory and never written to `data.json`.
- Inline `@Alias` commands use model profiles that store only the name of a SecretStorage secret (`apiKeySecret`), never the key. The instruction, note name/path, date, selected text or note content without the `@`-line, and linked notes (per Related notes depth, up to 6) are sent to the profile's Base URL/model with that profile's secret; nothing changes in the note until a preview action is pressed.
- Related notes are resolved locally through wiki links; only excerpts within the context limit (up to 6 notes, up to 3 levels) are added to chat/inline context sent to the configured API.
- Inbox routing only allows appending to existing notes that were offered as candidates and sanitizes new note paths; nothing is changed until "Apply selected" is pressed.
- Strict local mode is enforced centrally in the API client (`chatCompletion`, `fetchModels`, `checkApiConnection`, `embedTexts`, GigaChat OAuth and profile requests).

### Tests
- Unit tests: **109** (added provider presets, routing JSON parser, period resolution/date parsing/review prompt, audit wiki-link checking and prompt, chat scope parser/resolver, local-only guard, GigaChat OAuth flow with token caching, `fetchModels`, image message parts, retrieval path filter, embeddings local-only, model profiles/normalization/validation, inline `@` parsing/context/line replacement, related-notes traversal and context).
- Playwright E2E: **11** scenarios (added new-format builder + Tasks backlink, vision in builder and chat, period review from daily notes, inbox routing apply, note audit with broken links, chat scope + strict local mode, inline `@`-command replace/insert-below with profile model and related-notes depth).

## [1.1.1] — 2026-12-25

Fixes from the Obsidian community directory automated review.

### Fixed
- `manifest.json`: `authorUrl` now points to the GitHub profile (`https://github.com/alesha10332`), not to the plugin repository.
- Language detection uses the official Obsidian `getLanguage()` API instead of `localStorage` (removes the Local Storage recommendation and works in pop-out windows).
- Settings migrated from the deprecated `display()` method to the declarative `PluginSettingTab.getSettingDefinitions()` API (Obsidian 1.13+): settings are indexed by Obsidian settings search, controls use native setting definitions (text, number, toggle, dropdown, secret); `minAppVersion` raised to **1.13.2**.
- Timers use `window.setTimeout` / `window.clearTimeout` and network streaming uses `window.fetch` (pop-out window compatibility; `requestUrl` remains the non-streaming transport).
- Removed the `:has()` CSS selector (avoids broad selector invalidation).
- Removed unused `typedError`, unused `MAX_STORED_CHAT_MESSAGES`, and unnecessary type assertions.

### Added
- ESLint configuration with `eslint-plugin-obsidianmd` (`npm run lint`) and a lint step in CI.
- Release notes in the GitHub release description.

## [1.1.0] — 2026-12-25

### Added
- **Multiple chat sessions**: session selector in the chat panel, create new chat without losing previous ones (up to 20 sessions × 40 messages), delete the current session with confirmation, automatic titles from the first question. Legacy single `chatHistory` is migrated automatically.
- **Chat export**: export the active conversation to a Markdown note (`AI Chats/` folder by default, configurable; includes title, date, messages, sources and clickable wiki links); duplicate names get a numeric suffix.
- **Insert chat answer into a note**: “To note” button on assistant messages opens the note picker and appends the answer with a dated heading (Editor API for the active note, atomic `Vault.process` otherwise).
- **Regenerate**: “Regenerate” button for the last chat answer and “Regenerate” in the note builder result modal.
- **Prompt template library** (localized RU/EN): Meeting notes, Risks & questions, Action plan, Ideas & options, Quick summary — available in the note builder (fills format + instruction) and in chat (fills the input).
- **Optional semantic search**: embedding-based re-ranking of lexical candidates via OpenAI-compatible `{Base URL}/embeddings` (off by default, configurable model, in-memory embedding cache, automatic fallback to lexical search on errors).
- **Mobile/narrow layout**: media query for ≤520px viewports, responsive modal controls and chat padding.
- **Playwright E2E tests**: browser harness with a mock Obsidian API, mock SSE/embeddings server and 4 end-to-end scenarios (builder, chat with streaming/stop/sessions/export/insert/regenerate, semantic search, 390px mobile layout). CI job runs them on Ubuntu with Chromium.

### Changed
- Search switched to OR/BM25 ranking for multiple relevant notes; optional semantic re-rank (weight 0.5).
- Settings: new options — Semantic search, Embeddings model, Chat export folder.
- Chat header redesigned with compact icon buttons (new chat, export, delete) and a session selector.

### Security & privacy
- README (EN/RU) updated: embeddings requests are disclosed in the Network & privacy section; when semantic search is enabled the query and excerpts of candidate notes (up to ~12 candidates) are sent to `{Base URL}/embeddings`.
- No new network calls unless semantic search is explicitly enabled.

### Tests
- 55 Vitest unit tests (added chat sessions/export, templates, embeddings, insert helper, semantic rerank).
- 4 Playwright E2E tests (run locally with Edge; in CI with bundled Chromium).

## [1.0.0] — 2026-12-25

First public release candidate.

### Added
- Note builder: checklist / ideas / summary / custom instruction formats, editable preview, per-run target note picker (existing or new note, folders supported), dated block appended to the note.
- Sidebar chat with four context modes: current note, selected text, vault search (top 5 relevant notes with excerpts and sources), no context.
- Streaming replies (SSE via `fetch`), Stop button, copy button, chat history persistence (last 40 messages, optional), confirmation before clearing chat.
- Russian and English interface and prompts with auto-detection from Obsidian language plus manual override.
- Optional local OpenCode bridge (`scripts/opencode-openai-bridge.mjs`) with a built-in text-only agent `ai-notes` (all tool permissions denied), Origin allow-list, concurrency queue and SSE responses.
- Incremental full-text index: MiniSearch + Snowball stemmers (RU/EN), cache updated by mtime/size.
- Settings: timeout, streaming toggle, optional `temperature` sending (reasoning models), `max_tokens`, context character limit, history persistence, heading template, connection test.
- OpenAI-compatible error hints, refusal handling, timeout and cancellation (`AbortController`).
- Unit tests (Vitest, 37 tests), CI and release GitHub Actions workflows, release packaging script.

### Security
- API key moved from `data.json` to Obsidian SecretStorage (via `SecretComponent`); legacy plaintext key is migrated and removed.
- OpenCode bridge CORS restricted to Obsidian origins; requests with other `Origin` headers are rejected.
- Bridge runs OpenCode with a dedicated agent whose tool permissions are all denied.
- Note insertion into the active note uses the Editor API (native undo, cursor/fold preservation); background notes use atomic `Vault.process`.
- Note names sanitized: path traversal, hidden segments, invalid characters, trailing dots/spaces and Windows reserved names.
- Closing the builder modal while generating aborts the request and suppresses late result modals.

### Changed
- Input text in the builder and chat is inserted as plain text; only assistant output is rendered as Markdown.
- Sources are linked with path-qualified wiki links to avoid ambiguity with duplicate note names.
- Minimum Obsidian version raised to 1.11.4 (SecretStorage support).

### Fixed
- Modal content no longer overflows narrow windows (`min-width` removed, responsive width).
- Chat sidebar no longer touches window edges (14px padding; Obsidian `.view-content` specificity fixed).
- Current-note context is found even when focus is already inside the chat panel.
- Vault search uses OR ranking (BM25) instead of strict AND, returning multiple relevant notes.

### Known limitations
- Lexical search only (no embeddings).
- Single chat session; not synced across devices.
- OpenCode bridge does not token-stream (OpenCode CLI returns the full text in one event).
- Mobile tested only via API compatibility, not on a physical device.

## [0.1.0] — 2026-12-25

- Internal MVP: note builder, basic chat, OpenCode bridge.
