# AI Notes Assistant for Obsidian

Turn selected text, drafts or **screenshots** into **checklists, Obsidian Tasks, ideas, summaries, tables, SOPs, decision records, letters** or custom-formatted notes, preview the result, and append it to **any note you choose**. It also adds an **AI chat panel** that can answer questions over your notes with clickable sources, **reviews daily notes for a period**, **routes raw text into the right notes**, and **audits a note or procedure** for gaps and broken links.

Works with **any OpenAI-compatible API** (OpenAI, DeepSeek, OpenRouter, Ollama, LM Studio, etc.), **Yandex AI Studio**, **GigaChat** (OAuth), or the optional local **OpenCode bridge** — with ready-made provider presets.

You can also call AI **right inside a note** with model profiles: write `@Deep проанализируй заметку и предложи улучшение` on a line and run **AI: run @-command in note** — the answer replaces the `@`-line (or is inserted below / sent to another note after preview). When *Related notes depth* is enabled, linked notes are added to the context automatically.

![Note builder](docs/screenshots/builder-en.png)
![Chat panel](docs/screenshots/chat-en.png)

- [Русская версия README](README.ru.md)
- License: MIT
- Requires Obsidian **1.13.2+** (tested on 1.16.2); desktop and mobile for direct API mode. The OpenCode bridge is desktop-only and optional.

---

## Features

### Note builder
- Entry points: ribbon icon, command palette, or right-click on selected text → **AI: process selection…**. When opened from a selection, the source note link is passed to the prompt for backlinks.
- Formats: **Checklist**, **Tasks (Obsidian Tasks)** (`- [ ]` items with `📅` due dates, priority emojis, `[owner:: Name]`, `#tags` and a `[[source note]]` backlink), **Ideas**, **Summary**, **Table**, **SOP / Procedure**, **Decision record**, **Letter / message**, or **Custom instruction** (plus an optional extra instruction for presets).
- **Screenshots and photos**: attach a PNG/JPEG/WebP/GIF image (up to 5 MB) with the attach button, file picker or clipboard paste (`Ctrl+V`) — the model receives it as an `image_url` part together with the text/format instruction.
- Built-in **prompt template library** (Meeting notes, Risks & questions, Action plan, Ideas & options, Quick summary) that fills the format and instruction in one click.
- Preview modal: the result is **rendered as Markdown by default** (like in the note) with an **Edit / Preview** toggle for raw Markdown editing, **Regenerate**, and **Back** returning to the form with your source text and format preserved.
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
- **Search scope**: the scope field below the context selector limits *Search notes* to `folder/` (folder and subfolders), `#tag` (inline or frontmatter tags, including subtags) or `@Note` / `[[Note]]` (one note; basename or path). It filters candidates before lexical ranking and semantic re-ranking.
- **Images in chat**: attach a screenshot/photo via the paperclip button or paste it into the input; the image is sent only with that request and is not saved to `data.json` (the history keeps an `[image]` marker).
- **Strict local mode**: a Privacy toggle that allows requests only to `localhost`, `127.0.0.1` and `::1`; external URLs are blocked before any network call and the chat shows a "Local mode" badge.
- Full UI and prompts are available in **Russian and English** (automatic by Obsidian language or a manual override in settings).
- Responsive modal and chat layouts for narrow/mobile viewports (tested at 390px in Playwright).

### More workflows (1.2)
- **Inline `@Alias` commands right in a note**: write a line like `@Deep проанализируй заметку и предложи улучшение`, then run **AI: run @-command in note** (assign a hotkey such as `Ctrl+Shift+Enter`) or use the editor context menu **AI: run @Deep in note**. `@Deep` resolves to a **model profile** (Settings → Inline AI commands → Model profiles: alias, provider, Base URL, model, API key secret). Starter profiles: `@Deep`, `@GPT`, `@Giga`, `@Yandex`, `@Local`, `@OpenCode`; create your own with any alias/model. Typing `@` at the start of a line suggests profile aliases. Context is the selected text, or the whole note without the `@`-line; linked notes are added according to **Related notes depth**. The preview offers **Replace @-line** (default), **Insert below line**, **To another note…** and **Regenerate**; nothing changes in the note until you press a button.
- **Related notes depth** (Settings → Chat → Related notes depth, 0–3): how many wiki-link levels to follow from the current note or from notes found by search. The linked notes (up to 6, excerpts within the context limit) are added to chat context and `@`-command context; 0 turns this off.
- **Period review from daily notes** — command **AI: period review from daily notes…**: choose This week / Last week / Last 7 days / Last 30 days / This month, optionally restrict to a daily-notes folder; notes are found by the date in the file name (`YYYY-MM-DD` or `DD.MM.YYYY`), and the AI builds a structured review (Brief, Done, In progress, Decisions, Risks, Next steps) that you can edit, regenerate and append with the **Period review** heading.
- **Inbox routing** — command **AI: route text to notes…**: paste raw text; the plugin retrieves up to 6 relevant existing notes, asks the model for a strict JSON plan of notes to append to and/or new notes to create, validates it locally (existing targets must be candidates; new note paths are sanitized; duplicates and empty blocks are dropped) and shows a review dialog with checkboxes and editable blocks. Nothing is changed until you press **Apply selected**.
- **Note audit** — command / editor context menu **AI: audit note…**: checks the active note or procedure for contradictions, duplicates, gaps (purpose, scope, steps, owners, deadlines, acceptance criteria, safety) and risks with quotes and concrete fixes; broken `[[wiki links]]` are detected locally and reported to the model. The report can be appended with the **Note audit** heading.
- **Provider presets and model picker** — Settings → Provider: OpenAI, DeepSeek, OpenRouter, Yandex AI Studio (YandexGPT), GigaChat (Sber), Ollama, LM Studio, OpenCode bridge or custom. The **Choose model…** button loads `GET {Base URL}/models` and lets you pick a model from the list.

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
| **Provider** | Quick presets: OpenAI, DeepSeek, OpenRouter, Yandex AI Studio (YandexGPT), GigaChat (Sber), Ollama, LM Studio, OpenCode bridge, or custom. Fills Base URL, model and embeddings model; fields stay editable |
| **API Base URL** | Full URL up to `/v1`, e.g. `https://api.openai.com/v1`, `https://openrouter.ai/api/v1`, `https://api.deepseek.com/v1`, `https://llm.api.cloud.yandex.net/v1` (Yandex AI Studio), `https://gigachat.devices.sberbank.ru/api/v1` (GigaChat), `http://localhost:11434/v1` (Ollama), `http://localhost:1234/v1` (LM Studio), or `http://127.0.0.1:8765/v1` (OpenCode bridge) |
| **API key** | Stored in **Obsidian SecretStorage** via the secret picker: choose an existing secret or create one (e.g. `AI Notes Assistant`). Leave empty for local servers / the bridge. For GigaChat paste the **authorization key** (Base64 `client_id:client_secret`) — the plugin exchanges it for an access token itself |
| **Model** | e.g. `gpt-4o-mini`, `openai/gpt-4o-mini`, `deepseek-chat`, `qwen2.5`, `GigaChat`, `gpt://<folder_id>/yandexgpt-lite/latest`. Ignored by the OpenCode bridge (uses OpenCode's default model) |
| **Model from API** | **Choose model…** loads `GET {Base URL}/models` and opens a searchable model list |
| **Interface language** | Auto / Русский / English |
| **Temperature / Send temperature / Max tokens / Timeout** | Request options. Disable *Send temperature* for reasoning models that reject the parameter |
| **Context limit (characters)** | Maximum characters of notes sent with a chat question (default 16000) |
| **Related notes depth** | 0–3: how many wiki-link levels to follow from the current or found notes; linked notes (up to 6) are added to chat and `@`-command context. 0 — off, 1 — direct links (default) |
| **Save chat history** | Persist sessions and the last 40 messages per session in the plugin `data.json` |
| **Semantic search (embeddings)** | Optional: re-rank retrieved notes via `{Base URL}/embeddings` (off by default; see Network & privacy) |
| **Embeddings model** | e.g. `text-embedding-3-small` (OpenAI), `nomic-embed-text` (Ollama), `bge-m3` |
| **Chat export folder** | Folder for Markdown notes created by chat export (default `AI Chats`; empty — vault root) |
| **Dated heading / Heading template** | Formatting of the block appended to notes |
| **Model profiles** (Inline AI commands) | Manage profiles for `@Alias` commands in notes: alias, provider preset, Base URL, model and API key secret (SecretStorage). Starter profiles: `@Deep`, `@GPT`, `@Giga`, `@Yandex`, `@Local`, `@OpenCode` |
| **Strict local mode** (Privacy) | Allow requests only to `localhost` / `127.0.0.1` / `::1`; external URLs are blocked before sending |
| **Test connection** | Calls `GET {Base URL}/models` and reports the result |

> Upgrading from an older build that stored `apiKey` in `data.json`? On first load it is migrated to SecretStorage (secret id `ai-notes-assistant-api-key`) and removed from `data.json`; if you already use a SecretStorage secret, select it in settings.

Provider notes:
- **DeepSeek**: `https://api.deepseek.com/v1`, model `deepseek-chat`.
- **OpenRouter**: `https://openrouter.ai/api/v1`, model like `openai/gpt-4o-mini`.
- **Yandex AI Studio**: `https://llm.api.cloud.yandex.net/v1`, model like `gpt://<folder_id>/yandexgpt-lite/latest`; replace `<folder_id>` with your folder ID and use your Yandex Cloud API key/IAM token as the API key.
- **GigaChat**: select the GigaChat preset, set model `GigaChat` (or `GigaChat-Pro` / `GigaChat-Max`) and paste the authorization key from your Sber account. The plugin obtains and caches the OAuth access token itself. Semantic search (embeddings) is not used with GigaChat.
- **Ollama / LM Studio**: include `/v1` in the base URL; API key can be empty. The **Choose model…** button lists locally available models.
- **OpenAI reasoning models**: turn off *Send temperature* if the API returns an unsupported-parameter error.

---

## Usage

### Note builder
1. Select text in a note and use the context menu **AI: process selection…**, or click the ✨ ribbon icon / command **Add to notes with AI…**. You can also paste any text, or attach a screenshot/photo (attach button or `Ctrl+V`).
2. Choose a template or format, edit the source text, optionally add an instruction. `Ctrl+Enter` (macOS: `Cmd+Enter`) generates.
3. Review the rendered Markdown result (click **Edit** to change the raw Markdown, then **Preview** to render it again; use **Regenerate** for another variant; **Back** returns to the form with your text, format and image preserved), click **Choose note…**, search or type a new name, then **Add to note**.
4. The block is appended to the end of the note. A notice confirms the target note name.

### Period review
1. Run command **AI: period review from daily notes…**.
2. Pick a period (This week, Last week, Last 7 days, Last 30 days, This month), optionally a folder with daily notes (empty — whole vault) and extra preferences.
3. The plugin collects daily notes whose file name contains a date (`YYYY-MM-DD` or `DD.MM.YYYY`) within the period, sends them as context and shows an editable review. Choose the target note (existing or new) and append it.

### Inbox routing
1. Run command **AI: route text to notes…** and paste raw text (a remark, task, chat excerpt, meeting note).
2. The plugin finds up to 6 relevant existing notes, asks the model for a JSON plan: `append` blocks to existing notes and/or `create` new notes.
3. Review the plan: each item has a checkbox, target path, short reason and editable Markdown block. Press **Apply selected** to append blocks (dated heading) and create new notes.

### Note audit
1. Open the note (or procedure) and run **AI: audit current note…** from the command palette or right-click menu **AI: audit note…**.
2. Optionally add a focus (e.g. "check receiving steps and acceptance criteria").
3. The plugin checks `[[wiki links]]` locally for missing targets, then the model reports critical issues, gaps/risks, minor fixes and what works well, with quotes and concrete fixes. You can append the report to a note with the **Note audit** heading.

### Inline @-commands in notes
1. Make sure the alias profile exists and has its API key secret selected (Settings → **Model profiles**; for `@Local`/`@OpenCode` no key is needed). Starter profiles use DeepSeek, OpenAI, GigaChat, Yandex AI Studio, Ollama and the OpenCode bridge — set the secret for each provider you plan to call.
2. In a note, write a line starting with the alias and the instruction:
   ```
   @Deep проанализируй заметку и предложи улучшение
   ```
   Typing `@` at the start of a line suggests available aliases.
3. Put the cursor on that line (or select text to use as context) and run **AI: run @-command in note** from the command palette (assign a hotkey once in Settings → Hotkeys) or right-click → **AI: run @Deep in note**.
4. In the preview, edit the answer if needed and press **Replace @-line** (default, replaces the whole command line), **Insert below line** (keeps the `@`-line), **To another note…** or **Regenerate**.
5. Context rules: if text is selected, the selection is used; otherwise the whole note without the `@`-command line. Related notes are added when *Related notes depth* > 0.

### Chat
- Open the chat via the 💬 ribbon icon or command **Open AI notes chat**.
- Pick a context mode at the top; the hint line shows what will be sent (current note name, selection length, number of notes, etc.). In **Search notes** mode use the scope field: `folder/` for a folder, `#tag` for a tag, `@Note` or `[[Note]]` for a single note; leave empty for the whole vault.
- Use the session selector to switch conversations; **+** creates a new chat, **trash** deletes the current one after confirmation, **download** exports the active chat to a Markdown note.
- The template selector above the input fills the composer with a ready instruction. The paperclip button attaches an image; you can also paste an image into the input. Attached images are sent with the next request only.
- `Enter` sends; `Shift+Enter` inserts a new line; while an answer is streaming the button becomes **Stop**.
- Under each assistant answer: **Sources** (clickable links), **Copy**, **To note** (append answer to a chosen note) and **Regenerate** for the last answer.
- **New chat** starts a new session without deleting old ones; **Delete** removes the current session after confirmation.

---

## Network & privacy

This section is a mandatory disclosure of network access and data handling.

**What stays local**
- Note indexing and search (MiniSearch + Snowball stemmers) run entirely inside Obsidian; search queries and note contents are not sent anywhere for indexing.
- Settings, model profiles (only the alias, provider, Base URL, model and the **name** of the SecretStorage secret — never the key itself), optional chat sessions (up to 20 sessions with up to 40 messages each in `.obsidian/plugins/ai-notes-assistant/data.json` when *Save chat history* is enabled; error messages are not saved), search index cache (in memory), embeddings cache (in memory only), and related-note traversal (linked notes are read locally and only excerpts within the context limit are sent).
- The API key is read from Obsidian SecretStorage and never written to notes, logs, or `data.json`.

**What is sent to the configured API endpoint**
- When generating a note: the source text, the selected format/instruction, the current date, the source note link (when opened from a selection), and the model parameters.
- **When an image is attached** (builder or chat): the image itself as a `data:image/...;base64,...` data URL in an `image_url` content part of that request. Images are never saved to `data.json`, notes or logs; they stay in memory for the current dialog/regeneration and are dropped afterwards (chat history keeps only an `[image]` text marker).
- When using chat: your question, up to 20 recent non-error messages (trimmed to a character budget), and the context selected by the context mode — the current note text, selected fragment, or excerpts of up to 5 relevant notes from the vault (all truncated to the *Context limit*). In **Search notes** mode with a scope, only notes matching the scope are searched and can enter the context.
- **Period review**: the selected period and the contents of daily notes within it (truncated to the context limit) are sent to build the review.
- **Inbox routing**: the source text and short excerpts (up to ~400 characters each) of up to 6 candidate existing notes found by the local search are sent to obtain the routing JSON plan.
- **Note audit**: the active note text and a local list of broken `[[wiki links]]` are sent to obtain the audit report.
- **Model picker / Test connection**: `GET {Base URL}/models` is requested only when you press the button.
- **When a note/selection or found notes are used in chat with Related notes depth > 0**: up to 6 notes reached via `[[wiki links]]` up to the configured depth (excerpts truncated to the context limit) are added to the context sent to the same configured API.
- **Inline `@Alias` command**: the instruction from the `@`-line, the note name/path, the current date, the selected text or the note content without the `@`-line, and (when Related notes depth > 0) excerpts of up to 6 linked notes are sent to the **profile's** Base URL/model with the profile's API key secret (which may differ from the main plugin endpoint). The `@`-line is excluded from the context; nothing is changed in the note until you press **Replace @-line**, **Insert below line** or **To another note…**.
- **When Semantic search (embeddings) is enabled** (off by default): your question and excerpts (up to ~1600 characters each) of up to 12 candidate notes returned by the lexical search are sent to `{Base URL}/embeddings` for the configured embeddings model; the resulting vectors are cached in memory for the current session. If the embeddings request fails, the plugin silently falls back to lexical ranking. Embeddings are not requested for GigaChat (semantic search falls back to lexical).
- The API key (if configured) is sent only in the `Authorization: Bearer …` header to that endpoint.
- **GigaChat OAuth**: when the provider is GigaChat, the authorization key stored in SecretStorage is sent as `Authorization: Basic …` only to `https://ngw.devices.sberbank.ru:9443/api/v2/oauth` (scope `GIGACHAT_API_PERS`). The returned `access_token` is cached in memory until its expiry and sent as `Authorization: Bearer …` to the configured GigaChat API base URL.
- **Strict local mode**: when enabled in Settings → Privacy, all of the above requests (chat, generation, embeddings, models, GigaChat OAuth) are allowed only to `localhost`, `127.0.0.1` or `::1`; any external URL is rejected locally before a network call.
- The plugin makes no other network requests: no analytics, telemetry, ads, remote code loading, fonts, or update checks.

**Third-party services**
- Requests go to the API Base URL you configure (OpenAI, DeepSeek, OpenRouter, Yandex AI Studio, GigaChat, or a local Ollama/LM Studio server). Those providers process the data under their own privacy policies.
- Inbox routing, period review and note audit use the same configured endpoint; nothing is changed in your notes until you confirm in the review/result dialog.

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
- Generated content is shown in an editable preview before insertion; notes are never modified without pressing **Add to note** or **Apply selected**.
- Inbox routing accepts `append` only to existing notes offered as candidates; new note names go through the same sanitization (path traversal `.`/`..`, hidden dot segments, invalid filename characters, Windows reserved names like `CON`), duplicate targets and empty blocks are dropped, and the plan is applied only after you confirm it.
- Attached images stay in memory only; they are not written to `data.json`, notes or logs and are sent only with the request they were attached to.
- Model profiles store only the name of a SecretStorage secret (`apiKeySecret`), never the API key; selecting a secret is done through Obsidian SecretStorage. Strict local mode also covers profile requests (including GigaChat OAuth).
- Strict local mode provides a hard client-side guard against accidental external requests (chat, generation, models, embeddings, GigaChat OAuth, `@`-commands).
- New note names are sanitized (path traversal `.`/`..`, hidden dot segments, invalid filename characters, Windows reserved names like `CON`).
- The chat renders assistant output with Obsidian's `MarkdownRenderer`; only the assistant output and source links go through Markdown rendering, user input is inserted as plain text.
- The plugin bundles no remote code and uses no `eval`/`innerHTML`.
- The OpenCode bridge runs OpenCode with a tools-denied agent by default and rejects cross-origin browser requests.

---

## Development

```bash
npm ci
npm run typecheck   # tsc --noEmit (src + tests)
npm run lint        # eslint-plugin-obsidianmd
npm test            # Vitest: 109 unit tests
npm run test:e2e    # Playwright: 11 E2E scenarios (builds harness + mock server automatically)
npm run build       # typecheck + minified main.js (esbuild)
npm run package     # dist/ai-notes-assistant/, dist/opencode-bridge/, ZIP
```

Playwright uses the installed Edge/Chrome when `PLAYWRIGHT_CHANNEL=msedge` (or `chrome`) is set; otherwise run `npx playwright install chromium` once.

Project layout:

```
src/
  main.ts          plugin lifecycle, commands, settings migration, sessions, chat export, note creation
  ai.ts            OpenAI-compatible + GigaChat client: requestUrl + fetch SSE streaming, timeouts, cancellation, local-only guard, model list
  providers.ts     provider presets (OpenAI, DeepSeek, OpenRouter, Yandex, GigaChat, Ollama, LM Studio, OpenCode, custom)
  profiles.ts      model profiles for @-commands: defaults, normalization, alias lookup/suggestions, validation
  inline.ts        @-line parser, context extraction (selection/note), line replace/insert helpers, inline prompt
  inlineRunModal.ts inline @-command running modal (progress, cancel, retry)
  inlineSuggest.ts EditorSuggest autocomplete for @aliases
  profileModal.ts  profile manager and profile editor modals (SecretStorage picker)
  retrieval.ts     MiniSearch + Snowball index, optional semantic re-rank, scoped chat context builder, related-notes traversal by wiki links
  embeddings.ts    OpenAI-compatible /embeddings client + cosine similarity
  scope.ts         chat search scope parser/resolver (folder/, #tag, @note)
  review.ts        period resolution, daily-note date parsing/collection, review prompt
  audit.ts         local wiki-link check and audit prompt
  route.ts         inbox routing prompt and strict JSON plan parser/validator
  image.ts         image validation/reading (data URL) and clipboard image helper
  modals.ts        note builder (templates, formats, image), result (regenerate), note picker
  reviewModal.ts   period review modal
  auditModal.ts    note audit modal
  routeModal.ts    inbox routing input and review/apply modals
  chatView.ts      sidebar chat: streaming, stop, sessions, export, to-note, regenerate, scope, image, local badge
  chatSessions.ts  session model, normalization, trimming, Markdown export
  templates.ts     localized prompt template library
  insert.ts        append block via Editor API (active note) or Vault.process
  settings.ts      declarative settings tab (provider presets, model picker, SecretStorage, privacy, chat, formatting)
  i18n.ts          RU/EN dictionaries and locale detection
  types.ts         settings, formats, chat types
  utils.ts         pure helpers: append, sanitize note names, wiki links, date formatting
tests/             109 Vitest unit tests (mock Obsidian API)
tests/e2e/         Playwright harness, mock Obsidian API, mock SSE/embeddings server, 11 specs
scripts/           package.mjs, opencode-openai-bridge.mjs, start-bridge.cmd (shipped);
                   dev/ contains CDP E2E scripts for a live Obsidian window and mock server
docs/screenshots   README images
.github/           CI (lint + unit + Playwright E2E) and release workflows
```

## Known limitations

- Search is lexical (full-text + Snowball stemming); semantic search is an optional embedding **re-ranking of the top lexical candidates**, not a full vector database (notes with no lexical overlap at all are not discovered semantically). GigaChat does not provide embeddings here, so semantic search falls back to lexical for it.
- Period review finds daily notes by a date in the file name (`YYYY-MM-DD` or `DD.MM.YYYY`); notes without a date in the name are not included.
- Inline `@`-commands run via the command **AI: run @-command in note** (assign a hotkey) or the editor context menu; they do not auto-run on Enter. Aliases are resolved from model profiles; linked notes are followed up to 3 levels and at most 6 related notes.
- Vision input requires a model that supports images (e.g. GPT-4o, GPT-4.1, Claude, Gemini, Qwen-VL, LLaVA); text-only models may return an error or ignore the image.
- Chat history keeps up to 20 sessions with 40 messages each; it is not synced across devices and does not store attached images.
- OpenCode bridge uses the OpenCode default model unless `OPENCODE_BRIDGE_MODEL` is set and does not stream token-by-token (OpenCode CLI returns the full answer once).
- Direct API streaming requires CORS support from the provider; otherwise the plugin automatically uses non-streaming `requestUrl`.
- Tested on Obsidian 1.16.2 (Windows desktop); the 390px layout is tested in Playwright, but a physical mobile device has not been used for verification.

## Contributing

Issues and pull requests are welcome. See [AGENTS.md](AGENTS.md) for the rules used by AI coding agents and contributors (build/test commands, i18n, security).

## License

MIT — see [LICENSE](LICENSE).
