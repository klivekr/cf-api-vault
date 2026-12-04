import {
  CANARY_PLAINTEXT,
  decryptPayload,
  decryptText,
  deriveVaultKeys,
  encryptPayload,
  exportEncryptionKeyJwk,
  importEncryptionKeyJwk,
} from './crypto.js';
import {
  extractApiSecret,
  extractIgnoredHost,
  extractLoginFields,
  extractTotpField,
  isBrowserLoginItem,
  isSecureOriginForAutofill,
  matchItemsForTab,
  parseSafeHttpUrl,
} from './matcher.js';
import { generateTotpCode } from './totp.js';
import { fillCredentialsInPage } from './autofill-action.js';

const LOCK_TIMEOUT_MINUTES = 15;
const LOCK_ALARM_NAME = 'cf-vault-idle-lock';
const INLINE_SCRIPT_ID = 'cf-vault-inline-helper';

// Enforce memory-only session storage accessible strictly to trusted extension contexts
chrome.storage.session?.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});

async function getSettings() {
  const raw = await chrome.storage.local.get({
    vaultUrl: '',
    inlineEnabled: false,
    autoClearClipboard: true,
    includeApiInAutofill: false,
    showApiTab: true,
    quickAutofillShortcutEnabled: true,
    savePromptEnabled: true,
    ignoredHosts: [],
    lang: '',
    theme: 'dark',
  });
  return {
    ...raw,
    ignoredHosts: Array.isArray(raw.ignoredHosts)
      ? Array.from(new Set(raw.ignoredHosts.map((h) => String(h).toLowerCase()).filter(Boolean)))
      : [],
  };
}

async function getSession() {
  const data = await chrome.storage.session.get({
    unlocked: false,
    vaultUrl: '',
    vaultTitle: 'cf-vault',
    sessionToken: '',
    encKeyJwk: null,
    items: [],
    expiresAtMs: 0,
    lastSyncedMs: 0,
    pendingSave: null,
  });

  if (data.unlocked && data.expiresAtMs && Date.now() >= data.expiresAtMs) {
    await lockVault();
    return {
      unlocked: false,
      vaultUrl: '',
      vaultTitle: 'cf-vault',
      sessionToken: '',
      encKeyJwk: null,
      items: [],
      expiresAtMs: 0,
      lastSyncedMs: 0,
      pendingSave: null,
    };
  }
  return data;
}

async function getSessionEncKey(session) {
  if (!session?.encKeyJwk) throw new Error('SESSION_KEY_MISSING');
  return importEncryptionKeyJwk(session.encKeyJwk);
}

function normalizeDecryptedRow(row, payload) {
  return {
    id: row.id,
    service_name: row.service_name,
    service_url: row.service_url || '',
    category: row.category || 'Etc',
    account_label: row.account_label || 'default',
    title: row.title,
    expires_at: row.expires_at || '',
    is_favorite: Boolean(row.is_favorite),
    sort_order: typeof row.sort_order === 'number' ? row.sort_order : 0,
    entryType: payload.entryType || 'credential',
    tags: Array.isArray(payload.tags) ? payload.tags : [],
    fields: Array.isArray(payload.fields) ? payload.fields : [],
    checklists: Array.isArray(payload.checklists) ? payload.checklists : [],
    links: Array.isArray(payload.links) ? payload.links : [],
    snippet: typeof payload.snippet === 'string' ? payload.snippet : '',
    snippetIsSecret: typeof payload.snippetIsSecret === 'boolean' ? payload.snippetIsSecret : true,
    memo: typeof payload.memo === 'string' ? payload.memo : '',
    memoIsSecret: Boolean(payload.memoIsSecret),
  };
}

function buildPayloadForEncrypt(item, fieldsOverride = null, linksOverride = null) {
  return {
    entryType: item.entryType === 'note' ? 'note' : 'credential',
    tags: Array.isArray(item.tags) ? item.tags : [],
    fields: fieldsOverride || (Array.isArray(item.fields) ? item.fields : []),
    checklists: Array.isArray(item.checklists) ? item.checklists : [],
    links: linksOverride || (Array.isArray(item.links) ? item.links : []),
    snippet: typeof item.snippet === 'string' ? item.snippet : '',
    snippetIsSecret: item.snippetIsSecret !== false,
    memo: typeof item.memo === 'string' ? item.memo : '',
    memoIsSecret: Boolean(item.memoIsSecret),
  };
}

async function fetchAndDecryptItems(vaultUrl, sessionToken, encryptionKey) {
  const credRes = await fetch(`${vaultUrl}/api/credentials`, {
    headers: {
      Authorization: `Bearer ${sessionToken}`,
      'X-Vault-Client': 'extension',
    },
  });
  if (!credRes.ok) {
    if (credRes.status === 401) {
      await lockVault();
      throw new Error('SESSION_EXPIRED');
    }
    throw new Error('Failed to load encrypted vault items');
  }
  const credJson = await credRes.json();
  const rows = Array.isArray(credJson.credentials) ? credJson.credentials : [];

  const decryptedItems = [];
  for (const row of rows) {
    try {
      const payload = await decryptPayload(encryptionKey, row.encrypted_payload, row.iv);
      decryptedItems.push(normalizeDecryptedRow(row, payload));
    } catch {
      // Skip malformed entry safely
    }
  }
  return decryptedItems;
}

async function updateActionBadge(tab) {
  try {
    const session = await getSession();
    if (!session.unlocked) {
      await chrome.action.setBadgeText({ text: '' });
      return;
    }

    let targetTab = tab;
    if (!targetTab) {
      const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
      targetTab = active;
    }

    if (!targetTab?.url) {
      await chrome.action.setBadgeText({ text: '' });
      return;
    }

    const originCheck = isSecureOriginForAutofill(targetTab.url);
    if (!originCheck.allowed || (session.vaultUrl && originCheck.origin === session.vaultUrl)) {
      await chrome.action.setBadgeText({ text: '' });
      return;
    }

    const settings = await getSettings();
    const matches = matchItemsForTab(session.items, targetTab.url, {
      includeApi: Boolean(settings.includeApiInAutofill),
    });

    await chrome.action.setBadgeBackgroundColor({ color: '#0284c7' });
    await chrome.action.setBadgeText({ text: matches.length > 0 ? String(matches.length) : '' });
  } catch {
    // Ignore badge errors
  }
}

async function refreshIdleTimer() {
  const session = await chrome.storage.session.get({ unlocked: false });
  if (!session.unlocked) return;
  const expiresAtMs = Date.now() + LOCK_TIMEOUT_MINUTES * 60 * 1000;
  await chrome.storage.session.set({ expiresAtMs });
  await chrome.alarms.clear(LOCK_ALARM_NAME);
  chrome.alarms.create(LOCK_ALARM_NAME, { delayInMinutes: LOCK_TIMEOUT_MINUTES });
}

async function lockVault() {
  const session = await chrome.storage.session.get({ vaultUrl: '', sessionToken: '' });
  await chrome.alarms.clear(LOCK_ALARM_NAME);
  await chrome.storage.session.clear();
  await chrome.action.setBadgeText({ text: '' }).catch(() => {});
  if (session.vaultUrl && session.sessionToken) {
    try {
      await fetch(`${session.vaultUrl}/api/vault/lock`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.sessionToken}`,
          'X-Vault-Client': 'extension',
        },
      });
    } catch {
      // Ignore network errors during lock cleanup
    }
  }
}

async function syncInlineRegistration(enabled) {
  try {
    const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [INLINE_SCRIPT_ID] });
    if (!enabled) {
      if (existing.length > 0) {
        await chrome.scripting.unregisterContentScripts({ ids: [INLINE_SCRIPT_ID] });
      }
      return { ok: true, enabled: false };
    }

    const hasPerm = await chrome.permissions.contains({ origins: ['https://*/*'] });
    if (!hasPerm) {
      return { ok: false, enabled: false };
    }

    if (existing.length === 0) {
      await chrome.scripting.registerContentScripts([
        {
          id: INLINE_SCRIPT_ID,
          js: ['inline-content.js'],
          matches: ['https://*/*'],
          runAt: 'document_idle',
          allFrames: false,
        },
      ]);
    }
    return { ok: true, enabled: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to toggle inline script' };
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const settings = await getSettings();
  await syncInlineRegistration(Boolean(settings.inlineEnabled));
  await updateActionBadge();
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
    await updateActionBadge(tab);
  } catch {
    // Ignore
  }
});

chrome.tabs.onUpdated.addListener(async (_tabId, changeInfo, tab) => {
  if (tab.active && (changeInfo.url || changeInfo.status === 'complete')) {
    await updateActionBadge(tab);
  }
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === LOCK_ALARM_NAME) {
    await lockVault();
  }
});

async function handleUnlock({ vaultUrl, masterPassword }) {
  const parsed = parseSafeHttpUrl(vaultUrl);
  if (!parsed) throw new Error('Invalid Vault URL');

  const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !isLocal) {
    throw new Error('HTTPS is required for remote Vault servers');
  }

  const normalizedOrigin = parsed.origin;
  const hasOriginPerm = await chrome.permissions.contains({ origins: [`${normalizedOrigin}/*`] });
  if (!hasOriginPerm) {
    throw new Error('HOST_PERMISSION_REQUIRED');
  }

  const statusRes = await fetch(`${normalizedOrigin}/api/vault/status`, {
    headers: { 'X-Vault-Client': 'extension' },
  });
  if (!statusRes.ok) throw new Error(`Server returned HTTP ${statusRes.status}`);
  const statusData = await statusRes.json();

  if (!statusData.initialized || !statusData.salt) {
    throw new Error('Vault is not initialized yet. Open web vault first to set up.');
  }

  const { authKey, encryptionKey } = await deriveVaultKeys(masterPassword, statusData.salt);

  const unlockRes = await fetch(`${normalizedOrigin}/api/vault/unlock`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Vault-Client': 'extension',
    },
    body: JSON.stringify({ authKey }),
  });

  if (!unlockRes.ok) {
    const errBody = await unlockRes.json().catch(() => ({}));
    throw new Error(errBody.error || 'Incorrect master password');
  }

  const unlockData = await unlockRes.json();
  const sessionToken = unlockData.session_token;
  if (!sessionToken) {
    throw new Error('Vault API did not return an extension session token. Please update your Vault deployment.');
  }

  const canaryCheck = await decryptText(encryptionKey, statusData.canary_cipher, statusData.canary_iv);
  if (canaryCheck !== CANARY_PLAINTEXT) {
    throw new Error('Canary verification failed');
  }

  const decryptedItems = await fetchAndDecryptItems(normalizedOrigin, sessionToken, encryptionKey);
  const encKeyJwk = await exportEncryptionKeyJwk(encryptionKey);
  const expiresAtMs = Date.now() + LOCK_TIMEOUT_MINUTES * 60 * 1000;

  await chrome.storage.local.set({ vaultUrl: normalizedOrigin });
  await chrome.storage.session.set({
    unlocked: true,
    vaultUrl: normalizedOrigin,
    vaultTitle: statusData.vault_title || 'cf-vault',
    sessionToken,
    encKeyJwk,
    items: decryptedItems,
    expiresAtMs,
    lastSyncedMs: Date.now(),
    pendingSave: null,
  });

  await chrome.alarms.clear(LOCK_ALARM_NAME);
  chrome.alarms.create(LOCK_ALARM_NAME, { delayInMinutes: LOCK_TIMEOUT_MINUTES });
  await updateActionBadge();

  return { ok: true, count: decryptedItems.length, vaultTitle: statusData.vault_title || 'cf-vault' };
}

async function handleRefreshVault() {
  const session = await getSession();
  if (!session.unlocked || !session.vaultUrl || !session.sessionToken) {
    return { ok: false, error: 'LOCKED' };
  }
  const encKey = await getSessionEncKey(session);
  const items = await fetchAndDecryptItems(session.vaultUrl, session.sessionToken, encKey);
  await chrome.storage.session.set({ items, lastSyncedMs: Date.now() });
  await refreshIdleTimer();
  await updateActionBadge();
  return { ok: true, count: items.length };
}

async function fillActiveTabWithItem(tabId, tabUrl, itemId, mode = 'login') {
  const session = await getSession();
  if (!session.unlocked) return { ok: false, error: 'LOCKED' };

  const originCheck = isSecureOriginForAutofill(tabUrl);
  if (!originCheck.allowed) {
    return { ok: false, error: 'INSECURE_ORIGIN' };
  }

  const target = session.items.find((i) => i.id === itemId);
  if (!target) return { ok: false, error: 'NOT_FOUND' };

  let argsPayload;
  if (mode === 'totp_single') {
    const totpField = extractTotpField(target);
    if (!totpField) return { ok: false, error: 'NO_TOTP' };
    const generated = await generateTotpCode(totpField.value);
    if (!generated?.code) return { ok: false, error: 'INVALID_TOTP' };
    argsPayload = { singleValue: generated.code, preferOtp: true, expectedOrigin: originCheck.origin };
  } else if (mode === 'api_single') {
    const apiSecret = extractApiSecret(target);
    if (!apiSecret) return { ok: false, error: 'NO_CREDENTIALS' };
    argsPayload = { singleValue: apiSecret.value, expectedOrigin: originCheck.origin };
  } else {
    const settings = await getSettings();
    const domainMatch = matchItemsForTab([target], tabUrl, {
      includeApi: Boolean(settings.includeApiInAutofill) || !isBrowserLoginItem(target),
    });
    if (domainMatch.length === 0) {
      return { ok: false, error: 'DOMAIN_MISMATCH' };
    }
    const { username, password } = extractLoginFields(target);
    const apiFallback = extractApiSecret(target);
    argsPayload = {
      username,
      password: password || apiFallback?.value || '',
      expectedOrigin: originCheck.origin,
    };
  }

  const [execResult] = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [0] },
    func: fillCredentialsInPage,
    args: [argsPayload],
  });

  await refreshIdleTimer();
  return execResult?.result || { ok: false, error: 'INJECT_FAILED' };
}

function makeFieldId() {
  return Math.random().toString(36).slice(2, 10);
}

async function evaluateSaveCandidate(pageUrl, title, username, password) {
  const session = await getSession();
  if (!session.unlocked || !password || password.length < 3) return { action: 'none' };

  const originCheck = isSecureOriginForAutofill(pageUrl);
  if (!originCheck.allowed) return { action: 'none' };
  if (session.vaultUrl && originCheck.origin === session.vaultUrl) return { action: 'none' };

  const settings = await getSettings();
  if (settings.savePromptEnabled === false) return { action: 'none' };
  const host = extractIgnoredHost(pageUrl);
  if (!host || settings.ignoredHosts.includes(host)) return { action: 'none' };

  const matches = matchItemsForTab(session.items, pageUrl, { includeApi: false });
  const cleanUser = (username || '').trim();

  for (const m of matches) {
    const sameUser = !cleanUser || (m.username || '').trim().toLowerCase() === cleanUser.toLowerCase();
    if (sameUser && m.password === password) {
      return { action: 'none' };
    }
    if (sameUser && m.password !== password) {
      const candidate = {
        action: 'update',
        existingId: m.item.id,
        host,
        origin: originCheck.origin,
        pageUrl,
        serviceName: m.item.service_name || host,
        title: m.item.title,
        username: cleanUser || m.username || '',
        password,
        createdAtMs: Date.now(),
      };
      await chrome.storage.session.set({ pendingSave: candidate });
      return { action: 'update', candidate: { ...candidate, password: '' } };
    }
  }

  const cleanTitle = (title || '').trim();
  const serviceName = host.split('.').slice(-2, -1)[0]?.replace(/^\w/, (c) => c.toUpperCase()) || host;
  const candidate = {
    action: 'save',
    existingId: '',
    host,
    origin: originCheck.origin,
    pageUrl,
    serviceName: cleanTitle ? cleanTitle.slice(0, 40) : serviceName,
    title: cleanUser ? `${serviceName} (${cleanUser})` : serviceName,
    username: cleanUser,
    password,
    createdAtMs: Date.now(),
  };
  await chrome.storage.session.set({ pendingSave: candidate });
  return { action: 'save', candidate: { ...candidate, password: '' } };
}

async function commitPendingSave() {
  const session = await getSession();
  if (!session.unlocked || !session.pendingSave) {
    return { ok: false, error: 'NO_PENDING_SAVE' };
  }
  const cand = session.pendingSave;
  if (Date.now() - (cand.createdAtMs || 0) > 120_000) {
    await chrome.storage.session.set({ pendingSave: null });
    return { ok: false, error: 'EXPIRED' };
  }

  const encKey = await getSessionEncKey(session);
  let nextItems = [...session.items];

  if (cand.action === 'update' && cand.existingId) {
    const existing = nextItems.find((i) => i.id === cand.existingId);
    if (!existing) return { ok: false, error: 'NOT_FOUND' };

    const updatedFields = existing.fields.map((f) => ({ ...f }));
    let updatedPass = false;
    for (const f of updatedFields) {
      if (/^(password|pass|pw|passphrase|pin|secret)$/i.test((f.label || '').trim()) || (f.isSecret && /pass|pw/i.test(f.label || ''))) {
        f.value = cand.password;
        updatedPass = true;
        break;
      }
    }
    if (!updatedPass) {
      updatedFields.push({ id: makeFieldId(), label: 'Password', value: cand.password, isSecret: true, isMultiline: false });
    }
    if (cand.username && !updatedFields.some((f) => /^(username|user|email|e-mail|id|account|login)$/i.test((f.label || '').trim()))) {
      updatedFields.unshift({ id: makeFieldId(), label: 'Username', value: cand.username, isSecret: false, isMultiline: false });
    }

    const payload = buildPayloadForEncrypt(existing, updatedFields);
    const { cipher, iv } = await encryptPayload(encKey, payload);
    const res = await fetch(`${session.vaultUrl}/api/credentials/${encodeURIComponent(existing.id)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.sessionToken}`,
        'X-Vault-Client': 'extension',
      },
      body: JSON.stringify({ encrypted_payload: cipher, iv }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const normalized = normalizeDecryptedRow(data.credential, payload);
    nextItems = nextItems.map((it) => (it.id === normalized.id ? normalized : it));
  } else {
    const fields = [];
    if (cand.username) {
      fields.push({ id: makeFieldId(), label: 'Username', value: cand.username, isSecret: false, isMultiline: false });
    }
    fields.push({ id: makeFieldId(), label: 'Password', value: cand.password, isSecret: true, isMultiline: false });

    const payload = {
      entryType: 'credential',
      tags: ['browser-login'],
      fields,
      checklists: [],
      links: [],
      snippet: '',
      snippetIsSecret: true,
      memo: '',
      memoIsSecret: false,
    };
    const { cipher, iv } = await encryptPayload(encKey, payload);
    const res = await fetch(`${session.vaultUrl}/api/credentials`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.sessionToken}`,
        'X-Vault-Client': 'extension',
      },
      body: JSON.stringify({
        service_name: 'Browser Logins',
        service_url: cand.origin,
        category: 'Browser',
        account_label: cand.host || 'default',
        title: cand.title || cand.host,
        encrypted_payload: cipher,
        iv,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data.credential) {
      nextItems.push(normalizeDecryptedRow(data.credential, payload));
    }
  }

  await chrome.storage.session.set({ items: nextItems, pendingSave: null, lastSyncedMs: Date.now() });
  await refreshIdleTimer();
  await updateActionBadge();
  return { ok: true, action: cand.action };
}

async function syncBookmarksToVault() {
  const session = await getSession();
  if (!session.unlocked) return { ok: false, error: 'LOCKED' };
  const hasPerm = await chrome.permissions.contains({ permissions: ['bookmarks'] });
  if (!hasPerm) return { ok: false, error: 'BOOKMARKS_PERMISSION_REQUIRED' };

  const tree = await chrome.bookmarks.getTree();
  const mergedFolders = new Map();

  const walk = (nodes, pathParts) => {
    const directLinks = [];
    for (const node of nodes) {
      if (node.url && /^https?:\/\//i.test(node.url)) {
        directLinks.push({
          id: makeFieldId(),
          label: (node.title || node.url).trim(),
          url: node.url.trim(),
        });
      } else if (Array.isArray(node.children)) {
        const nextPath = node.title ? [...pathParts, node.title] : pathParts;
        walk(node.children, nextPath);
      }
    }
    if (directLinks.length > 0) {
      // Collapse folders deeper than 2 levels so bookmarks stay grouped cleanly
      const collapsedPath =
        pathParts.length > 0 ? pathParts.slice(0, 2).join(' / ') : 'Bookmarks Bar';
      const existing = mergedFolders.get(collapsedPath) || [];
      mergedFolders.set(collapsedPath, [...existing, ...directLinks]);
    }
  };
  walk(tree, []);

  const folderEntries = Array.from(mergedFolders.entries()).map(([folderPath, links]) => ({
    folderPath,
    links,
  }));

  if (folderEntries.length === 0) {
    return { ok: true, foldersAdded: 0, foldersUpdated: 0, totalLinks: 0 };
  }

  const encKey = await getSessionEncKey(session);
  const bulkItems = [];
  let foldersAdded = 0;
  let foldersUpdated = 0;
  let totalLinks = 0;

  for (const folder of folderEntries) {
    totalLinks += folder.links.length;
    const existing = session.items.find(
      (it) =>
        it.entryType === 'note' &&
        (it.tags || []).some((t) => t.toLowerCase() === 'bookmark') &&
        it.title === folder.folderPath
    );

    if (existing) {
      const existingSig = (existing.links || []).map((l) => `${l.label}|${l.url}`).join('\n');
      const newSig = folder.links.map((l) => `${l.label}|${l.url}`).join('\n');
      if (existingSig === newSig) continue;

      const mergedPayload = buildPayloadForEncrypt(existing, existing.fields, folder.links);
      const { cipher, iv } = await encryptPayload(encKey, mergedPayload);
      bulkItems.push({
        id: existing.id,
        service_name: existing.service_name || 'Bookmarks',
        service_url: folder.links[0]?.url || existing.service_url || '',
        category: existing.category || 'Bookmarks',
        account_label: existing.account_label || 'default',
        title: existing.title,
        encrypted_payload: cipher,
        iv,
      });
      foldersUpdated += 1;
    } else {
      const payload = {
        entryType: 'note',
        tags: ['bookmark'],
        fields: [],
        checklists: [],
        links: folder.links,
        snippet: '',
        snippetIsSecret: false,
        memo: `${folder.links.length} bookmarks synced via extension`,
        memoIsSecret: false,
      };
      const { cipher, iv } = await encryptPayload(encKey, payload);
      bulkItems.push({
        service_name: 'Bookmarks',
        service_url: folder.links[0]?.url || '',
        category: 'Bookmarks',
        account_label: 'default',
        title: folder.folderPath,
        encrypted_payload: cipher,
        iv,
      });
      foldersAdded += 1;
    }
  }

  if (bulkItems.length > 0) {
    const res = await fetch(`${session.vaultUrl}/api/credentials/bulk`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.sessionToken}`,
        'X-Vault-Client': 'extension',
      },
      body: JSON.stringify({ items: bulkItems }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await handleRefreshVault();
  }

  return { ok: true, foldersAdded, foldersUpdated, totalLinks };
}

async function restoreBookmarksToBrowser() {
  const session = await getSession();
  if (!session.unlocked) return { ok: false, error: 'LOCKED' };
  const hasPerm = await chrome.permissions.contains({ permissions: ['bookmarks'] });
  if (!hasPerm) return { ok: false, error: 'BOOKMARKS_PERMISSION_REQUIRED' };

  const folders = [];
  for (const item of session.items) {
    const links = (item.links || []).filter((l) => l.url && /^https?:\/\//i.test(l.url.trim()));
    if (links.length === 0) continue;
    folders.push({ name: item.title || item.service_name || 'Bookmarks', links });
  }

  if (folders.length === 0) return { ok: true, foldersCount: 0, linksCount: 0 };

  const stamp = new Date().toISOString().slice(0, 10);
  const rootFolder = await chrome.bookmarks.create({ title: `cf-vault (${stamp})` });
  let linksCount = 0;

  for (const folder of folders) {
    const subFolder = await chrome.bookmarks.create({
      parentId: rootFolder.id,
      title: folder.name,
    });
    for (const lnk of folder.links) {
      await chrome.bookmarks.create({
        parentId: subFolder.id,
        title: (lnk.label || lnk.url).trim(),
        url: lnk.url.trim(),
      });
      linksCount += 1;
    }
  }

  return { ok: true, foldersCount: folders.length, linksCount };
}

function escapeCsvCell(val) {
  const s = String(val || '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function importCsvItems(items) {
  const session = await getSession();
  if (!session.unlocked) return { ok: false, error: 'LOCKED' };
  if (!Array.isArray(items) || items.length === 0) return { ok: true, added: 0 };

  const encKey = await getSessionEncKey(session);
  const existingKeys = new Set(
    session.items
      .filter((it) => isBrowserLoginItem(it))
      .map((it) => {
        const { username, password } = extractLoginFields(it);
        return `${extractIgnoredHost(it.service_url || '')}|${username.toLowerCase()}|${password}`;
      })
  );

  const bulkItems = [];
  for (const row of items) {
    const host = extractIgnoredHost(row.service_url || '');
    const sig = `${host}|${(row.username || '').trim().toLowerCase()}|${row.password || ''}`;
    if (existingKeys.has(sig)) continue;
    existingKeys.add(sig);

    const fields = [];
    if (row.username) {
      fields.push({ id: makeFieldId(), label: 'Username', value: row.username, isSecret: false, isMultiline: false });
    }
    if (row.password) {
      fields.push({ id: makeFieldId(), label: 'Password', value: row.password, isSecret: true, isMultiline: false });
    }
    const payload = {
      entryType: 'credential',
      tags: ['browser-login'],
      fields,
      checklists: [],
      links: [],
      snippet: '',
      snippetIsSecret: true,
      memo: row.memo || '',
      memoIsSecret: false,
    };
    const { cipher, iv } = await encryptPayload(encKey, payload);
    bulkItems.push({
      service_name: 'Browser Logins',
      service_url: row.service_url || '',
      category: 'Browser',
      account_label: host || row.service_name || 'default',
      title: row.title || host || 'Login',
      encrypted_payload: cipher,
      iv,
    });
  }

  if (bulkItems.length > 0) {
    const res = await fetch(`${session.vaultUrl}/api/credentials/bulk`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.sessionToken}`,
        'X-Vault-Client': 'extension',
      },
      body: JSON.stringify({ items: bulkItems }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await handleRefreshVault();
  }

  return { ok: true, added: bulkItems.length, skipped: items.length - bulkItems.length };
}

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'quick-autofill') return;
  const settings = await getSettings();
  if (settings.quickAutofillShortcutEnabled === false) return;

  const session = await getSession();
  if (!session.unlocked) return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) return;

  const originCheck = isSecureOriginForAutofill(tab.url);
  if (!originCheck.allowed) return;
  if (session.vaultUrl && originCheck.origin === session.vaultUrl) return;

  const matches = matchItemsForTab(session.items, tab.url, {
    includeApi: Boolean(settings.includeApiInAutofill),
  });
  if (matches.length === 0) return;

  await fillActiveTabWithItem(tab.id, tab.url, matches[0].item.id, 'login');
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    switch (msg?.type) {
      case 'GET_STATE': {
        const settings = await getSettings();
        const session = await getSession();
        return {
          settings,
          session: {
            unlocked: session.unlocked,
            vaultUrl: session.vaultUrl || settings.vaultUrl,
            vaultTitle: session.vaultTitle,
            items: session.unlocked ? session.items : [],
            expiresAtMs: session.expiresAtMs,
            lastSyncedMs: session.lastSyncedMs || 0,
            pendingSave:
              session.pendingSave && Date.now() - (session.pendingSave.createdAtMs || 0) <= 120_000
                ? { ...session.pendingSave, password: '' }
                : null,
          },
        };
      }
      case 'UNLOCK':
        return await handleUnlock(msg);
      case 'LOCK':
        await lockVault();
        return { ok: true };
      case 'REFRESH_VAULT':
        return await handleRefreshVault();
      case 'FILL_TAB':
        return await fillActiveTabWithItem(msg.tabId, msg.tabUrl, msg.itemId, msg.mode || 'login');
      case 'SET_INLINE_ENABLED':
        await chrome.storage.local.set({ inlineEnabled: Boolean(msg.enabled) });
        return await syncInlineRegistration(Boolean(msg.enabled));
      case 'UPDATE_SETTINGS':
        await chrome.storage.local.set(msg.patch || {});
        await updateActionBadge();
        return { ok: true };
      case 'TOGGLE_IGNORE_HOST': {
        const host = extractIgnoredHost(msg.hostOrUrl || '');
        if (!host) return { ok: false };
        const settings = await getSettings();
        const exists = settings.ignoredHosts.includes(host);
        const nextHosts = exists
          ? settings.ignoredHosts.filter((h) => h !== host)
          : [...settings.ignoredHosts, host];
        await chrome.storage.local.set({ ignoredHosts: nextHosts });
        return { ok: true, ignored: !exists, ignoredHosts: nextHosts };
      }
      case 'REMOVE_IGNORE_HOST': {
        const host = String(msg.host || '').toLowerCase();
        const settings = await getSettings();
        const nextHosts = settings.ignoredHosts.filter((h) => h !== host);
        await chrome.storage.local.set({ ignoredHosts: nextHosts });
        return { ok: true, ignoredHosts: nextHosts };
      }
      case 'TOUCH_ACTIVITY':
        await refreshIdleTimer();
        return { ok: true };
      case 'CHECK_IS_VAULT_ORIGIN': {
        const settings = await getSettings();
        const session = await getSession();
        const configuredOrigin = session.vaultUrl || settings.vaultUrl || '';
        const host = extractIgnoredHost(msg.origin || '');
        const isVaultOrigin = Boolean(configuredOrigin && msg.origin && configuredOrigin === msg.origin);
        const isIgnored = Boolean(host && settings.ignoredHosts.includes(host));
        const pendingSave =
          session.unlocked &&
          session.pendingSave &&
          session.pendingSave.origin === msg.origin &&
          Date.now() - (session.pendingSave.createdAtMs || 0) <= 60_000
            ? { ...session.pendingSave, password: '' }
            : null;
        return {
          isVaultOrigin: isVaultOrigin || isIgnored,
          isActualVaultOrigin: isVaultOrigin,
          isIgnored,
          savePromptEnabled: settings.savePromptEnabled !== false,
          pendingSave,
        };
      }
      case 'CHECK_SAVE_OR_UPDATE_LOGIN': {
        if (sender.frameId !== 0 || !sender.tab?.url) return { action: 'none' };
        return await evaluateSaveCandidate(sender.tab.url, msg.title, msg.username, msg.password);
      }
      case 'COMMIT_PENDING_SAVE':
        return await commitPendingSave();
      case 'DISMISS_PENDING_SAVE':
        await chrome.storage.session.set({ pendingSave: null });
        return { ok: true };
      case 'SYNC_BOOKMARKS_TO_VAULT':
        return await syncBookmarksToVault();
      case 'RESTORE_BOOKMARKS_TO_BROWSER':
        return await restoreBookmarksToBrowser();
      case 'EXPORT_LOGINS_CSV_DATA': {
        const session = await getSession();
        if (!session.unlocked) return { ok: false, error: 'LOCKED' };
        const rows = [['name', 'url', 'username', 'password', 'note']];
        for (const item of session.items) {
          if (!isBrowserLoginItem(item)) continue;
          const { username, password } = extractLoginFields(item);
          if (!username && !password) continue;
          const exportName =
            item.account_label && item.account_label !== 'default'
              ? item.account_label
              : item.service_name === 'Browser Logins'
                ? item.title
                : item.service_name || item.title;
          rows.push([
            exportName,
            item.service_url || '',
            username,
            password,
            item.memo || '',
          ]);
        }
        const count = rows.length - 1;
        return {
          ok: true,
          count,
          csv: count > 0 ? rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n') : '',
        };
      }
      case 'IMPORT_PASSWORDS_CSV_ITEMS':
        return await importCsvItems(msg.items);
      case 'GET_INLINE_MATCHES': {
        if (sender.frameId !== 0 || !sender.tab?.url) return { locked: true, matches: [] };
        const session = await getSession();
        if (!session.unlocked) return { locked: true, matches: [] };
        const originCheck = isSecureOriginForAutofill(sender.tab.url);
        if (!originCheck.allowed) return { locked: true, matches: [] };

        const settings = await getSettings();
        const matches = matchItemsForTab(session.items, sender.tab.url, {
          includeApi: Boolean(settings.includeApiInAutofill),
        }).map((m) => ({
          id: m.item.id,
          title: m.item.title,
          service_name: m.item.service_name,
          usernameHint: m.username ? m.username.replace(/^(.{2}).*(@.*)$/, '$1***$2') : '',
        }));
        return { locked: false, matches };
      }
      case 'FETCH_SINGLE_CREDENTIAL_FOR_INLINE': {
        if (sender.frameId !== 0 || !sender.tab?.url) return { ok: false };
        const session = await getSession();
        if (!session.unlocked) return { ok: false };
        const originCheck = isSecureOriginForAutofill(sender.tab.url);
        if (!originCheck.allowed) return { ok: false };

        const settings = await getSettings();
        const allowedMatches = matchItemsForTab(session.items, sender.tab.url, {
          includeApi: Boolean(settings.includeApiInAutofill),
        });
        const match = allowedMatches.find((m) => m.item.id === msg.id);
        if (!match) return { ok: false };

        await refreshIdleTimer();
        return { ok: true, username: match.username, password: match.password };
      }
      default:
        return { error: 'UNKNOWN_MESSAGE' };
    }
  })()
    .then(sendResponse)
    .catch((err) => sendResponse({ error: err instanceof Error ? err.message : 'Unexpected error' }));

  return true;
});
