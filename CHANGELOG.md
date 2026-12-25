# Changelog

All notable changes to AI Notes Assistant are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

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
