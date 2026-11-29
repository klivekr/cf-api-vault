# Specification: Cloudflare Pages + D1 Personal Unified Security Vault (API Key & Secure Notes Vault)

## 0. Autonomous AI Agent Execution Rules (Top Priority)
Upon reading this `SPEC.md`, you must **autonomously complete the entire workflow without asking the user for intermediate confirmation or questions**: project initialization, code generation, design system implementation, security setup, database provisioning, build verification, production deployment, and live validation.

1. **Load Environment Variables (`.env`):**
   - Load `.env` from the project root at the start (`set -a && source <(tr -d '\r' < .env) && set +a`).
   - If optional variables are empty or undefined in `.env`, fall back to these defaults:
     - `APP_TITLE`: `"My Vault"`
     - `PAGES_PROJECT_NAME`: `"my-vault"`
     - `D1_DATABASE_NAME`: `"my-vault-db"`
     - `CUSTOM_DOMAIN`: `""` (if empty, skip custom domain binding and use the default `*.pages.dev` URL)
2. **Security & Git Initialization:**
   - Create `.gitignore` at the project root first so `.env`, `.env.*` (`!.env.sample`, `!.env.sample.ko` exceptions), `.dev.vars`, `.dev.vars.*`, `node_modules/`, `dist/`, and `.wrangler/` are never exposed or committed.
   - Keep `.env.sample` clear with Cloudflare Account ID lookup instructions and required API Token permissions (`Account: D1 Edit`, `Account: Cloudflare Pages Edit`, `Account: Account Settings Read`, plus optional `Zone: Zone Read` and `Zone: DNS Edit` for custom domains).
3. **Full Automated Deployment & Verification:**
   - Using `wrangler` CLI: create the D1 database, apply `schema.sql` (`--remote` and `--local`), build the frontend (`npm run build`), create the Pages project, run the 1st deployment, register `JWT_SECRET`, and run the 2nd deployment.
   - After deployment, verify `curl` against `/api/vault/status` on the live URL (`200 OK` + valid JSON) and report the live URL and deployment summary.

---

## 1. Project Overview
- **Goal:** Build a **Zero-Knowledge** personal security vault deployed on Cloudflare Pages + D1 where users can securely store, search (`0ms` client-side), copy, and download **both developer credentials** (multi-account API keys, OAuth secrets, S3/R2 endpoints, SSH keys, SSL certificates `.pem`/`.crt`, masked connection/run snippets) **and personal secure notes** (encrypted memos, interactive checklists, bookmark links, custom key-value blocks, and code snippets).

---

## 2. Tech Stack, Dual Theme, i18n & Design System (Unslop + Taste-Refined)

### 2.1 Tech Stack
- **Frontend:** Vite + React + TypeScript + Tailwind CSS + Lucide Icons
- **Backend (API):** Cloudflare Pages Functions (`functions/api/[[route]].ts`) + **Hono**
- **Database:** Cloudflare **D1** (SQLite)
- **Security:** Browser-native **Web Crypto API** (`PBKDF2` + `HKDF` + `AES-256-GCM`) — zero third-party crypto dependencies

### 2.2 Light / Dark Dual Theme
- **Theme Toggle Placements:**
  1. **Lock / Setup Screen (`LockScreen`):** Place a `Sun / Moon` toggle button in the top-right header alongside the language switcher so users can switch themes before unlocking.
  2. **Main Workspace (`SearchBar`) & Settings (`SettingsView`):** Place a `Sun / Moon` toggle button in the workspace top bar and inside Settings → General.
- **Persistence & FOUC Prevention:**
  - Persist selection in `localStorage('vault-theme')`, defaulting to `'dark'` when unset.
  - Include a tiny inline `<script>` inside `index.html` `<head>` to apply `dark` or `light` class to `<html>` before first paint.
- **Implementation (`CSS Variables + Tailwind`):**
  - Configure `darkMode: 'class'` and `vault.*` semantic color tokens mapped to `--v-*` CSS variables in `tailwind.config.js` and `src/index.css` (`:root` for Light, `html.dark` for Dark).

### 2.3 7-Language Internationalization (i18n)
- **Supported Languages (exact order, English default):**
  1. `en` — English (**Default**)
  2. `ko` — 한국어 (Korean)
  3. `es` — Español (Spanish)
  4. `de` — Deutsch (German)
  5. `fr` — Français (French)
  6. `ja` — 日本語 (Japanese)
  7. `zh-CN` — 简体中文 (Simplified Chinese)
- **Behavior:**
  - Persist selected language in `localStorage('vault-lang')` and update `document.documentElement.lang`.
  - Expose compact language selector on `LockScreen` (works prior to vault initialization/unlock) and full selector in `SettingsView` → `General`.
  - Keep backend HTTP API error messages in English accompanied by stable `error_code` identifiers so the frontend can translate errors cleanly.

### 2.4 Unslop & Taste-Refined Precision UI Guidelines (Mandatory)
Follow [unslop](https://github.com/heydamir/unslop) principles combined with high-density developer console craft:
1. **Forbidden Patterns:**
   - **Never** use multi-hue gradients (`bg-gradient-to-r from-indigo-500 ...`), gradient text, colored glows/shadows (`shadow-sky-*`, `shadow-indigo-*`), `radial-gradient` background washes, or `backdrop-blur` glass cards.
   - **Never** use decorative `Sparkles` icons, `animate-pulse` / `animate-ping` loops, `transition-all` catch-alls, wide `uppercase tracking-wider` labels, sub-12px tiny labels, or exclamation-heavy / noisy `"..."` placeholders.
2. **Obsidian Slate Dark & Editorial Paper Light Palette (`--v-*` CSS Variables + Subtle Dot-Grid):**
   - **Dark (`html.dark`):** Sidebar `#0b0d11`, Canvas `#0f1218`, Card/Modal `#151922` (with specular inset highlight `rgba(255,255,255,0.05)`), Raised `#1c222e`, Code `#0b0d12`, Border `rgba(226,232,240,0.08)` (hover `0.16`), Text `#f1f5f9` / `#94a3b8` / `#64748b`, Accent `#38bdf8`, Semantic `#34d399` / `#f87171`.
   - **Light (`:root`):** Sidebar `#eef1f5`, Canvas `#f6f8fb`, Card/Modal `#ffffff`, Raised `#f1f4f9`, Border `rgba(15,23,42,0.09)` (hover `0.18`), Text `#0f172a` / `#475569` / `#64748b`, Primary `#0f172a` on `#f8fafc`, Accent `#0284c7` (≥4.5:1 contrast), Semantic `#16a34a` / `#dc2626`.
   - Apply a crisp 1px architectural dot-grid utility (`.vault-dot-grid`) on `LockScreen`.
   - **Light (`:root`):** Sidebar/code `#f4f4f5`, Canvas `#fafafa`, Card/Modal `#ffffff`, Active/Input `#f4f4f5`, Border `rgba(23, 23, 23, 0.08)` (hover `0.16`), Text `#171717` / `#525252` / `#737373`, Primary `#171717` on `#fafafa`, Accent `#0284c7` (≥4.5:1 contrast), Semantic `#16a34a` / `#dc2626`.
3. **Spacing, Nested Radius, Typography & Responsive Mobile Polish:**
   - **4px Grid & Nested Radii:** Panels/Modals `16px` (`rounded-2xl`) → Cards `12px` (`rounded-xl`) → Controls/Inputs `8px` (`rounded-lg`) → Code/Tags/Keycaps `4px` (`rounded`).
   - **Typography:** Body `IBM Plex Sans` + `Pretendard` (weights `400`–`500`, avoid heavy `font-bold`); keys, tokens, URLs, snippets, timestamps, and shortcuts (`/`, `⌘K`) use `JetBrains Mono` + `tabular-nums`.
   - **Mobile Optimization:** Responsive drawer sidebar on `< lg`, compact single-action mobile search/toolbar layout, fullscreen bottom-sheet style editing modals on `< sm`, and a clean card-based list fallback (`md:hidden`) replacing the desktop table (`hidden md:block`).

---

## 3. Security & Zero-Knowledge Hybrid Architecture
1. **Dual Key Derivation from Master Password:**
   - Derive `MasterKey` in the browser using `PBKDF2 (SHA-256, 100,000 iterations, random 16-byte salt)`.
   - Split via `HKDF` into two independent keys:
     - **`AuthKey`:** Sent to `/api/vault/setup`, `/api/vault/unlock`, and `/api/vault/rotate` for constant-time verification and `HttpOnly; SameSite=Strict` JWT cookie issuance (conditionally adding `Secure` over HTTPS).
     - **`EncryptionKey`:** Non-extractable `CryptoKey` (`extractable: false`) stored solely in browser React memory and **never transmitted to the server**.
   - Ensure `fromBase64` returns `Uint8Array<ArrayBuffer>` (backed by `new ArrayBuffer(...)`) for strict TypeScript `BufferSource` compatibility.
2. **In-Memory Decryption Cache:**
   - Upon unlock, fetch all encrypted items once and decrypt them in memory for `0ms` instant client-side search, sorting, and filtering across all fields, notes, checklists, links, tags, and snippets.
3. **Auto-Lock & Integrated Countdown:**
   - Automatically purge `EncryptionKey` and decrypted memory cache after **15 minutes** of inactivity (or page reload).
   - Display the live green status dot and `MM:SS` (`tabular-nums`) countdown **inside the unified sidebar Lock button (`[● 14:59 🔒]`)** so users can see remaining time and lock immediately in one compact control.
4. **30-Second Clipboard Auto-Clear (Optional Toggle):**
   - Configurable in `SettingsView` → `Security` (`localStorage('vault-autoclear-clipboard')`): automatically clears copied secret values from the clipboard after 30 seconds if the copied text is still current.
5. **Master Password Rotation (`POST /api/vault/rotate`):**
   - In `SettingsView` → `Security`, verify the current master password, generate a fresh 16-byte salt, re-encrypt the canary and **all** vault items in the browser with the new `EncryptionKey`, atomically commit via `db.batch()`, and re-issue a fresh JWT cookie.

---

## 4. D1 Database Schema (`schema.sql`)

```sql
-- Vault configuration, synced display title & verification canary (single row)
CREATE TABLE IF NOT EXISTS vault_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  vault_title TEXT NOT NULL DEFAULT 'API Vault',
  salt TEXT NOT NULL,
  auth_key_hash TEXT NOT NULL,
  canary_cipher TEXT NOT NULL,
  canary_iv TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Unified credentials & secure notes table
CREATE TABLE IF NOT EXISTS credentials (
  id TEXT PRIMARY KEY,
  service_name TEXT NOT NULL,                -- Unified group / folder name (e.g., Cloudflare, Production SSH, Personal Notes)
  service_url TEXT,                          -- Optional console/reference URL
  category TEXT NOT NULL DEFAULT 'Credential', -- Retained for D1 compatibility ('Credential' | 'Note')
  account_label TEXT NOT NULL DEFAULT 'default', -- Legacy sub-label (hidden in UI when 'default')
  title TEXT NOT NULL,                       -- Item title
  encrypted_payload TEXT NOT NULL,           -- AES-256-GCM ciphertext
  iv TEXT NOT NULL,                          -- 12-byte GCM IV (Base64)
  expires_at TEXT,                           -- Optional YYYY-MM-DD expiration date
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

### Decrypted `encrypted_payload` JSON Specification
```json
{
  "entryType": "credential",
  "tags": ["production", "r2"],
  "fields": [
    { "id": "f1", "label": "API Key", "value": "sk-...", "isSecret": true, "isMultiline": false },
    { "id": "f2", "label": "Private Key (id_ed25519)", "value": "-----BEGIN OPENSSH PRIVATE KEY-----\n...\n-----END OPENSSH PRIVATE KEY-----", "isSecret": true, "isMultiline": true }
  ],
  "snippet": "curl -H \"Authorization: Bearer sk-...\" https://api.example.com/v1/models",
  "snippetIsSecret": true,
  "memo": "Deployment notes or private memo body",
  "memoIsSecret": false,
  "checklists": [
    { "id": "c1", "text": "Rotate token quarterly", "done": false }
  ],
  "links": [
    { "id": "l1", "label": "API Docs", "url": "https://developers.cloudflare.com" }
  ]
}
```
> Backward compatibility: Treat missing `entryType` as `'credential'`, missing `tags`/`checklists`/`links` as `[]`, missing `snippetIsSecret` as `true` (when `snippet` is non-empty), and missing `memoIsSecret` as `false`.

---

## 5. Core Features & UI/UX Requirements

### 5.1 Unified Navigation, Editable Vault Title & Home Groups Directory
- **Sidebar (`264px`):**
  - **Clickable Branding Header:** `[ShieldCheck icon + vaultTitle]` side-by-side with strong visual hierarchy. Clicking it resets active filters and navigates straight to **Home**.
  - **Custom Vault Title:** Seeded from `APP_TITLE` at build/schema default and editable anytime via `Settings` → `General` (`PUT /api/vault/settings` synced in D1 `vault_config.vault_title` and `document.title`).
  - **Integrated Auto-Lock Button:** Compact `[● 14:59 🔒]` pill below header showing live status dot, countdown (`tabular-nums`), and instant lock action.
  - **Views:** `Home` (default overview), `All items`, `Credentials`, `Secure notes`, `Favorites`, `Expiring (D-30)`.
  - **Groups (`service_name`):** Unifies services, servers, and note folders under one customizable group list with item counts (`tabular-nums`).
  - **Tags (`tags[]`):** Shown conditionally only when at least one tag exists (replaces rigid hardcoded 6-category dropdowns).
  - **Footer:** Single clean `Settings` button leading to the full-page `SettingsView` (instead of cluttering the sidebar bottom with multiple import/export buttons).
- **Home Overview (`HomeOverview.tsx` — Default Landing View):**
  - Designed with asymmetric Bento hierarchy to keep large vaults effortless:
    1. **Asymmetric Bento Summary + Quick Actions:** Left summary card showing Total count + quick action triggers (`New credential`, `New note`, `Import`), paired with a 2×2 tile grid (`Credentials`, `Secure notes`, `Favorites`, `Expiring (D-30)`).
    2. **Groups Directory Grid:** Each group card displays a deterministic tonal monogram badge, group name, credential/note counts, latest `updated_at`, optional console link, and a quick `+` button.
    3. **Pinned Favorites Grid:** Quick access to starred items with visual type badges (`Credential`, `Note`, `Bookmark`).

### 5.2 Group View, Sticky Compact List View, Detail Modal & Sorting
- **Top Workspace Toolbar (`SearchBar.tsx`):**
  - `0ms` real-time multi-keyword search (`/` or `⌘K`, `Esc` / `X` to clear).
  - **Sort Selector** (`Default`, `Recently updated`, `Recently created`, `Name A–Z`, `Expiring soon`), persisted in `localStorage`.
  - **Theme Toggle**, **View Switch** (`Groups` / `List`), and a single primary **`[New item]`** button.
- **Compact Desktop Table (`App.tsx`):**
  - **Sticky `<thead>`** inside a scrollable container (`max-h-[calc(100vh-152px)] overflow-auto`) so column headers stay visible while scrolling long lists.
  - **Single-Line Full Timestamps:** Both `Created` and `Updated` columns display full `YYYY-MM-DD HH:mm` with `whitespace-nowrap` and `tabular-nums` so dates/times never wrap or truncate.
  - **Multi-Field Quick Copy (`+N` Popover):** Rows with multiple non-empty fields show the primary copy chip plus a `+N` trigger opening an inline popover with one-click copy for every field, `.env`, and `Bearer`.
  - **Clickable Row → `ItemDetailModal`:** Clicking any table row opens a full detail modal displaying complete fields, masked/revealable values, interactive checklists, links, memos, snippets, timestamps, and quick `Copy` / `Duplicate` / `Edit` buttons.
  - **Mobile Card List (`md:hidden`):** Clean stacked list cards on screens narrower than `md`.
- **Quick Note Capture Bar:** Shown at the top of the `Secure notes` view for instant one-line note entry directly into a selected or default group.

### 5.3 Unified Item Modal (`CredentialModal.tsx` — No Field Presets)
- **Unified `[New item]` Modal with Tabs:**
  - Create mode tabs: **`Credential`** | **`Secure note`** | **`Import`** (`Markdown (.md)` | `Passwords (.csv)` | `Bookmarks (.html)`).
  - Edit mode tabs: **`Credential`** | **`Secure note`** (allows converting an item's type seamlessly).
- **Removed Hardcoded Field Presets:** Users create dynamic fields freely or use **Duplicate item (`CopyPlus`)** on any existing item card/row to clone templates with identical structure and group.
- **Field Reordering & Secret Generator:**
  - Every dynamic field supports **drag-and-drop (`GripVertical`)** as well as **`↑` / `↓` reorder buttons**, `Secret` mask toggle, and `Multiline` toggle.
  - Built-in **Secret Generator** (`20-char w/ symbols`, `16-char alnum`, `32-byte hex`, `UUID v4`) attached to single-line field inputs.
- **Note-Specialized Modular Blocks:**
  - Secure notes expose clean toggleable sections for **Checklists** (inline check/uncheck saved persistently from cards and detail modals), **Links** (labeled URLs with open & copy), **Detail fields** (custom key-value pairs), and **Code / Command block** (`memo` / `snippet` with optional secret masking `memoIsSecret` / `snippetIsSecret`).
- **Unified Import Tab (`Markdown`, `Browser Passwords CSV`, `Browser Bookmarks HTML`):**
  - **`Markdown (.md)`:** Supports `Auto`, `Force Credentials`, and `Force Notes` detection modes plus per-item toggle badges.
  - **`Passwords (.csv)` (`browserBackup.ts`):** Full RFC-4180 CSV parser supporting Chromium browsers (`Chrome`, `Edge`, `Brave`, `Naver Whale`, `Samsung Internet`, `Vivaldi`, `Opera`, `Arc`: `name,url,username,password,note`) and `Firefox` (`url,username,password,httpRealm,...`) exports; encrypts entries as `#browser-login` credentials.
  - **`Bookmarks (.html)` (`browserBackup.ts`):** Native `DOMParser` Netscape Bookmark HTML importer (`Chrome`, `Edge`, `Brave`, `Naver Whale`, `Samsung Internet`, `Firefox`, `Safari`, `Vivaldi`, `Opera`, `Arc`) that groups each bookmark folder (`<H3>`) cleanly into an encrypted Secure Note containing `links[]` (`#bookmark`).

### 5.4 One-Click Copy, Secret Masking & File Exports
- **Unrevealed Copy:** Clicking `Copy` on masked fields or masked snippets copies the plaintext secret immediately without revealing it on screen (`1.5s` positive check feedback).
- **Snippet & Note Masking:** Both `snippetIsSecret` (default `true` for credential snippets) and `memoIsSecret` mask sensitive content behind `•••` until revealed.
- **Multiline Key/Cert & Note Downloads:** Download multiline `.pem`/`.key`/`.crt`/`.pub` files with auto-detected extensions, or export individual notes/full backups cleanly as standard **Markdown (`.md`)** (not Obsidian-specific terminology).
- **Card Quick Actions:** `.env`, `Bearer`, `JSON`, `Snippet`, `Favorite`, **`Duplicate (CopyPlus)`**, `Edit`, `Delete`.

### 5.5 Dedicated Full-Page Settings (`SettingsView.tsx`)
Accessed from the single `Settings` entry in the sidebar footer, organized into 3 clean sections:
1. **General:** Edit **Vault Title** (D1-synced + live `document.title`), select **Language** (7 languages, English default), select **Theme** (Light / Dark).
2. **Data & Backup:** Download encrypted JSON backup (`vault-backup-YYYYMMDD.json`), restore encrypted JSON backup, launch unified Import (`.md` / `.csv` / `.html`), export decrypted Markdown (`.md`), export universal browser password recovery `.csv` (`Chrome`, `Edge`, `Brave`, `Naver Whale`, `Samsung Internet`, `Firefox`, `Vivaldi`, `Opera`, `Arc` with plaintext confirmation warning), and export folder-preserving `bookmarks.html` (including `Safari`).
3. **Security:** Toggle **30-second clipboard auto-clear**, execute **Master Password Rotation**, and display keyboard shortcuts (`/` or `⌘K`, `Esc`, `N` New item, `M` New note, `T` Toggle theme).

---

## 6. Project Directory Structure & API Specification

```text
├── .env                        # User secrets & config (Git-ignored)
├── .env.sample                 # Public env template (Cloudflare token permissions & instructions)
├── .gitignore                  # .env, .env.*, !.env.sample, !.env.sample.ko, .dev.vars, .dev.vars.*, node_modules, dist, .wrangler
├── wrangler.toml               # D1 binding (DB) & Pages config
├── schema.sql                  # D1 schema (vault_config w/ vault_title + credentials)
├── package.json
├── functions/
│   └── api/
│       └── [[route]].ts        # Hono API routes (vault status/settings/auth/rotate, extension Bearer/CORS, credentials CRUD)
├── extension/                  # Zero-dependency hybrid MV3 Auto-Fill companion extension (activeTab + optional inline)
│   ├── manifest.json           # Chromium MV3 manifest (Chrome/Edge/Brave/Whale/Samsung PC/Vivaldi/Opera/Arc)
│   ├── manifest.firefox.json   # Firefox MV3 manifest w/ gecko settings & data_collection_permissions: none
│   ├── crypto.js / matcher.js  # PBKDF2/HKDF/AES-256-GCM + strict anti-spoofing host matcher
│   ├── background.js           # Trusted session cache (15m alarm), Bearer API fetch, frameIds:[0] executor
│   ├── autofill-action.js      # Top-frame origin-locked DOM autofill (native value setter + input/change events)
│   ├── inline-content.js       # Optional closed Shadow DOM inline badge (registered only via optional_host_permissions)
│   └── popup.html/css/js       # Bilingual (EN/KO) Dark/Light popup UI + icons/
└── src/
    ├── types.ts                # EntryType, CredentialField, ChecklistItem, NoteLink, CredentialPayload
    ├── lib/
    │   ├── crypto.ts           # PBKDF2, HKDF, AES-256-GCM, fromBase64 -> Uint8Array<ArrayBuffer>
    │   ├── i18n.ts             # 7-language dictionary (en, ko, es, de, fr, ja, zh-CN)
    │   ├── mdParser.ts         # Markdown batch parser with Credential/Note auto-detection & secret heuristics
    │   ├── browserBackup.ts    # Chrome/Edge/Brave/Firefox CSV passwords + Netscape bookmarks.html import/export
    │   └── formatter.ts        # .env / Bearer / JSON / Markdown export / key file download helpers
    ├── context/
    │   ├── I18nContext.tsx     # Language state, localStorage('vault-lang'), <html lang> sync
    │   ├── ThemeContext.tsx    # Graphite Light/Dark state & localStorage('vault-theme')
    │   └── VaultContext.tsx    # Memory EncryptionKey, decrypted cache, 15m lock, clipboard auto-clear, checklist toggle, key rotation
    ├── components/
    │   ├── HighlightText.tsx   # Multi-keyword search match highlight
    │   ├── LockScreen.tsx      # Setup/Unlock screen with Language & Theme controls
    │   ├── Sidebar.tsx         # Clickable [ShieldCheck + vaultTitle], [● MM:SS 🔒] button, Views, Groups, Tags, Settings
    │   ├── SearchBar.tsx       # Instant multi-keyword search, sort selector, theme toggle, view switch, [New item]
    │   ├── HomeOverview.tsx    # Summary stats, Groups directory grid, Pinned favorites
    │   ├── ServiceGroup.tsx    # Group container with URL link, add button, credential/note cards
    │   ├── CredentialCard.tsx  # Card view: masked fields/snippets/memos, checklists, links, duplicate, quick actions
    │   ├── CredentialModal.tsx # Unified 3-tab modal (Credential | Secure note | Import Markdown), drag/reorder, generator
    │   ├── ItemDetailModal.tsx # Full item inspection modal triggered from compact table rows
    │   └── SettingsView.tsx    # 3-tab full-page Settings (General | Data & Backup | Security)
    └── App.tsx                 # Main layout, sticky compact table, mobile cards, quick-note bar, Settings routing
```

### API Endpoints (`functions/api/[[route]].ts`)
- `GET /api/vault/status` — Returns `{ initialized, vault_title, salt?, canary_cipher?, canary_iv? }` (queries `vault_config`, falling back to safe defaults if `vault_title` column needs migration or pre-setup).
- `POST /api/vault/setup` — Initializes `vault_config` (`id = 1`, optional `vault_title`, `salt`, `auth_key_hash`, `canary_cipher`, `canary_iv`) and sets JWT cookie (also returns `session_token` when `X-Vault-Client: extension` header is sent).
- `POST /api/vault/unlock` — Constant-time `auth_key_hash` verification and JWT cookie issuance (returns `session_token` only for `X-Vault-Client: extension` requests).
- `POST /api/vault/lock` — Clears JWT session cookie.
- *(All routes below accept `HttpOnly` JWT cookie OR `Authorization: Bearer <token>`, with strict CORS restricted exclusively to `chrome-extension://`, `moz-extension://`, `safari-web-extension://`, and `extension://` origins; arbitrary web origins receive `403` on preflight.)*
- `PUT /api/vault/settings` — Updates `vault_config.vault_title` (`1..60` characters).
- `POST /api/vault/rotate` — Verifies `currentAuthKey`, ensures `items.length` matches DB row count (`COUNT_MISMATCH` guard), atomically updates `vault_config` + re-encrypted `credentials` via `db.batch()`, and re-issues JWT cookie.
- `GET /api/credentials` — Returns all encrypted rows.
- `POST /api/credentials` — Inserts a new encrypted item.
- `POST /api/credentials/bulk` — Batch upsert (`db.batch` chunks with `ON CONFLICT(id) DO UPDATE`) for Markdown import & JSON backup restore.
- `PUT /api/credentials/:id` — Partial or full update (favorite toggle, payload update for inline checklists, full edits).
- `DELETE /api/credentials/:id` — Deletes an item.

---

## 7. Step-by-Step Autonomous Execution & Deployment Procedure

1. **Environment Setup, `.gitignore` & `.env.sample`:**
   - Load `.env` and apply defaults (`APP_TITLE`, `PAGES_PROJECT_NAME`, `D1_DATABASE_NAME`, `CUSTOM_DOMAIN`).
   - Create `.gitignore` and `.env.sample`.
   - Use compatible `wrangler` (`^4.16.0`) and `@cloudflare/workers-types` (`^5.x`) versions to avoid peer dependency conflicts during `npm install`.
   - Run `npx wrangler whoami` to confirm Cloudflare authentication and Account ID.
2. **D1 Database Provisioning & Schema Application:**
   - Run `npx wrangler d1 create "${D1_DATABASE_NAME}"` and write the resulting `database_id` into `wrangler.toml` (`[[d1_databases]]` `binding = "DB"`). *(If a D1 database with that name already exists, retrieve its ID via `npx wrangler d1 list`.)*
   - Run `npx wrangler d1 execute "${D1_DATABASE_NAME}" --remote --file=./schema.sql --yes` and `--local` for local dev.
   - *(If upgrading an existing deployment without `vault_title`, run `ALTER TABLE vault_config ADD COLUMN vault_title TEXT NOT NULL DEFAULT 'API Vault'`.)*
3. **Implementation & Build Verification:**
   - Implement frontend, i18n (`en` default + 6 languages), dual themes, unified credentials/notes UX, Settings page, and Hono Pages Functions backend.
   - Run `npm run build` (`tsc --noEmit && vite build`) and confirm zero errors.
4. **Cloudflare Pages Creation, 1st Deploy, `JWT_SECRET` & Redeploy:**
   - `npx wrangler pages project create "${PAGES_PROJECT_NAME}" --production-branch=main` (ignore if already exists).
   - **1st Deploy:** `npx wrangler pages deploy dist --project-name="${PAGES_PROJECT_NAME}"` *(must precede secret creation so the Pages project exists)*.
   - Generate and register a random 32-byte secret: `openssl rand -hex 32 | tr -d '\n' | npx wrangler pages secret put JWT_SECRET --project-name="${PAGES_PROJECT_NAME}"`.
   - **2nd Deploy:** `npx wrangler pages deploy dist --project-name="${PAGES_PROJECT_NAME}"` to activate `JWT_SECRET` at `https://${PAGES_PROJECT_NAME}.pages.dev`.
5. **Conditional Custom Domain Binding (`CUSTOM_DOMAIN` non-empty only):**
   - If `CUSTOM_DOMAIN` is set and the API token has `Zone:Read` + `DNS:Edit`, create/verify the proxied `CNAME` (`${CUSTOM_DOMAIN}` → `${PAGES_PROJECT_NAME}.pages.dev`) and bind the domain via Cloudflare Pages API (`POST /accounts/{id}/pages/projects/{name}/domains`).
   - If empty or DNS permissions are absent, skip gracefully without failing and note the default `*.pages.dev` URL plus manual domain instructions.
6. **Final Live Verification:**
   - Call `curl -sS -i "https://${PAGES_PROJECT_NAME}.pages.dev/api/vault/status"` (and `https://${CUSTOM_DOMAIN}/api/vault/status` if set), confirm `HTTP/2 200` JSON output, and report the live URL and setup summary.
