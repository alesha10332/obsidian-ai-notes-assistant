# AI Notes Assistant for Obsidian

Turn selected text or drafts into **checklists, ideas, summaries, or custom-formatted notes**, preview the result, and append it to **any note you choose**. It also adds an **AI chat panel** that can answer general questions or work with your notes: the current note, the selected text, or relevant notes found across the vault, with clickable sources.

Works with **any OpenAI-compatible API** (OpenAI, OpenRouter, DeepSeek, Ollama, LM Studio, etc.) or the optional local **OpenCode bridge**, so you can bring your own key or reuse your existing OpenCode setup.

![Note builder](docs/screenshots/builder.png)
![Chat panel](docs/screenshots/chat.png)

- [Русская версия README](README.ru.md)
- License: MIT
- Requires Obsidian **1.13.2+** (tested on 1.16.2); desktop and mobile for direct API mode. The OpenCode bridge is desktop-only and optional.

---

## Features

### Note builder
- Entry points: ribbon icon, command palette, or right-click on selected text → **AI: process selection…**.
- Formats: **Checklist**, **Ideas**, **Summary**, or **Custom instruction** (plus an optional extra instruction for presets).
- Built-in **prompt template library** (Meeting notes, Risks & questions, Action plan, Ideas & options, Quick summary) that fills the format and instruction in one click.
- Preview modal with editable result, **Regenerate**, and **Back** returning to the form with your source text and format preserved.
- **You choose the target note every time**: search existing notes or type a new note name (supports folders like `Projects/New note`; a folder is created automatically).
- The result is appended as a new block; existing note content is never overwritten.
- Optional dated heading, e.g. `## AI: Checklist — 25.12.2026 18:05` (template placeholders `{format}` and `{date}`).
- Appending to the **active note** uses the Obsidian Editor API, so cursor/folding are preserved and **Ctrl+Z** undoes the insertion.

### Chat panel
- Sidebar view with streaming replies, a **Stop** button, **Regenerate**, **Copy**, **To note** (append answer to any chosen note via the note picker) and clickable `[[wiki links]]` in answers.
- **Multiple sessions**: create a new chat without losing previous ones, switch between conversations in the session selector, delete the current session with confirmation; titles are derived from the first question (up to 20 sessions, 40 messages each; optional persistence).
- **Export chat** to a Markdown note (folder configurable, default `AI Chats`; includes title, date, messages, sources and wiki links).
- **Prompt templates** in the chat composer (fills the input with a ready instruction).
- Context modes:
  - **Current note** — last active Markdown note (truncated to the context limit);
  - **Selected text** — current editor selection;
  - **Search notes** — local full-text search over the vault (MiniSearch + Snowball stemmers RU/EN); top relevant notes and excerpts are sent as context, and sources are shown under the answer. Optional **semantic search** re-ranks the lexical candidates with embeddings via `{Base URL}/embeddings` (off by default; falls back to lexical ranking on errors);
  - **No context** — ordinary AI chat for any question.
- Optional chat history persistence (sessions and up to 40 messages per session in the plugin's `data.json`); **New chat** creates a new session, **Delete** asks for confirmation.
- Full UI and prompts are available in **Russian and English** (automatic by Obsidian language or a manual override in settings).
- Responsive modal and chat layouts for narrow/mobile viewports (tested at 390px in Playwright).

### Reliability and compatibility
- Request **timeout** and **cancellation** (`AbortController`); closing the builder modal while generating aborts the request and never pops up a late result.
- **Streaming (SSE)** through `fetch`, with automatic fallback to Obsidian `requestUrl` (non-streaming) if the provider blocks CORS.
- Options for reasoning models: disable sending `temperature`, set `max_tokens`, handle model refusals and API errors with clear hints.
- Search index: **MiniSearch + Snowball stemmers (Russian/English)**, incrementally updated by file mtime/size. Only changed notes are re-read.
- API key is stored in Obsidian **SecretStorage**, not in `data.json`.

---

## Installation

### From the Obsidian Community directory
Settings → Community plugins → Browse → search **AI Notes Assistant** → Install → Enable.

### Manual install
1. Download the latest release assets: `main.js`, `manifest.json`, `styles.css` (or build them with `npm run build`).
2. Put the three files into `<YourVault>/.obsidian/plugins/ai-notes-assistant/`.
3. Restart/reload Obsidian → Settings → Community plugins → enable **AI Notes Assistant**.

For the optional OpenCode bridge, use the ZIP from the repository's build output (`npm run package` → `dist/ai-notes-assistant-<version>.zip`) or run the bridge script from source; see [OpenCode bridge](#opencode-bridge-optional).

### BRAT
Add the repository (`<your-github-user>/obsidian-ai-notes-assistant`) with BRAT; a GitHub release tagged with the version from `manifest.json` is required.

### From source
```bash
npm ci
npm run typecheck
npm test
npm run build       # main.js
npm run package     # dist/ + ZIP
```

---

## Setup

Open **Settings → AI Notes Assistant** and configure:

| Setting | Description |
|---|---|
| **API Base URL** | Full URL up to `/v1`, e.g. `https://api.openai.com/v1`, `https://openrouter.ai/api/v1`, `https://api.deepseek.com/v1`, `http://localhost:11434/v1` (Ollama), `http://localhost:1234/v1` (LM Studio), or `http://127.0.0.1:8765/v1` (OpenCode bridge) |
| **API key** | Stored in **Obsidian SecretStorage** via the secret picker: choose an existing secret or create one (e.g. `AI Notes Assistant`). Leave empty for local servers / the bridge |
| **Model** | e.g. `gpt-4o-mini`, `openai/gpt-4o-mini`, `deepseek-chat`, `qwen2.5`. Ignored by the OpenCode bridge (uses OpenCode's default model) |
| **Interface language** | Auto / Русский / English |
| **Temperature / Send temperature / Max tokens / Timeout** | Request options. Disable *Send temperature* for reasoning models that reject the parameter |
| **Context limit (characters)** | Maximum characters of notes sent with a chat question (default 16000) |
| **Save chat history** | Persist sessions and the last 40 messages per session in the plugin `data.json` |
| **Semantic search (embeddings)** | Optional: re-rank retrieved notes via `{Base URL}/embeddings` (off by default; see Network & privacy) |
| **Embeddings model** | e.g. `text-embedding-3-small` (OpenAI), `nomic-embed-text` (Ollama), `bge-m3` |
| **Chat export folder** | Folder for Markdown notes created by chat export (default `AI Chats`; empty — vault root) |
| **Dated heading / Heading template** | Formatting of the block appended to notes |
| **Test connection** | Calls `GET {Base URL}/models` and reports the result |

> Upgrading from an older build that stored `apiKey` in `data.json`? On first load it is migrated to SecretStorage (secret id `ai-notes-assistant-api-key`) and removed from `data.json`; if you already use a SecretStorage secret, select it in settings.

Provider notes:
- **DeepSeek**: `https://api.deepseek.com/v1`, model `deepseek-chat`.
- **OpenRouter**: `https://openrouter.ai/api/v1`, model like `openai/gpt-4o-mini`.
- **Ollama / LM Studio**: include `/v1` in the base URL; API key can be empty.
- **OpenAI reasoning models**: turn off *Send temperature* if the API returns an unsupported-parameter error.

---

## Usage

### Note builder
1. Select text in a note and use the context menu **AI: process selection…**, or click the ✨ ribbon icon / command **Add to notes with AI…**.
2. Edit the source text, choose a format, optionally add an instruction. `Ctrl+Enter` (macOS: `Cmd+Enter`) generates.
3. Choose a template or format, edit the source text, optionally add an instruction. `Ctrl+Enter` (macOS: `Cmd+Enter`) generates.
4. Review/edit the Markdown result (use **Regenerate** for another variant), click **Choose note…**, search or type a new name, then **Add to note**.
5. The block is appended to the end of the note. A notice confirms the target note name.

### Chat
- Open the chat via the 💬 ribbon icon or command **Open AI notes chat**.
- Pick a context mode at the top; the hint line shows what will be sent (current note name, selection length, number of notes, etc.).
- Use the session selector to switch conversations; **+** creates a new chat, **trash** deletes the current one after confirmation, **download** exports the active chat to a Markdown note.
- The template selector above the input fills the composer with a ready instruction.
- `Enter` sends; `Shift+Enter` inserts a new line; while an answer is streaming the button becomes **Stop**.
- Under each assistant answer: **Sources** (clickable links), **Copy**, **To note** (append answer to a chosen note) and **Regenerate** for the last answer.
- **New chat** starts a new session without deleting old ones; **Delete** removes the current session after confirmation.

---

## Network & privacy

This section is a mandatory disclosure of network access and data handling.

**What stays local**
- Note indexing and search (MiniSearch + Snowball stemmers) run entirely inside Obsidian; search queries and note contents are not sent anywhere for indexing.
- Settings, search index cache (in memory), optional chat sessions (up to 20 sessions with up to 40 messages each in `.obsidian/plugins/ai-notes-assistant/data.json` when *Save chat history* is enabled; error messages are not saved), and embeddings cache (in memory only).
- The API key is read from Obsidian SecretStorage and never written to notes, logs, or `data.json`.

**What is sent to the configured API endpoint**
- When generating a note: the source text, the selected format/instruction, and the model parameters.
- When using chat: your question, up to 20 recent non-error messages (trimmed to a character budget), and the context selected by the context mode — the current note text, selected fragment, or excerpts of up to 5 relevant notes from the vault (all truncated to the *Context limit*).
- **When Semantic search (embeddings) is enabled** (off by default): your question and excerpts (up to ~1600 characters each) of up to 12 candidate notes returned by the lexical search are sent to `{Base URL}/embeddings` for the configured embeddings model; the resulting vectors are cached in memory for the current session. If the embeddings request fails, the plugin silently falls back to lexical ranking.
- The API key (if configured) is sent only in the `Authorization: Bearer …` header to that endpoint.
- The plugin makes no other network requests: no analytics, telemetry, ads, remote code loading, fonts, or update checks.

**Third-party services**
- Requests go to the API Base URL you configure (OpenAI, OpenRouter, DeepSeek, a local Ollama/LM Studio server, etc.). Those providers process the data under their own privacy policies.

**OpenCode bridge (optional, separate Node script)**
- The bridge is not loaded by Obsidian as plugin code; it is a separate local HTTP server (`127.0.0.1:8765` by default).
- It accepts browser requests only from Obsidian origins (`app://obsidian.md`, `capacitor://localhost`, `http://localhost`, `https://localhost`) and rejects other `Origin` headers; non-browser local clients (curl, scripts) without an `Origin` header are not blocked.
- By default it creates a temporary project with a dedicated OpenCode agent `ai-notes` whose **all tool permissions are denied** (`* -> deny`); the prompt is sent to your local `opencode run` and OpenCode forwards it to the model provider configured in OpenCode under your account. The bridge itself does not contact other services.
- If you override the agent with `OPENCODE_BRIDGE_AGENT` (advanced), that agent's own permissions apply — it may read/write files outside the vault according to your OpenCode configuration. You are responsible for that configuration.
- The bridge responds to `stream: true` in SSE format, but the OpenCode CLI returns the full text in one event, so the bridge sends it as one SSE chunk; token-level streaming works with direct API providers.

**Files outside the vault**
- The plugin itself accesses only Markdown files inside the vault through Obsidian's Vault API and writes through the active editor/vault API.
- Only the optional OpenCode bridge / OpenCode CLI can access files outside the vault, and only when you use a custom agent with such permissions.

---

## OpenCode bridge (optional)

Useful if you already have [OpenCode](https://opencode.ai) configured and want to reuse it instead of a separate API key.

Requirements: Node.js 18+, OpenCode CLI installed and signed in (`opencode run ...` works).

```powershell
# Windows: run the bundled launcher
opencode-bridge\start-bridge.cmd

# or directly
node scripts/opencode-openai-bridge.mjs
```

Then in plugin settings:
- **API Base URL**: `http://127.0.0.1:8765/v1`
- **API key**: empty
- **Model**: ignored (the bridge uses OpenCode's default model; override with `OPENCODE_BRIDGE_MODEL`)

Environment variables:

| Variable | Default | Purpose |
|---|---|---|
| `OPENCODE_BRIDGE_PORT` | `8765` | Port |
| `OPENCODE_BRIDGE_HOST` | `127.0.0.1` | Bind address (keep localhost) |
| `OPENCODE_BRIDGE_MODEL` | — | Model, e.g. `opencode-go/deepseek-v4.1-flash` |
| `OPENCODE_BRIDGE_CONCURRENCY` | `2` | Max parallel OpenCode runs (extra requests are queued) |
| `OPENCODE_BRIDGE_TIMEOUT_MS` | `180000` | Per-request OpenCode timeout |
| `OPENCODE_BIN` | auto-detect | Path to `opencode` executable |
| `OPENCODE_BRIDGE_AGENT` | `ai-notes` (built-in safe agent) | Use your own OpenCode agent instead (skips the safe agent) |
| `OPENCODE_BRIDGE_CWD` | temp project | Working directory when using a custom agent |

Endpoints: `GET /health`, `GET /v1/models`, `POST /v1/chat/completions` (JSON or SSE). Tested with OpenCode CLI 2.6.x; older versions may not support the `--archived` / `--agent` flags used internally.

---

## Security notes

- API key is stored via Obsidian SecretStorage (not in `data.json`).
- Generated content is shown in an editable preview before insertion; notes are never modified without pressing **Add to note**.
- New note names are sanitized (path traversal `.`/`..`, hidden dot segments, invalid filename characters, Windows reserved names like `CON`).
- The chat renders assistant output with Obsidian's `MarkdownRenderer`; only the assistant output and source links go through Markdown rendering, user input is inserted as plain text.
- The plugin bundles no remote code and uses no `eval`/`innerHTML`.
- The OpenCode bridge runs OpenCode with a tools-denied agent by default and rejects cross-origin browser requests.

---

## Development

```bash
npm ci
npm run typecheck   # tsc --noEmit (src + tests)
npm test            # Vitest: 55 unit tests
npm run test:e2e    # Playwright: 4 E2E scenarios (builds harness + mock server automatically)
npm run build       # typecheck + minified main.js (esbuild)
npm run package     # dist/ai-notes-assistant/, dist/opencode-bridge/, ZIP
```

Playwright uses the installed Edge/Chrome when `PLAYWRIGHT_CHANNEL=msedge` (or `chrome`) is set; otherwise run `npx playwright install chromium` once.

Project layout:

```
src/
  main.ts          plugin lifecycle, commands, settings migration, sessions, chat export, note creation
  ai.ts            OpenAI-compatible client: requestUrl + fetch SSE streaming, timeouts, cancellation
  retrieval.ts     MiniSearch + Snowball index, optional semantic re-rank, chat context builder
  embeddings.ts    OpenAI-compatible /embeddings client + cosine similarity
  modals.ts        note builder (templates, formats), result (regenerate), note picker
  chatView.ts      sidebar chat: streaming, stop, sessions, export, to-note, regenerate, templates
  chatSessions.ts  session model, normalization, trimming, Markdown export
  templates.ts     localized prompt template library
  insert.ts        append block via Editor API (active note) or Vault.process
  settings.ts      settings tab (SecretStorage, request options, chat, formatting)
  i18n.ts          RU/EN dictionaries and locale detection
  types.ts         settings, formats, chat types
  utils.ts         pure helpers: append, sanitize note names, wiki links, date formatting
tests/             55 Vitest unit tests (mock Obsidian API)
tests/e2e/         Playwright harness, mock Obsidian API, mock SSE/embeddings server, 4 specs
scripts/           package.mjs, opencode-openai-bridge.mjs, start-bridge.cmd (shipped);
                   dev/ contains CDP E2E scripts for a live Obsidian window and mock server
docs/screenshots   README images
.github/           CI (unit + Playwright E2E) and release workflows
```

## Known limitations

- Search is lexical (full-text + Snowball stemming); semantic search is an optional embedding **re-ranking of the top lexical candidates**, not a full vector database (notes with no lexical overlap at all are not discovered semantically).
- Chat history keeps up to 20 sessions with 40 messages each; it is not synced across devices.
- OpenCode bridge uses the OpenCode default model unless `OPENCODE_BRIDGE_MODEL` is set and does not stream token-by-token (OpenCode CLI returns the full answer once).
- Direct API streaming requires CORS support from the provider; otherwise the plugin automatically uses non-streaming `requestUrl`.
- Tested on Obsidian 1.16.2 (Windows desktop); the 390px layout is tested in Playwright, but a physical mobile device has not been used for verification.

## Contributing

Issues and pull requests are welcome. See [AGENTS.md](AGENTS.md) for the rules used by AI coding agents and contributors (build/test commands, i18n, security).

## License

MIT — see [LICENSE](LICENSE).
