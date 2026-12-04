import { Hono, type Context } from 'hono';
import { handle } from 'hono/cloudflare-pages';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { sign, verify } from 'hono/jwt';

type Bindings = {
  DB: D1Database;
  JWT_SECRET: string;
};

interface VaultConfigRow {
  id: number;
  vault_title: string;
  salt: string;
  auth_key_hash: string;
  canary_cipher: string;
  canary_iv: string;
  created_at: string;
  updated_at: string;
}

interface CredentialRow {
  id: string;
  service_name: string;
  service_url: string | null;
  category: string;
  account_label: string;
  title: string;
  encrypted_payload: string;
  iv: string;
  expires_at: string | null;
  is_favorite: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface CredentialInput {
  id?: string;
  service_name: string;
  service_url?: string | null;
  category?: string;
  account_label?: string;
  title: string;
  encrypted_payload: string;
  iv: string;
  expires_at?: string | null;
  is_favorite?: number | boolean;
  sort_order?: number;
}

const SESSION_COOKIE_NAME = 'klive_vault_session';
const SESSION_TTL_SECONDS = 3600;

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function isHttpsRequest(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return true;
  }
}

function getJwtSecret(env: Bindings): string {
  if (!env.JWT_SECRET) {
    throw new Error('JWT_SECRET environment variable is not configured');
  }
  return env.JWT_SECRET;
}

async function issueSessionCookie(c: Context<{ Bindings: Bindings }>): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const token = await sign(
    { sub: 'klive-vault-owner', iat: now, exp: now + SESSION_TTL_SECONDS },
    getJwtSecret(c.env),
    'HS256'
  );

  setCookie(c, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isHttpsRequest(c.req.url),
    sameSite: 'Strict',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });

  return token;
}

async function verifySession(c: Context<{ Bindings: Bindings }>): Promise<Response | null> {
  const authHeader = c.req.header('Authorization');
  const bearerToken =
    authHeader && authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';
  const token = bearerToken || getCookie(c, SESSION_COOKIE_NAME);
  if (!token) {
    return c.json({ error: 'Authentication required', code: 'AUTH_REQUIRED' }, 401);
  }
  try {
    await verify(token, getJwtSecret(c.env), 'HS256');
    return null;
  } catch {
    return c.json({ error: 'Session expired or invalid', code: 'SESSION_INVALID' }, 401);
  }
}

const app = new Hono<{ Bindings: Bindings }>().basePath('/api');

// Allow CORS strictly for browser extension origins (never open arbitrary website origins)
app.use('*', async (c, next) => {
  const origin = c.req.header('Origin') || '';
  const isExtensionOrigin = /^(chrome-extension|moz-extension|safari-web-extension|extension):\/\//i.test(
    origin
  );

  if (c.req.method === 'OPTIONS') {
    if (!isExtensionOrigin) {
      return c.body(null, 403);
    }
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Vault-Client',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      },
    });
  }

  await next();
  if (isExtensionOrigin) {
    c.res.headers.set('Access-Control-Allow-Origin', origin);
    c.res.headers.set('Vary', 'Origin');
  }
});

app.onError((err, c) => {
  console.error('API Error:', err);
  return c.json({ error: err.message || 'Internal Server Error', code: 'INTERNAL_ERROR' }, 500);
});

app.get('/vault/status', async (c) => {
  const row = await c.env.DB.prepare(
    'SELECT vault_title, salt, canary_cipher, canary_iv FROM vault_config WHERE id = 1'
  ).first<Pick<VaultConfigRow, 'vault_title' | 'salt' | 'canary_cipher' | 'canary_iv'>>();

  if (!row) {
    return c.json({ initialized: false, vault_title: 'KLIVE Vault' });
  }

  return c.json({
    initialized: true,
    vault_title: row.vault_title || 'KLIVE Vault',
    salt: row.salt,
    canary_cipher: row.canary_cipher,
    canary_iv: row.canary_iv,
  });
});

app.put('/vault/settings', async (c) => {
  const authErr = await verifySession(c);
  if (authErr) return authErr;

  const body = await c.req.json<{ vault_title?: string }>();
  const nextTitle = body.vault_title?.trim();
  if (!nextTitle) {
    return c.json({ error: 'Vault name is required', code: 'TITLE_REQUIRED' }, 400);
  }
  if (nextTitle.length > 60) {
    return c.json({ error: 'Vault name must be 60 characters or fewer', code: 'TITLE_TOO_LONG' }, 400);
  }

  await c.env.DB.prepare(
    `UPDATE vault_config SET vault_title = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1`
  )
    .bind(nextTitle)
    .run();

  return c.json({ ok: true, vault_title: nextTitle });
});

app.post('/vault/setup', async (c) => {
  const existing = await c.env.DB.prepare('SELECT id FROM vault_config WHERE id = 1').first();
  if (existing) {
    return c.json({ error: 'Vault is already initialized', code: 'ALREADY_INITIALIZED' }, 409);
  }

  const body = await c.req.json<{
    salt?: string;
    authKey?: string;
    canaryCipher?: string;
    canaryIv?: string;
    canary_cipher?: string;
    canary_iv?: string;
  }>();

  const salt = body.salt?.trim();
  const authKey = body.authKey?.trim();
  const canaryCipher = (body.canaryCipher ?? body.canary_cipher)?.trim();
  const canaryIv = (body.canaryIv ?? body.canary_iv)?.trim();

  if (!salt || !authKey || !canaryCipher || !canaryIv) {
    return c.json({ error: 'Missing required security parameters', code: 'MISSING_PARAMS' }, 400);
  }

  const authKeyHash = await sha256Hex(`${salt}:${authKey}`);

  await c.env.DB.prepare(
    `INSERT INTO vault_config (id, salt, auth_key_hash, canary_cipher, canary_iv)
     VALUES (1, ?, ?, ?, ?)`
  )
    .bind(salt, authKeyHash, canaryCipher, canaryIv)
    .run();

  const token = await issueSessionCookie(c);
  const isExt = c.req.header('X-Vault-Client') === 'extension';
  return c.json(isExt ? { ok: true, initialized: true, session_token: token } : { ok: true, initialized: true }, 201);
});

app.post('/vault/unlock', async (c) => {
  const config = await c.env.DB.prepare(
    'SELECT salt, auth_key_hash FROM vault_config WHERE id = 1'
  ).first<Pick<VaultConfigRow, 'salt' | 'auth_key_hash'>>();

  if (!config) {
    return c.json({ error: 'Vault is not initialized yet', code: 'NOT_INITIALIZED' }, 400);
  }

  const body = await c.req.json<{ authKey?: string }>();
  const authKey = body.authKey?.trim();
  if (!authKey) {
    return c.json({ error: 'Auth key is required', code: 'MISSING_PARAMS' }, 400);
  }

  const candidateHash = await sha256Hex(`${config.salt}:${authKey}`);
  if (!timingSafeEqual(candidateHash, config.auth_key_hash)) {
    return c.json({ error: 'Incorrect master password', code: 'INVALID_PASSWORD' }, 401);
  }

  const token = await issueSessionCookie(c);
  const isExt = c.req.header('X-Vault-Client') === 'extension';
  return c.json(isExt ? { ok: true, session_token: token } : { ok: true });
});

app.post('/vault/lock', (c) => {
  deleteCookie(c, SESSION_COOKIE_NAME, {
    path: '/',
    secure: isHttpsRequest(c.req.url),
    sameSite: 'Strict',
  });
  return c.json({ ok: true });
});

app.post('/vault/rotate', async (c) => {
  const authErr = await verifySession(c);
  if (authErr) return authErr;

  const config = await c.env.DB.prepare(
    'SELECT salt, auth_key_hash FROM vault_config WHERE id = 1'
  ).first<Pick<VaultConfigRow, 'salt' | 'auth_key_hash'>>();

  if (!config) {
    return c.json({ error: 'Vault is not initialized yet', code: 'NOT_INITIALIZED' }, 400);
  }

  const body = await c.req.json<{
    currentAuthKey?: string;
    newSalt?: string;
    newAuthKey?: string;
    newCanaryCipher?: string;
    newCanaryIv?: string;
    items?: Array<{ id: string; encrypted_payload: string; iv: string }>;
  }>();

  const currentAuthKey = body.currentAuthKey?.trim();
  const newSalt = body.newSalt?.trim();
  const newAuthKey = body.newAuthKey?.trim();
  const newCanaryCipher = body.newCanaryCipher?.trim();
  const newCanaryIv = body.newCanaryIv?.trim();
  const items = Array.isArray(body.items) ? body.items : [];

  if (!currentAuthKey || !newSalt || !newAuthKey || !newCanaryCipher || !newCanaryIv) {
    return c.json({ error: 'Missing required security parameters', code: 'MISSING_PARAMS' }, 400);
  }

  const candidateHash = await sha256Hex(`${config.salt}:${currentAuthKey}`);
  if (!timingSafeEqual(candidateHash, config.auth_key_hash)) {
    return c.json({ error: 'Incorrect current master password', code: 'INVALID_CURRENT_PASSWORD' }, 401);
  }

  const existingRows = await c.env.DB.prepare('SELECT id FROM credentials').all<{ id: string }>();
  const existingCount = existingRows.results?.length ?? 0;
  if (items.length !== existingCount) {
    return c.json(
      { error: 'Item count mismatch during rotation; please refresh and retry', code: 'COUNT_MISMATCH' },
      409
    );
  }

  const newAuthKeyHash = await sha256Hex(`${newSalt}:${newAuthKey}`);
  const updateConfigStmt = c.env.DB.prepare(
    `UPDATE vault_config
     SET salt = ?, auth_key_hash = ?, canary_cipher = ?, canary_iv = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = 1`
  ).bind(newSalt, newAuthKeyHash, newCanaryCipher, newCanaryIv);

  const updateItemStmt = c.env.DB.prepare(
    `UPDATE credentials
     SET encrypted_payload = ?, iv = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`
  );

  const statements = [
    updateConfigStmt,
    ...items.map((item) => {
      if (!item.id || !item.encrypted_payload || !item.iv) {
        throw new Error('Invalid re-encrypted item payload');
      }
      return updateItemStmt.bind(item.encrypted_payload, item.iv, item.id);
    }),
  ];

  await c.env.DB.batch(statements);
  await issueSessionCookie(c);
  return c.json({ ok: true, count: items.length });
});

// Auth middleware for all /api/credentials* routes
app.use('/credentials', async (c, next) => {
  const authErr = await verifySession(c);
  if (authErr) return authErr;
  await next();
});

app.use('/credentials/*', async (c, next) => {
  const authErr = await verifySession(c);
  if (authErr) return authErr;
  await next();
});

app.get('/credentials', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT id, service_name, service_url, category, account_label, title,
            encrypted_payload, iv, expires_at, is_favorite, sort_order,
            created_at, updated_at
     FROM credentials
     ORDER BY is_favorite DESC, sort_order ASC, service_name COLLATE NOCASE ASC, account_label COLLATE NOCASE ASC, updated_at DESC`
  ).all<CredentialRow>();

  return c.json({ credentials: results ?? [] });
});

app.post('/credentials', async (c) => {
  const body = await c.req.json<CredentialInput>();
  if (!body.service_name?.trim() || !body.title?.trim() || !body.encrypted_payload || !body.iv) {
    return c.json({ error: 'Missing required fields', code: 'MISSING_FIELDS' }, 400);
  }

  const id = body.id?.trim() || crypto.randomUUID();
  const serviceName = body.service_name.trim();
  const serviceUrl = body.service_url?.trim() || null;
  const category = body.category?.trim() || 'Etc';
  const accountLabel = body.account_label?.trim() || 'default';
  const title = body.title.trim();
  const expiresAt = body.expires_at?.trim() || null;
  const isFavorite = body.is_favorite ? 1 : 0;
  const sortOrder = typeof body.sort_order === 'number' ? body.sort_order : 0;

  await c.env.DB.prepare(
    `INSERT INTO credentials (
       id, service_name, service_url, category, account_label, title,
       encrypted_payload, iv, expires_at, is_favorite, sort_order
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      serviceName,
      serviceUrl,
      category,
      accountLabel,
      title,
      body.encrypted_payload,
      body.iv,
      expiresAt,
      isFavorite,
      sortOrder
    )
    .run();

  const created = await c.env.DB.prepare('SELECT * FROM credentials WHERE id = ?')
    .bind(id)
    .first<CredentialRow>();

  return c.json({ credential: created }, 201);
});

app.post('/credentials/bulk', async (c) => {
  const body = await c.req.json<{ items?: CredentialInput[] }>();
  const items = body.items;

  if (!Array.isArray(items) || items.length === 0) {
    return c.json({ error: 'Items array cannot be empty', code: 'EMPTY_ITEMS' }, 400);
  }

  const normalized = items.map((item) => {
    if (!item.service_name?.trim() || !item.title?.trim() || !item.encrypted_payload || !item.iv) {
      throw new Error('One or more bulk items are missing required fields');
    }
    return {
      id: item.id?.trim() || crypto.randomUUID(),
      service_name: item.service_name.trim(),
      service_url: item.service_url?.trim() || null,
      category: item.category?.trim() || 'Etc',
      account_label: item.account_label?.trim() || 'default',
      title: item.title.trim(),
      encrypted_payload: item.encrypted_payload,
      iv: item.iv,
      expires_at: item.expires_at?.trim() || null,
      is_favorite: item.is_favorite ? 1 : 0,
      sort_order: typeof item.sort_order === 'number' ? item.sort_order : 0,
    };
  });

  const stmt = c.env.DB.prepare(
    `INSERT INTO credentials (
       id, service_name, service_url, category, account_label, title,
       encrypted_payload, iv, expires_at, is_favorite, sort_order
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       service_name = excluded.service_name,
       service_url = excluded.service_url,
       category = excluded.category,
       account_label = excluded.account_label,
       title = excluded.title,
       encrypted_payload = excluded.encrypted_payload,
       iv = excluded.iv,
       expires_at = excluded.expires_at,
       is_favorite = excluded.is_favorite,
       sort_order = excluded.sort_order,
       updated_at = CURRENT_TIMESTAMP`
  );

  const chunkSize = 50;
  for (let i = 0; i < normalized.length; i += chunkSize) {
    const chunk = normalized.slice(i, i + chunkSize);
    await c.env.DB.batch(
      chunk.map((item) =>
        stmt.bind(
          item.id,
          item.service_name,
          item.service_url,
          item.category,
          item.account_label,
          item.title,
          item.encrypted_payload,
          item.iv,
          item.expires_at,
          item.is_favorite,
          item.sort_order
        )
      )
    );
  }

  return c.json({ ok: true, count: normalized.length }, 201);
});

app.put('/credentials/:id', async (c) => {
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT * FROM credentials WHERE id = ?')
    .bind(id)
    .first<CredentialRow>();

  if (!existing) {
    return c.json({ error: 'Item not found', code: 'NOT_FOUND' }, 404);
  }

  const body = await c.req.json<Partial<CredentialInput>>();

  const serviceName = body.service_name !== undefined ? body.service_name.trim() : existing.service_name;
  const serviceUrl = body.service_url !== undefined ? (body.service_url?.trim() || null) : existing.service_url;
  const category = body.category !== undefined ? (body.category.trim() || 'Etc') : existing.category;
  const accountLabel = body.account_label !== undefined ? (body.account_label.trim() || 'default') : existing.account_label;
  const title = body.title !== undefined ? body.title.trim() : existing.title;
  const encryptedPayload = body.encrypted_payload !== undefined ? body.encrypted_payload : existing.encrypted_payload;
  const iv = body.iv !== undefined ? body.iv : existing.iv;
  const expiresAt = body.expires_at !== undefined ? (body.expires_at?.trim() || null) : existing.expires_at;
  const isFavorite = body.is_favorite !== undefined ? (body.is_favorite ? 1 : 0) : existing.is_favorite;
  const sortOrder = body.sort_order !== undefined ? body.sort_order : existing.sort_order;

  await c.env.DB.prepare(
    `UPDATE credentials
     SET service_name = ?,
         service_url = ?,
         category = ?,
         account_label = ?,
         title = ?,
         encrypted_payload = ?,
         iv = ?,
         expires_at = ?,
         is_favorite = ?,
         sort_order = ?,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`
  )
    .bind(
      serviceName,
      serviceUrl,
      category,
      accountLabel,
      title,
      encryptedPayload,
      iv,
      expiresAt,
      isFavorite,
      sortOrder,
      id
    )
    .run();

  const updated = await c.env.DB.prepare('SELECT * FROM credentials WHERE id = ?')
    .bind(id)
    .first<CredentialRow>();

  return c.json({ credential: updated });
});

app.delete('/credentials/:id', async (c) => {
  const id = c.req.param('id');
  const result = await c.env.DB.prepare('DELETE FROM credentials WHERE id = ?').bind(id).run();
  if (!result.meta.changes) {
    return c.json({ error: 'Item not found', code: 'NOT_FOUND' }, 404);
  }
  return c.json({ ok: true, id });
});

app.post('/credentials/bulk-delete', async (c) => {
  const body = await c.req.json<{ ids?: string[] }>();
  const ids = Array.isArray(body.ids)
    ? body.ids.map((id) => String(id).trim()).filter(Boolean)
    : [];
  if (ids.length === 0) {
    return c.json({ ok: true, deleted: 0 });
  }

  const stmt = c.env.DB.prepare('DELETE FROM credentials WHERE id = ?');
  const chunkSize = 50;
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize);
    await c.env.DB.batch(chunk.map((id) => stmt.bind(id)));
  }

  return c.json({ ok: true, deleted: ids.length });
});

export const onRequest = handle(app);
