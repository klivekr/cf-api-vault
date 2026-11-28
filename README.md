# 🔐 Personal API Key Vault

**English** | [한국어 (Korean)](./README.ko.md)

A Zero-Knowledge personal security vault built on **Cloudflare Pages + D1**.  
Encrypt and manage multi-account API keys, OAuth credentials, S3/R2 endpoints, server SSH keys, SSL certificates (`.pem`, `.crt`), and connection snippets directly in your browser—with instant search and one-click copy.

> 🤖 **AI Agent Autonomous Build Support:** Designed as a zero-code blueprint. Simply provide `SPEC.md` and `.env` to an AI coding agent (`agy`, Claude Code, Cursor, etc.), and it will generate the full codebase, provision D1, configure secrets, and deploy to Cloudflare Pages automatically.

---

![API Vault Preview](./assets/preview.png)

---

## ✨ Key Features

### 1. Zero-Knowledge Client-Side Encryption
* **Dual-Key Derivation:** Uses the browser-native Web Crypto API (`PBKDF2-SHA256` + `HKDF`) to derive two separate keys from your Master Password: an **`AuthKey`** (for server authentication) and a non-extractable **`EncryptionKey`** (for local encryption/decryption).
* **Zero Plaintext Storage:** All API keys, secrets, certificates, snippets, and notes are encrypted in the browser using `AES-256-GCM` before being stored in Cloudflare D1. Your `EncryptionKey` stays strictly in browser memory and is never sent to the server.
* **Auto-Lock:** Automatically wipes the in-memory encryption key and decrypted cache after 15 minutes of inactivity or upon page refresh.

### 2. Hierarchical Organization & 0ms Live Search
* **Service / Server Grouping:** Group multiple accounts and multiple credential sets cleanly under each service or server (e.g., `Cloudflare`, `AWS`, `OpenAI`, `Production Server`).
* **0ms Real-Time Multi-Keyword Search (`/` or `Cmd/Ctrl + K`):** Searches across service names, account labels, field labels, decrypted values/URLs, snippets, and memos instantly in memory with keyword highlighting.
* **Expiration Tracking:** Tracks expiration dates for SSL certificates and time-limited tokens, highlighting items expiring within 30 days (`D-30`).

### 3. Developer-First One-Click Copy & Downloads
* **Masking-Free Copy:** Copy any secret value directly to the clipboard with a single click—even while masked (`••••••`), without needing to reveal it first.
* **Snippet Secret Masking:** Masks sensitive `curl` headers or `ssh` commands by default while allowing instant one-click copying.
* **Card-Level Quick Copy:** Export and copy an entire credential card as `.env` format, `Bearer <Token>`, `JSON`, or raw CLI snippet.
* **SSH Keys & SSL Certificates:** Preserves line breaks (`\n`) in multiline fields and supports one-click file downloads (`.pem`, `.key`, `.crt`, `.pub`).
* **Bulk Markdown (`.md`) Importer:** Paste existing Markdown notes to automatically parse services, accounts, fields, and snippets, then encrypt and save them in bulk.

### 4. Precision UI & Dual Theme
* High-density developer console interface following **Unslop** design principles, complete with **Graphite Light / Dark** theme switching.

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
