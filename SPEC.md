# Specification: Personal Integrated Security Vault (Cloudflare Pages + D1)

## 0. AI Agent Autonomous Execution Rules (Highest Priority)
Upon reading this `SPEC.md`, you MUST autonomously complete project initialization, code implementation, design system setup, security configuration, D1 database provisioning, build verification, production deployment, and live endpoint testing **without pausing to ask the user for confirmation**.

1. **Load Environment Variables (`.env`):**
   - At the start of execution, load the root `.env` file (`set -a && source <(tr -d '\r' < .env) && set +a`).
   - If optional variables are empty or undefined in `.env`, apply the following defaults:
     - `APP_TITLE`: `"API Vault"`
     - `PAGES_PROJECT_NAME`: `"my-api-vault"`
     - `D1_DATABASE_NAME`: `"my-api-vault-db"`
     - `CUSTOM_DOMAIN`: `""` (If empty, skip custom domain binding and use the default `*.pages.dev` URL)
2. **Security & Git Initialization:**
   - Create `.gitignore` in the project root first to ensure `.env`, `.env.*` (except `!.env.sample`), `.dev.vars`, `.dev.vars.*`, `node_modules/`, `dist/`, and `.wrangler/` are never exposed or committed.
   - Ensure `.env.sample` documents how to retrieve the Cloudflare Account ID and required API Token permissions (`Account: D1 Edit`, `Account: Cloudflare Pages Edit`, `Account: Account Settings Read`, plus `Zone: Zone Read` and `Zone: DNS Edit` when using a custom domain).
3. **Full Automated Deployment & Verification:**
   - Using `wrangler` CLI, execute D1 database creation, remote schema execution (`--remote`), frontend build (`npm run build`), Cloudflare Pages project creation and initial deployment, `JWT_SECRET` registration, and redeployment in sequence.
   - After deployment, verify the live `/api/vault/status` endpoint via `curl` (`200 OK` JSON response) and output a final summary report with the live URLs and resource bindings.

---

## 1. Project Overview
- **Goal:** Build a personal integrated security vault web application that encrypts multi-account API keys, OAuth credentials, S3/R2 endpoints, **server SSH keys, SSL certificates (`.pem`, `.crt`), and connection/execution snippets (including secrets)** client-side (**Zero-Knowledge**) before storing them in Cloudflare D1, featuring 0ms real-time search, one-click copy, and key file downloads.

---

## 2. Tech Stack & Design System (Unslop + Graphite Light/Dark Dual Theme)

### 2.1 Tech Stack
- **Frontend:** Vite + React + TypeScript + Tailwind CSS + Lucide Icons
- **Backend (API):** Cloudflare Pages Functions (`functions/api/[[route]].ts`) + **Hono**
- **Database:** Cloudflare **D1** (SQLite)
- **Security:** Browser-native **Web Crypto API** (`PBKDF2` + `HKDF` + `AES-256-GCM`) — zero third-party crypto libraries

### 2.2 Light / Dark Dual Theme Switching
- **Theme Toggle Placement:**
  1. **Lock / Setup Screen (`LockScreen`):** Place a `Sun / Moon` toggle button next to the status badge in the header so users can switch themes before unlocking.
  2. **Main Workspace (`SearchBar`):** Place a `Sun / Moon` toggle button in the top bar next to the view mode switcher.
- **Persistence & Anti-FOUC:**
  - Persist the selected theme in `localStorage('vault-theme')`, defaulting to `'dark'` when unset.
  - Include a small inline script in `index.html` `<head>` to apply the `dark` or `light` class to `<html>` before first paint to prevent flash of unstyled content.
- **Implementation (`CSS Variables + Tailwind`):**
  - Configure `darkMode: 'class'` in `tailwind.config.js` with CSS-variable-backed `vault.*` color tokens, switching variable values between `:root` (Light) and `html.dark` (Dark) in `src/index.css`.

### 2.3 Unslop Precision UI Design Guidelines (Mandatory)
Follow [unslop](https://github.com/heydamir/unslop) (by Damir Sokolovsky) principles to eliminate generic AI-generated visual clichés ("AI Slop") and craft a restrained, high-density hardware-security-console developer tool.

1. **Forbidden Anti-Patterns:**
   - **Never use** cross-hue gradients (`bg-gradient-to-r from-indigo-500 to-purple-600`, `from-sky-500 to-indigo-500`, etc.), gradient text, colored glows/shadows (`shadow-sky-*`, `shadow-indigo-*`), radial background washes (`radial-gradient`), or `backdrop-blur` glass cards.
   - **Never use** decorative `Sparkles` icons, infinite `animate-pulse` / `animate-ping` loops, `transition-all` catch-alls, `uppercase tracking-wider` micro-labels, sub-12px text, exclamation marks (`!`), choppy single-word periods, or verbose `"..."` placeholders.
2. **Graphite Dual Color Palette (CSS Variable `--v-*` 1px Hairline Hierarchy):**
   - **Dark Theme (`html.dark`):**
     - Sidebar / code blocks: `#0f0f10` / App canvas: `#141415` / Cards & modals: `#19191b` / Active rows & inputs: `#232325`
     - Borders: `1px solid rgba(237, 237, 237, 0.08)` (`0.14` on hover)
     - Text: Primary `#ededed`, Secondary `#a1a1a6`, Muted/Icons `#85858b`
     - Primary button: `#ededed` background + `#141415` text / Single accent: `#38bdf8` / Semantic: Success `#4cc38a`, Danger/Expiring `#e5484d`
     - Depth: Surface steps and 1px hairlines with subtle top highlight (`inset 0 1px 0 rgba(255,255,255,0.08)`) instead of heavy drop shadows.
   - **Light Theme (`:root`):**
     - Sidebar / raised surfaces / code blocks: `#f4f4f5` / App canvas: `#fafafa` / Cards & modals: `#ffffff`
     - Borders: `1px solid rgba(23, 23, 23, 0.08)` (`0.16` on hover)
     - Text: Primary `#171717`, Secondary `#525252`, Muted/Icons `#737373`
     - Primary button: `#171717` background + `#fafafa` text / Single accent: `#0284c7` (>= 4.5:1 contrast) / Semantic: Success `#16a34a`, Danger/Expiring `#dc2626`
     - Depth: Cards `0 1px 2px rgba(0,0,0,0.05)`, modals & toasts `0 8px 24px rgba(0,0,0,0.06)`.
3. **Spacing, Nested Radius, Typography & Icons:**
   - **4px Grid:** Align all padding, gaps, and fixed heights (`h-7`, `h-8`, `h-9`, `h-10`, `h-14`, `h-16`) to multiples of 4px; standardize sidebar navigation rows to `32px` (`h-8`).
   - **Nested Radius:** Panels/modals `16px` (`rounded-2xl`) → Cards `12px` (`rounded-xl`) → Controls/fields `8px` (`rounded-lg`) → Inner code blocks/tags/keycaps `4px` (`rounded`).
   - **Typography:** Body in `IBM Plex Sans` + `Pretendard` (weights `400`–`500`, avoid `font-bold`); keys, tokens, URLs, snippets, shortcut keycaps (`/`, `⌘K`), and counters in `JetBrains Mono` with `tabular-nums`.
   - **Icons:** Single Lucide icon set, `16px` (`h-4 w-4`), stroke `1.5`, fixed-width alignment boxes, colored via `--v-muted` / `--v-secondary`.
   - **Motion:** Single easing curve `cubic-bezier(0.22, 1, 0.36, 1)`, explicit property transitions (`transition-colors duration-150`, `active:scale-[0.98]`), max 8px entrance translation.
   - **Browser Title & Favicon:** Apply `APP_TITLE` and a matte graphite monochrome padlock SVG favicon.

---

## 3. Security & Authentication Architecture (Zero-Knowledge Hybrid)
1. **Master Password Dual-Key Derivation:**
   - Derive a `MasterKey` in the browser from the user's Master Password using `PBKDF2 (SHA-256, 100,000 iterations, random 16-byte salt)`.
   - Split `MasterKey` via `HKDF` into two independent keys:
     - **`AuthKey` (Authentication):** Sent to `/api/vault/setup` and `/api/vault/unlock` to verify against the stored hash and issue an `HttpOnly; Secure; SameSite=Strict` JWT session cookie (conditionally apply `Secure` based on request protocol so local HTTP dev works seamlessly).
     - **`EncryptionKey` (Encryption/Decryption):** Held strictly in browser memory (React State/Context) as a non-extractable `CryptoKey` and **never transmitted to the server**.
   - To avoid TypeScript strict `BufferSource` type errors with Web Crypto APIs, ensure Base64 decoding utilities (`fromBase64`) return `Uint8Array<ArrayBuffer>` backed by `new ArrayBuffer(...)`.
2. **In-Memory Decryption Cache on Unlock:**
   - Immediately upon unlock, fetch all encrypted credentials and decrypt them into browser memory. This enables **0ms instant live search** across all fields, certificates, snippets, and memos without server round-trips.
3. **Auto-Lock:**
   - Wipe `EncryptionKey` and the decrypted cache from memory after 15 minutes of inactivity or on page reload, returning to the lock screen. Display a live status dot and countdown timer (`tabular-nums`) in the sidebar header.

---

## 4. D1 Database Schema (`schema.sql`)

```sql
-- Master vault authentication and verification canary (single row)
CREATE TABLE IF NOT EXISTS vault_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  salt TEXT NOT NULL,
  auth_key_hash TEXT NOT NULL,
  canary_cipher TEXT NOT NULL,
  canary_iv TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Unified credentials, SSH keys, and SSL certificates table
CREATE TABLE IF NOT EXISTS credentials (
  id TEXT PRIMARY KEY,
  service_name TEXT NOT NULL,            -- e.g., Cloudflare, Google Cloud, OpenAI, AWS, Production Server
  service_url TEXT,                      -- e.g., https://dash.cloudflare.com (optional console link)
  category TEXT NOT NULL DEFAULT 'Etc',  -- e.g., AI, Cloud, Server/SSH, Trading, Automation, Etc
  account_label TEXT NOT NULL DEFAULT 'default', -- e.g., main@example.com, ubuntu@10.0.0.1, Prod Account
  title TEXT NOT NULL,                   -- e.g., R2 Storage Key, Main SSH Key, Nginx SSL Cert
  encrypted_payload TEXT NOT NULL,       -- AES-256-GCM ciphertext
  iv TEXT NOT NULL,                      -- 12-byte GCM IV (Base64)
  expires_at TEXT,                       -- YYYY-MM-DD (for SSL certs & expiring tokens, nullable)
  is_favorite INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_credentials_service ON credentials(service_name);
CREATE INDEX IF NOT EXISTS idx_credentials_account ON credentials(account_label);
CREATE INDEX IF NOT EXISTS idx_credentials_category ON credentials(category);
CREATE INDEX IF NOT EXISTS idx_credentials_expires ON credentials(expires_at);
```

### Decrypted `encrypted_payload` JSON Structure
```json
{
  "fields": [
    { "id": "f1", "label": "API Key", "value": "sk-...", "isSecret": true, "isMultiline": false },
    { "id": "f2", "label": "Private Key (id_ed25519)", "value": "-----BEGIN OPENSSH PRIVATE KEY-----\n...\n-----END OPENSSH PRIVATE KEY-----", "isSecret": true, "isMultiline": true }
  ],
  "snippet": "curl -H \"Authorization: Bearer sk-...\" https://api.example.com/v1/models",
  "snippetIsSecret": true,
  "memo": "Production API call snippet"
}
```
> Backward compatibility: If an existing payload omits `snippetIsSecret`, default to `true` (masked) for security.

---

## 5. Core Features & UI/UX Requirements

### 5.1 Service / Server Grouping + Multi-Account & Multi-Key Hierarchy
- **Left Sidebar (`264px`):**
  - Branding header: `APP_TITLE`, auto-lock countdown (`15:00`), and manual Lock button.
  - Smart filters: `All Items` / `Favorites` / `Expiring Soon (D-30)`.
  - **Service & Server Index:** Auto-grouped list of `service_name` entries with item count badges (`tabular-nums`). Clicking filters the workspace to that service/server.
  - **Category Filters:** `AI`, `Cloud`, `Server/SSH`, `Trading`, `Automation`, `Etc`.
- **Workspace View Switcher:**
  1. **Grouped View (Default):** Groups credentials by `service_name` header (with console link and **`Add key to this service`** quick button) and nests subgroups by `account_label`.
  2. **Compact List View:** High-density tabular list view with clear header, hover, and keyboard focus states.

### 5.2 One-Click Smart Copy, Snippet Secret Masking & File Downloads
- **Per-Field One-Click Copy:**
  - Display `[Reveal/Hide]` (for secret fields) and `[Copy]` buttons next to every field.
  - Clicking `[Copy]` on a masked field (`isSecret: true`) **immediately copies the plaintext value** without requiring the user to reveal it first.
  - Show a positive checkmark (`Check`) and `"Copied"` feedback for 1.5 seconds.
- **Snippet Secret Masking:**
  - Because `curl` headers or `ssh` commands often embed API keys or passwords, mask the snippet body (`•••`) by default when `snippetIsSecret !== false`.
  - Provide an eye toggle to inspect the snippet and ensure both the snippet `[Copy]` button and card-level `[Snippet]` quick button copy the unmasked original text.
- **Multiline (SSH Key / SSL Certificate) UX:**
  - Edit `isMultiline: true` fields in a `<textarea>` that preserves exact newlines (`\n`) and indentation. Display a collapsed 2-line preview with line count and expand toggle on cards.
  - Include a **[Save File]** button alongside `[Copy]` to download the value directly as `.pem`, `.key`, `.crt`, or `.pub` (auto-detected from label/header).
- **Card-Level Quick Actions:**
  - **`.env`:** Copy all single-line fields formatted as `UPPER_SNAKE_CASE="value"`.
  - **`Bearer`:** Copy `Bearer <value>` when an `API Key` or `Token` field is present.
  - **`JSON`:** Copy `{ "label": "value" }`.
  - **`Snippet`:** Copy the connection/CLI snippet.

### 5.3 0ms Real-Time Multi-Keyword Search (`/` or `Cmd/Ctrl + K`)
- **Pinned Search Bar:** Filters the decrypted in-memory cache in 0ms on every keystroke; clear instantly via the `X` button or `Esc` key.
- **Multi-Keyword AND Matching:** Splits queries by whitespace and matches across service names, accounts, titles, field labels, **decrypted values/URLs**, snippets, and memos with text highlighting (while keeping masked fields/snippets hidden until explicitly revealed).

### 5.4 Dynamic Field Editor & Quick Presets
- **Add / Edit Modal:**
  - Dynamically add, reorder, or remove fields with `Label`, `Value`, `Secret Masking`, and `Multiline` toggles.
  - Include a **`[Secret]` toggle on the Snippet section** (defaulting to `true` for new entries).
  - **One-Click Field Presets:**
    1. `[Single API Key]` → `API Key`
    2. `[OAuth (ID + Secret)]` → `Client ID`, `Client Secret`
    3. `[Base URL + API Key]` → `Base URL`, `API Key`
    4. `[Cloudflare R2 / S3]` → `Token Value`, `Access Key ID`, `Secret Access Key`, `S3 Endpoint`
    5. `[Header Auth]` → `Header Name`, `Header Value`
    6. `[SSH Keypair]` → `Private Key (Multiline/Secret)`, `Public Key (Multiline)`, `Passphrase (Secret)`
    7. `[SSL Certificate]` → `Certificate / Fullchain (Multiline)`, `Private Key (Multiline/Secret)`

### 5.5 Bulk Markdown (`.md`) Importer & Encrypted Backups
- **Bulk Markdown Import Modal:** Paste existing `.md` notes (`## Service`, `### Account`, `#### Title / - Item` + fenced code blocks) to auto-parse, preview, edit, and batch-encrypt into D1. Auto-detect tokens/keys (`Bearer`, `Authorization`, `sk-`, etc.) inside snippet blocks to set `snippetIsSecret`.
- **Backup & Export:** Download/restore encrypted JSON backups (`api-vault-backup-YYYYMMDD.json`) and export decrypted Markdown (`.md`) for local archiving.

---

## 6. Project Structure & API Specification

```text
├── .env                        # Local environment variables (gitignored)
├── .env.sample                 # Public environment template
├── .gitignore                  # Ignores .env, .env.*, !.env.sample, .dev.vars, node_modules, dist, .wrangler
├── wrangler.toml               # Cloudflare D1 binding (DB) & Pages configuration
├── schema.sql                  # D1 initialization SQL
├── package.json
├── functions/
│   └── api/
│       └── [[route]].ts        # Hono backend API
└── src/
    ├── types.ts                # Shared TypeScript interfaces & categories
    ├── lib/
    │   ├── crypto.ts           # PBKDF2, HKDF, AES-256-GCM utilities
    │   ├── mdParser.ts         # Markdown bulk parser (with snippet secret detection)
    │   └── formatter.ts        # .env / Bearer / JSON / Markdown / key file download utilities
    ├── context/
    │   ├── VaultContext.tsx    # In-memory EncryptionKey, decrypted cache, auto-lock timer
    │   └── ThemeContext.tsx    # Graphite Light / Dark theme state & localStorage sync
    ├── components/
    │   ├── HighlightText.tsx   # Multi-keyword search highlighter
    │   ├── LockScreen.tsx      # Initial setup & unlock screen (with theme toggle)
    │   ├── Sidebar.tsx         # Service/server list, categories, expiration filter, backup/import
    │   ├── SearchBar.tsx       # Pinned real-time search bar + theme toggle + view switcher
    │   ├── ServiceGroup.tsx    # Service/server -> account -> credential card hierarchy
    │   ├── CredentialCard.tsx  # Secret/multiline/snippet masking, Copy/Save file, quick copy actions
    │   ├── CredentialModal.tsx # Dynamic fields + snippet secret toggle + presets modal
    │   └── MdImportModal.tsx   # Bulk Markdown import modal
    └── App.tsx
```

### API Endpoints (`functions/api/[[route]].ts`)
- `GET /api/vault/status` — Returns initialization status (`initialized: boolean`), `salt`, `canary_cipher`, `canary_iv`
- `POST /api/vault/setup` — Sets initial Master Password (`vault_config` row + JWT cookie)
- `POST /api/vault/unlock` — Constant-time verification of `auth_key_hash` and issues JWT session cookie
- `POST /api/vault/lock` — Clears session cookie
- *(All `/api/credentials*` routes below require valid JWT cookie middleware)*
- `GET /api/credentials` — Lists all encrypted credential records
- `POST /api/credentials` — Creates a new credential record
- `POST /api/credentials/bulk` — Batch upserts records (`db.batch` chunks with `ON CONFLICT(id) DO UPDATE`) for Markdown import and backup restore
- `PUT /api/credentials/:id` — Updates a credential record (including partial updates such as favorite toggles)
- `DELETE /api/credentials/:id` — Deletes a credential record

---

## 7. Automated Build & Deployment Workflow

1. **Environment Setup & `.gitignore` / `.env.sample`:**
   - Load `.env` and apply fallback defaults (`APP_TITLE`, `PAGES_PROJECT_NAME`, `D1_DATABASE_NAME`, `CUSTOM_DOMAIN`) via `set -a && source <(tr -d '\r' < .env) && set +a`.
   - Create `.gitignore` and `.env.sample`.
   - Ensure compatible versions between `wrangler` v4 and `@cloudflare/workers-types` (e.g., `^5`) during `npm install`.
   - Run `npx wrangler whoami` to verify Cloudflare authentication and Account ID.
2. **D1 Database Creation & Schema Application:**
   - Run `npx wrangler d1 create "${D1_DATABASE_NAME}"` and write the returned `database_id` into `wrangler.toml` under `[[d1_databases]]` (`binding = "DB"`). *(If a database with that name already exists, look up its ID via `npx wrangler d1 list`)*.
   - Apply production schema: `npx wrangler d1 execute "${D1_DATABASE_NAME}" --remote --file=./schema.sql --yes`.
   - Apply local schema: `npx wrangler d1 execute "${D1_DATABASE_NAME}" --local --file=./schema.sql --yes`.
3. **Application Implementation & Build Verification:**
   - Implement the frontend (`VITE_APP_TITLE` bound to `APP_TITLE`) and Hono Pages Functions adhering to all Unslop, Light/Dark theme, and snippet secret masking requirements.
   - Run `npm run build` (`tsc --noEmit && vite build`) and confirm zero TypeScript or bundling errors.
4. **Pages Project Creation, Initial Deploy, `JWT_SECRET` & Redeploy:**
   - Create Pages project: `npx wrangler pages project create "${PAGES_PROJECT_NAME}" --production-branch=main` (ignore if already exists).
   - **Initial Deploy:** `npx wrangler pages deploy dist --project-name="${PAGES_PROJECT_NAME}"` *(required before `secret put` so the Pages project exists)*.
   - Register secret: `openssl rand -hex 32 | tr -d '\n' | npx wrangler pages secret put JWT_SECRET --project-name="${PAGES_PROJECT_NAME}"`.
   - **Redeploy with Secret:** `npx wrangler pages deploy dist --project-name="${PAGES_PROJECT_NAME}"` to finalize `https://${PAGES_PROJECT_NAME}.pages.dev`.
5. **Conditional Custom Domain Binding (`CUSTOM_DOMAIN`):**
   - Execute only if `CUSTOM_DOMAIN` is non-empty:
     1. If the token has Zone/DNS permissions, ensure a proxied `CNAME` record points `${CUSTOM_DOMAIN}` to `${PAGES_PROJECT_NAME}.pages.dev`.
     2. Bind the custom domain via Cloudflare API:
        ```bash
        if [ -n "${CUSTOM_DOMAIN}" ]; then
          curl -sS -X POST "https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/pages/projects/${PAGES_PROJECT_NAME}/domains" \
            -H "Authorization: Bearer ${CLOUDFLARE_API_TOKEN}" \
            -H "Content-Type: application/json" \
            --data "{\"name\":\"${CUSTOM_DOMAIN}\"}"
        fi
        ```
     3. If `CUSTOM_DOMAIN` is empty or the token lacks DNS permissions, do not fail; report the `*.pages.dev` URL and manual dashboard binding steps in the final summary.
6. **Live Verification:**
   - Run `curl` against `https://${PAGES_PROJECT_NAME}.pages.dev/api/vault/status` (and `https://${CUSTOM_DOMAIN}/api/vault/status` if configured) to verify D1 connectivity and `200 OK` JSON response (`{"initialized":false}`), then print the final report.