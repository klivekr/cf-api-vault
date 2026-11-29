# 🔐 Personal API Key & Secure Notes Vault

**English** | [한국어 (Korean)](./README.ko.md)

A Zero-Knowledge personal security vault built on **Cloudflare Pages + D1**.  
Encrypt and manage **both developer credentials** (multi-account API keys, OAuth secrets, S3/R2 endpoints, SSH keys, SSL certificates `.pem`/`.crt`, masked connection snippets) **and personal secure notes** (encrypted memos, interactive checklists, links, custom key-value fields) directly in your browser—with instant `0ms` search, group home dashboard, and one-click copy.

> 🤖 **AI Agent Autonomous Build Support:** Designed as a zero-code blueprint. Simply provide `SPEC.md` and `.env` to an AI coding agent (`agy`, Claude Code, Cursor, etc.), and it will generate the full codebase, provision D1, configure secrets, and deploy to Cloudflare Pages automatically.

---

![API Vault Preview](./assets/preview.png)

---

## ✨ Key Features

### 1. Zero-Knowledge Client-Side Encryption
* **Dual-Key Derivation:** Uses the browser-native Web Crypto API (`PBKDF2-SHA256` + `HKDF`) to derive two separate keys from your Master Password: an **`AuthKey`** (for server authentication) and a non-extractable **`EncryptionKey`** (for local encryption/decryption).
* **Zero Plaintext Storage:** All credentials, secret fields, certificates, snippets, memos, checklists, and links are encrypted in the browser with `AES-256-GCM` before being saved to Cloudflare D1.
* **Auto-Lock, Clipboard Auto-Clear & Key Rotation:** Integrated sidebar lock timer (`[● 14:59 🔒]`) with 15-minute auto-lock, optional 30-second clipboard auto-clear, and Master Password rotation with atomic client-side re-encryption.

### 2. Unified Credentials, Secure Notes & Home Groups Directory
* **Home Overview Dashboard:** Avoids scrolling fatigue on large vaults with clickable summary stats, a **Groups Directory grid** (item counts, latest update timestamp, quick `+` add), and **Pinned Favorites**.
* **Credentials & Secure Notes Side-by-Side:** Store API credentials alongside modular Secure Notes featuring interactive **checklists**, labeled **links**, **custom detail fields**, and optional secret-masked memos/code blocks.
* **Dynamic Groups & Free-Form Tags:** Organize services, servers, and note folders cleanly under unified Groups with optional free-form Tags.
* **0ms Search, Sorting & Compact Detail Views:** Multi-keyword search (`/` or `⌘K`), 5 sort orders (`Default`, `Recently updated`, `Recently created`, `Name A–Z`, `Expiring soon`), sticky table headers, full `Created` / `Updated` timestamps, clickable row Detail Modal, and responsive mobile cards.

### 3. Developer-First Copy, Editor & Markdown Migration
* **Masking-Free & Multi-Field Copy:** Copy hidden secrets without revealing them, or copy from multi-field items in list view via the `+N` quick-copy popover; card quick actions support `.env`, `Bearer <Token>`, `JSON`, and `Snippet`.
* **Drag-and-Drop Fields, Secret Generator & Duplicate:** Reorder fields with drag-and-drop or `↑`/`↓` buttons, generate random keys/UUIDs inline, or **Duplicate** any existing item instead of maintaining rigid presets.
* **SSH Keys, SSL Certs & Standard Markdown (`.md`) Export:** Download multiline `.pem`/`.key`/`.crt`/`.pub` key files directly, import `.md` documents with Credential/Note auto-detection and per-item toggles, and export/backup as encrypted JSON or standard Markdown (`.md`).

### 4. Precision UI, 7-Language i18n & Customizable Settings
* **7 Languages Built In:** English (**default**), Korean, Spanish, German, French, Japanese, and Simplified Chinese (`en`, `ko`, `es`, `de`, `fr`, `ja`, `zh-CN`) selectable on both the Lock Screen and Settings.
* **Dedicated Settings Page:** Rename your Vault Title anytime (synced to D1), configure theme (**Graphite Light / Dark**), manage encrypted JSON & Markdown backups, and rotate your Master Password.

---

## 🚀 Quick Start (One-Click Build & Deploy via AI Agent)

This repository contains the architectural specification rather than pre-built source files. Follow the 3 steps below to deploy your own private vault on Cloudflare.

### Step 1. Create a Cloudflare API Token & Configure `.env`

1. Copy `.env.sample` to `.env`:
   ```bash
   cp .env.sample .env
   ```
2. Find your **Account ID** on the [Cloudflare Dashboard](https://dash.cloudflare.com) (`Workers & Pages` right sidebar), then create a Custom Token under [API Tokens](https://dash.cloudflare.com/profile/api-tokens) with the following permissions:
   * **Required Permissions:**
     * `Account` | `D1` | `Edit`
     * `Account` | `Cloudflare Pages` | `Edit`
     * `Account` | `Account Settings` | `Read`
   * **Optional Permissions (only if binding a custom domain automatically):**
     * `Zone` | `Zone` | `Read`
     * `Zone` | `DNS` | `Edit`
3. Fill in `.env`. Leave `CUSTOM_DOMAIN` empty if you want to use the default `*.pages.dev` URL:
   ```env
   CLOUDFLARE_ACCOUNT_ID=your_cloudflare_account_id
   CLOUDFLARE_API_TOKEN=your_cloudflare_api_token

   # Optional settings
   APP_TITLE="My API Vault"
   PAGES_PROJECT_NAME=my-api-vault
   D1_DATABASE_NAME=my-api-vault-db
   CUSTOM_DOMAIN=
   ```

### Step 2. Run Your AI Coding Agent

With `SPEC.md` and `.env` in your project root, instruct your AI agent (`agy`, Claude Code, Cursor, etc.):

```text
Read SPEC.md and complete the full build, setup, and deployment as instructed.
```

The agent will automatically:
1. Ensure `.gitignore` protects `.env` and local secrets
2. Provision the Cloudflare D1 database and apply `schema.sql` remotely
3. Generate and build the frontend (React + Tailwind) and backend (Hono Pages Functions)
4. Deploy to Cloudflare Pages, register `JWT_SECRET`, and redeploy
5. Bind `CUSTOM_DOMAIN` and DNS CNAME (if configured)
6. Verify the live `/api/vault/status` endpoint via `curl` and report your URL

### Step 3. Set Your Master Password

Open the deployed URL (`https://<your-project>.pages.dev` or your custom domain) and set your **Master Password** on first launch.

> ⚠️ **Important:** Because this vault uses Zero-Knowledge encryption, lost Master Passwords cannot be recovered. Store a backup of your Master Password in a safe place.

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
│   └── preview.png      # UI preview screenshot
├── .env.sample          # Cloudflare environment variables template (English)
├── .env.sample.ko       # Cloudflare environment variables template (Korean)
├── .gitignore           # Git ignore rules protecting .env and build artifacts
├── README.md            # English documentation
├── README.ko.md         # Korean documentation
├── SPEC.md              # Autonomous AI agent build specification (English)
└── SPEC.ko.md           # Autonomous AI agent build specification (Korean)
```

## 📄 License

MIT License
