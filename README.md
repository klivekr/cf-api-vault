# 🔐 cf-vault — Personal Security, Credentials & Notes Vault

**English** | [한국어 (Korean)](./README.ko.md)

**A Zero-Knowledge, 100% Free, Self-Hosted Security Vault for API Keys, Secure Notes, and Browser Backups powered by Cloudflare Pages + D1.**

Stop scattering API keys across `.env` files, cloud docs, and unencrypted sticky notes. Build and own your own private developer & personal vault in minutes—encrypting **multi-account API keys, SSH keys, SSL certificates, and masked CLI snippets** alongside **encrypted notes, interactive checklists, and bookmarks** strictly inside your browser before anything touches Cloudflare D1.

> 💰 **$0 / Free to Host:** Designed to run comfortably on the **Cloudflare Pages + D1 Free Tier**—no VPS bills, no monthly SaaS subscriptions, and no third-party analytics or trackers.  
> 🤖 **Zero-Code AI Deployment:** This repository contains clean architectural blueprints (`SPEC.md` + `.env.sample`). Just hand `SPEC.md` and your `.env` to an AI coding agent (`agy`, Claude Code, Cursor, etc.), and it will write the full codebase, create D1, configure `JWT_SECRET`, deploy Pages, and verify the live API end-to-end.

---

![API Vault Preview](./assets/preview.png)

---

## ✨ Why Build Your Own?

| Benefit | What It Means for You |
| :--- | :--- |
| **💸 $0 / Month Forever** | Hosts on Cloudflare Pages + D1 Free Tier—fast global edge access without paying per-seat vault subscriptions or renting a server. |
| **🛡️ True Zero-Knowledge** | Encryption keys never leave browser memory. Cloudflare D1 only stores `AES-256-GCM` ciphertext and a random 12-byte IV per item. |
| **🧰 Credentials + Secure Notes** | Replace spreadsheets, `.env` snippets, and plain note apps with one unified, `0ms` searchable console. |
| **⚡ Ready in Minutes** | No manual boilerplate wiring—an AI agent builds, configures, deploys, and verifies everything from `SPEC.md` + `.env`. |
| **🌍 7 Languages & Dual Theme** | Instant switching across 7 languages (`en` default) and Graphite Light / Dark themes even before unlocking. |

---

## 🔐 Security & Stability Architecture

Your Master Password never touches the server, and plaintext secrets are never stored in D1.

```text
Master Password + Random 16-byte Salt
   │
   ▼  PBKDF2 (SHA-256, 100,000 iterations — browser Web Crypto API)
MasterKey
   ├──► HKDF ──► AuthKey ──► Server verifies SHA-256 hash (constant-time)
   │                         Issues HttpOnly · Strict · Secure JWT cookie (1h TTL)
   └──► HKDF ──► EncryptionKey (extractable: false, React memory ONLY)
                             Decrypts Canary & encrypts/decrypts all items via AES-256-GCM
```

* **Zero Plaintext in Database:** Service secrets, custom fields, certificates, execution snippets, memos, checklists, links, and tags are packed into a JSON payload and encrypted client-side with `AES-256-GCM` + unique 12-byte IVs.
* **Non-Extractable Memory Key (`extractable: false`):** The decryption `CryptoKey` exists solely inside browser memory and cannot be exported or sent over the network.
* **Canary Integrity Check:** Unlocks verify a locally encrypted canary string before decrypting any vault items.
* **15-Minute Auto-Lock & Integrated Countdown:** Automatically wipes keys and decrypted memory after 15 minutes of inactivity or on page refresh. A compact live timer pill (**`[● 14:59 🔒]`**) sits right inside the sidebar lock button for one-click immediate locking.
* **30-Second Clipboard Auto-Clear (Optional):** When enabled in Settings, copied secrets are automatically cleared from your clipboard after 30 seconds (only if that copied value is still active in the clipboard).
* **Atomic Master Password Rotation (`/api/vault/rotate`):** Change your master password anytime in Settings. The browser validates your current password, generates a fresh 16-byte salt, re-encrypts the canary and **every** vault item locally, checks exact item count integrity, and swaps everything atomically via Cloudflare D1 `db.batch()`.
* **Hardened Session Handling:** Uses `HttpOnly`, `SameSite=Strict` (`Secure` on HTTPS) JWT cookies backed by `JWT_SECRET` stored as an encrypted Cloudflare Pages Secret.

---

## 🚀 Complete Feature Overview

### 1. Specialized for Both Developer Credentials & Secure Notes
Switch seamlessly between **Credentials** and **Secure Notes** inside one unified **`[New item]`** 3-tab modal (`Credential` | `Secure note` | `Import Markdown`)—or convert an item's type anytime during edits.

![Credentials and Secure Notes Workspace](./assets/showcase-workspace-en.png)

* **For Developer Credentials (API Keys, SSH, SSL, CLI):**
  * **Dynamic Fields + Masking + Multiline:** Add unlimited custom key-value fields with independent **Secret (`•••`)** and **Multiline (`\n`-preserving)** toggles.
  * **Drag-and-Drop & Button Reordering:** Reorder fields smoothly with drag handles (`GripVertical`) or `↑` / `↓` buttons.
  * **Built-In Secret Generator:** Generate strong random strings inline (`20-char w/ symbols`, `16-char alnum`, `32-byte hex`, or `UUID v4`).
  * **Secret-Masked Snippets:** Store `curl`, `ssh`, or CLI run snippets with `snippetIsSecret` masking enabled by default—copy the raw command with one click without unmasking it on screen.
  * **One-Click Copy & Key Downloads:** Copy unmasked secrets directly (`1.5s` check feedback), export cards as **`.env`**, **`Bearer <Token>`**, **`JSON`**, or **`Snippet`**, and download multiline SSH keys / SSL certificates directly as **`.pem`**, **`.key`**, **`.crt`**, or **`.pub`**.
  * **Multi-Field List Copy (`+N` Popover):** In compact table view, entries with 2+ fields reveal all fields, `.env`, and `Bearer` copy options from an inline popover.
  * **Expiration Tracking (`D-30`):** Add optional `YYYY-MM-DD` expiry dates to highlight expiring SSL certs or tokens in `Expiring (D-30)`.
  * **Duplicate Instead of Presets (`CopyPlus`):** Clone any existing credential or note (preserving its group, type, tags, and field layout) in one click instead of maintaining rigid field presets.

* **For Secure Notes (Memos, Checklists, Bookmarks):**
  * **Modular Note Blocks:** Combine encrypted **Memo body** (with optional **Secret Masking** toggle), **Interactive Checklists**, **Labeled Links** (one-click open & copy), **Detail Fields** (custom metadata pairs), and **Code / Command Blocks**.
  * **Inline Live Checklists:** Check or uncheck checklist items right from the card or Detail Modal—changes re-encrypt and save to D1 automatically without opening the full editor.
  * **Quick Note Capture Bar:** Add 1-line encrypted notes immediately from the top of the `Secure notes` view.
  * **Single-Note `.md` Export:** Export any note individually as a clean standard Markdown file.

### 2. Home Dashboard, Unified Grouping & Instant Navigation
* **Home Groups Directory (`HomeOverview`):** Prevents overwhelming endless scrolling on large vaults. Opens to 5 clickable summary stat cards (`Total`, `Credentials`, `Notes`, `Favorites`, `Expiring`), a **Groups Directory grid** (monogram badge, credential/note counts, latest `Updated` time, console URL shortcut, and `+` quick add), and **Pinned Favorites**.
* **Unified Groups & Conditional Tags:** Organize cloud services, servers, and note folders under unified **Groups**, plus optional free-form **Tags** (sidebar `Tags` section appears only when tags exist).
* **Clickable Home Header & Editable Vault Name:** Click **`[ShieldCheck + Vault Name]`** in the sidebar to jump home anytime. Rename your Vault Title in **Settings → General**—persisted in D1 (`vault_config.vault_title`) and reflected live across the sidebar, lock screen, and browser tab title.

### 3. `0ms` Search, Sorting, Sticky List View & Mobile Polish

![List Detail View and Unified 3-Tab Editor](./assets/showcase-editor-en.png)

* **`0ms` Client-Side Multi-Keyword Search:** After unlock, searches run locally in decrypted memory across groups, titles, tags, URLs, field labels/values, checklists, links, snippets, and memos with highlighted matches—never exposing masked secrets until revealed.
* **5 Sort Modes (Saved Automatically):** Sort by `Default (Favorites)`, `Recently updated`, `Recently created`, `Name (A-Z)`, or `Expiring soonest`.
* **Sticky Table Headers, Full Timestamps & Detail Modal:** Desktop List view keeps column headers (`<thead>`) pinned during scroll, prints full single-line `YYYY-MM-DD HH:mm` timestamps for both `Created` and `Updated`, and opens a clean **Item Detail Modal** when you click any row.
* **Responsive Mobile Experience:** Automatically adapts with a drawer sidebar (`< lg`), compact touch-friendly mobile cards (`md:hidden`) in List view, and fullscreen bottom-sheet modals (`< sm`).

### 4. Built-In 7-Language i18n & Graphite Light / Dark Themes

![Settings Page and Zero-Knowledge Lock Screen](./assets/showcase-settings-en.png)

* **7 Languages Out of the Box:** Switch anytime between **English (`en`, default)**, **한국어 (`ko`)**, **Español (`es`)**, **Deutsch (`de`)**, **Français (`fr`)**, **日本語 (`ja`)**, and **简体中文 (`zh-CN`)** on the **Lock Screen** (before setup/unlock) or in **Settings**.
* **Graphite Dual Theme (Unslop Precision UI):** Clean 1px hairline hierarchy, `IBM Plex Sans` + `Pretendard` + `JetBrains Mono` (`tabular-nums`), zero noisy gradients or blurs, and a pre-paint `<head>` script for flicker-free Dark / Light loading. Toggle from the Lock Screen, Top Bar, Settings, or via keyboard.

### 5. Backup, Restore & Cross-Browser Migration (`Settings` → `Data & Backup`)
* **Encrypted JSON Backup & Restore:** Download an encrypted `.json` snapshot (preserving ciphertext + salt/canary metadata) and restore via batch upsert (`ON CONFLICT(id) DO UPDATE`).
* **Browser Passwords Backup & Restore (`.csv`):** Import exported password CSVs from **Chrome, Edge, Brave, Naver Whale, Vivaldi, Opera, Arc, Samsung Internet, and Firefox** (`name, url, username, password, note`) into encrypted storage, or export browser-compatible `.csv` back out to restore across any browser.
* **Browser Bookmarks Backup & Restore (`bookmarks.html`):** Import standard Netscape Bookmark HTML files from **Chrome, Edge, Brave, Firefox, Safari, Naver Whale, Samsung Internet, Vivaldi, Opera, and Arc**—automatically grouping folders into encrypted interactive link notes (`#bookmark`)—and export back to `bookmarks.html` with folder hierarchy intact.
* **Smart Markdown (`.md`) Import & Export:** Paste Markdown notes with **`Auto`**, **`Force Credentials`**, or **`Force Notes`** parsing + per-item toggle badges, or export unlocked items cleanly to standard `.md`.

---

## 🧩 Hybrid Browser Auto-Fill Extension (`extension/`)

Zero-dependency Manifest V3 companion extension supporting **Google Chrome, Brave, Microsoft Edge, Naver Whale, Samsung Internet (Windows PC), Vivaldi, Opera, Arc**, and **Mozilla Firefox** (`manifest.firefox.json`).

### Browser Compatibility Matrix

| Browser | Password `.csv` Backup/Restore | Bookmarks `.html` Backup/Restore | Auto-Fill Extension (`extension/`) |
| :--- | :---: | :---: | :---: |
| **Chrome / Brave / Arc / Vivaldi / Opera** | ✅ Yes | ✅ Yes | ✅ Load unpacked / CWS (MV3) |
| **Microsoft Edge** | ✅ Yes | ✅ Yes | ✅ Load unpacked / Edge Add-ons |
| **Naver Whale** | ✅ Yes | ✅ Yes | ✅ Load unpacked / Whale Store |
| **Samsung Internet (Windows PC)** | ✅ Yes | ✅ Yes | ✅ Chromium MV3 compatible |
| **Samsung Internet (Android Mobile)** | ✅ Export/Import | ✅ Bookmarks HTML | ⚠️ Desktop MV3 unsupported (use Web Vault copy) |
| **Mozilla Firefox** | ✅ Yes | ✅ Yes | ✅ `manifest.firefox.json` (`about:debugging`) |
| **Safari** | — | ✅ Yes | — (Use Web Vault & Bookmarks HTML) |

### Security-First Hybrid Design (Why Your Vault Cannot Be Leaked)
* **`activeTab` Least-Privilege Default:** By default, **zero scripts are injected** into the websites you browse. Code runs solely on the single active tab when you click **Fill** or press `Ctrl+Shift+L` (`⌘⇧L`).
* **Optional Inline Form Icon (`optional_host_permissions`):** Want a clean padlock icon inside HTTPS login fields? Turn it on in extension Settings (excludes your Vault origin & auto-cleans on SPA login transitions) and revoke runtime `https://*/*` access anytime.
* **Smart Login vs. API Filtering & Keyboard Flow:** Separates **Web Logins** and **API · Keys** into dedicated popup tabs with Settings toggles (`Include API keys in Auto-Fill matching`, `Show API · Keys tab`), global popup hotkey (`Alt+Shift+V`), toggleable `Ctrl+Shift+L` quick-fill, toolbar match count badge, `↑↓` + `Enter` selection, and focused single-value API `Insert`.
* **Built-In 2FA TOTP, Bookmarks Sync (`optional_permissions`), & Save Prompts:** Generates zero-dependency RFC 6238 TOTP codes with 1-click copy/fill, optionally syncs browser bookmark folders directly via `chrome.bookmarks`, imports/exports Chromium CSVs, detects new/changed password submits, and supports an Excluded Domains ignore list.
* **RAM-Only Trusted Session (`chrome.storage.session`):** Enforces `TRUSTED_CONTEXTS` access level so webpage scripts can never read unlocked cache; clears automatically on 15-minute idle alarm (`chrome.alarms`), Lock click, or browser close.
* **Anti-Phishing & Top-Frame Lock:** Parses URLs strictly (`evil-github.com` never matches `github.com`), restricts injection strictly to top frames (`frameIds: [0]`), blocks auto-fill on plain `http://` pages (except `localhost`), and transmits only the single clicked login (never the full vault).
* **Zero Supply-Chain Risk & Strict API CORS:** 100% pure browser ES modules with **0 external npm packages** (`eval` / remote code prohibited). Your Vault API only permits CORS from `chrome-extension://` / `moz-extension://` origins (`403` to arbitrary sites).

### How to Install & Use (`Load Unpacked`)
1. Download [`cf-vault-extension.zip`](https://github.com/klivekr/cf-vault/raw/main/downloads/cf-vault-extension.zip) (or clone this repo and use the `extension/` folder).
2. Open your browser's extension page and enable **Developer mode**:
   * **Chrome:** `chrome://extensions` → Developer mode ON → **Load unpacked** → select `extension/`
   * **Edge:** `edge://extensions` → Developer mode ON → **Load unpacked** → select `extension/`
   * **Brave:** `brave://extensions` → Developer mode ON → **Load unpacked** → select `extension/`
   * **Naver Whale:** `whale://extensions` → Developer mode ON → **Load unpacked** → select `extension/`
   * **Vivaldi / Opera / Arc / Samsung Internet (PC):** Open Extensions (`chrome://extensions` or `opera://extensions`) → Developer mode ON → **Load unpacked** → select `extension/`
   * **Firefox:** Rename/copy `manifest.firefox.json` over `manifest.json`, then visit `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → select `manifest.json`
3. **Connect & Use:**
   * Click the extension icon → enter your deployed Vault URL (e.g., `https://my-vault.pages.dev`) + allow host permission for that single domain → unlock with your Master Password.
   * Visit any saved login page and press **`Ctrl+Shift+L`** (`⌘⇧L`) or click **`Fill`** in the popup. *(Optionally enable **Inline Auto-Fill icon** inside extension Settings.)*

### 6. Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `/` or `⌘K` (`Ctrl+K`) | Focus search bar |
| `Esc` | Clear search & unfocus |
| `N` | Open New item modal |
| `M` | Open Quick Secure note modal |
| `T` | Toggle Graphite Dark / Light theme |

---

## ⚡ Quick Start: Deploy Free on Cloudflare in 3 Steps

This repository is a **zero-code blueprint** so you never deal with outdated dependencies. Your AI agent generates fresh, verified code directly onto your Cloudflare account.

### Step 1. Create a Free Cloudflare API Token & `.env`

1. Sign up for a free account at https://dash.cloudflare.com if you don't have one yet.
2. Copy `.env.sample` to `.env`:
   ```bash
   cp .env.sample .env
   ```
3. Copy your **Account ID** from **Cloudflare Dashboard → Workers & Pages** (right sidebar), then go to https://dash.cloudflare.com/profile/api-tokens → **Create Custom Token** with:
   * **Required Permissions:**
     * `Account` | `D1` | `Edit`
     * `Account` | `Cloudflare Pages` | `Edit`
     * `Account` | `Account Settings` | `Read`
   * **Optional Permissions (only if binding a custom domain automatically):**
     * `Zone` | `Zone` | `Read`
     * `Zone` | `DNS` | `Edit`
4. Fill in `.env` (leave `CUSTOM_DOMAIN` blank to use your free `*.pages.dev` URL):
   ```env
   CLOUDFLARE_ACCOUNT_ID=your_cloudflare_account_id
   CLOUDFLARE_API_TOKEN=your_cloudflare_api_token

   # Optional settings
   APP_TITLE="My Vault"
   PAGES_PROJECT_NAME=my-vault
   D1_DATABASE_NAME=my-vault-db
   CUSTOM_DOMAIN=
   ```

### Step 2. Let Your AI Coding Agent Build & Deploy

Place `SPEC.md` and `.env` in your project root and ask your AI agent (`agy`, Claude Code, Cursor, etc.):

```text
Read SPEC.md and complete the full build, setup, and deployment as instructed.
```

The agent autonomously handles everything:
1. Configures `.gitignore` to keep `.env` and local secrets strictly private
2. Provisions your Cloudflare D1 database and applies `schema.sql` (`--remote` + `--local`)
3. Generates and builds the React + Tailwind frontend and Hono Pages Functions backend (`tsc --noEmit && vite build`)
4. Creates the Cloudflare Pages project, deploys, binds a random `JWT_SECRET`, and redeploys
5. Connects `CUSTOM_DOMAIN` + DNS CNAME automatically (if provided)
6. Verifies `/api/vault/status` via `curl` and reports your live URL

### Step 3. Set Your Master Password & Start Using

Open your live URL (`https://<your-project>.pages.dev` or your custom domain), pick your preferred language and Light/Dark theme on the Lock Screen, and set your **Master Password**.

> ⚠️ **Important Security Reminder:** Because encryption is strictly Zero-Knowledge, **no one (not even Cloudflare or this app) can recover a lost Master Password**. Back up your Master Password safely offline and periodically download an encrypted JSON backup from Settings.

---

## 🛠 Tech Stack

* **Frontend:** Vite, React, TypeScript, Tailwind CSS, Lucide Icons
* **Backend:** Cloudflare Pages Functions, Hono
* **Database:** Cloudflare D1 (SQLite)
* **Cryptography:** Web Crypto API (`PBKDF2-SHA256`, `HKDF`, `AES-256-GCM`)

---

## 📁 Repository Structure

```text
├── assets/
│   ├── preview.png                  # English hero composite (Home + Mobile)
│   ├── preview-ko.png               # Korean hero composite (Home + Mobile)
│   ├── showcase-workspace-en.png    # Light Credentials + Dark Secure Notes showcase
│   ├── showcase-editor-en.png       # List Detail + Unified 3-Tab Editor showcase
│   ├── showcase-settings-en.png     # Settings + Lock Screen showcase
│   ├── showcase-*-ko.png            # Korean showcase banners
│   └── screenshots/{en,ko}/         # Clean standalone UI screens (01–09) for web/docs reuse
├── extension/                       # Zero-dependency hybrid MV3 Auto-Fill extension (Chrome/Edge/Brave/Whale/Samsung PC/Firefox)
├── downloads/                       # Pre-packaged cf-vault-extension.zip ready for Load Unpacked
├── .env.sample                      # Cloudflare environment variables template (English)
├── .env.sample.ko                   # Cloudflare environment variables template (Korean)
├── .gitignore                       # Git ignore rules protecting .env, .dev.vars, and build artifacts
├── README.md                        # English documentation
├── README.ko.md                     # Korean documentation
├── SPEC.md                          # Autonomous AI agent build specification (English)
└── SPEC.ko.md                       # Autonomous AI agent build specification (Korean)
```

## 🐛 Bug Reports & Feedback

Found an issue or want to suggest an improvement? Open a structured report via [GitHub Issue Templates](https://github.com/klivekr/cf-vault/issues/new/choose). *(Never include your Master Password, `.env` secrets, JWTs, or decrypted backups in public issues.)*

## 📄 License

MIT License
