# Changelog

All notable changes to AI Notes Assistant are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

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
