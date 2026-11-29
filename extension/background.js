import { CANARY_PLAINTEXT, decryptPayload, decryptText, deriveVaultKeys } from './crypto.js';
import { extractLoginFields, isSecureOriginForAutofill, matchItemsForTab, parseSafeHttpUrl } from './matcher.js';
import { fillCredentialsInPage } from './autofill-action.js';

const LOCK_TIMEOUT_MINUTES = 15;
const LOCK_ALARM_NAME = 'cf-vault-idle-lock';
const INLINE_SCRIPT_ID = 'cf-vault-inline-helper';

// Enforce memory-only session storage accessible strictly to trusted extension contexts (background & popup)
chrome.storage.session?.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});

async function getSettings() {
  return chrome.storage.local.get({
    vaultUrl: '',
    inlineEnabled: false,
    autoClearClipboard: true,
    lang: '',
    theme: 'dark',
  });
}

async function getSession() {
  const data = await chrome.storage.session.get({
    unlocked: false,
    vaultUrl: '',
    vaultTitle: 'cf-vault',
    sessionToken: '',
    items: [],
    expiresAtMs: 0,
  });

  if (data.unlocked && data.expiresAtMs && Date.now() >= data.expiresAtMs) {
    await lockVault();
    return { unlocked: false, vaultUrl: '', vaultTitle: 'cf-vault', sessionToken: '', items: [], expiresAtMs: 0 };
  }
  return data;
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

  // Verify local Canary integrity
  const canaryCheck = await decryptText(encryptionKey, statusData.canary_cipher, statusData.canary_iv);
  if (canaryCheck !== CANARY_PLAINTEXT) {
    throw new Error('Canary verification failed');
  }

  // Fetch & decrypt all items strictly inside background memory
  const credRes = await fetch(`${normalizedOrigin}/api/credentials`, {
    headers: {
      Authorization: `Bearer ${sessionToken}`,
      'X-Vault-Client': 'extension',
    },
  });
  if (!credRes.ok) throw new Error('Failed to load encrypted vault items');
  const credJson = await credRes.json();
  const rows = Array.isArray(credJson.credentials) ? credJson.credentials : [];

  const decryptedItems = [];
  for (const row of rows) {
    try {
      const payload = await decryptPayload(encryptionKey, row.encrypted_payload, row.iv);
      decryptedItems.push({
        id: row.id,
        service_name: row.service_name,
        service_url: row.service_url || '',
        title: row.title,
        is_favorite: Boolean(row.is_favorite),
        entryType: payload.entryType || 'credential',
        tags: Array.isArray(payload.tags) ? payload.tags : [],
        fields: Array.isArray(payload.fields) ? payload.fields : [],
      });
    } catch {
      // Skip malformed entry safely
    }
  }

  const expiresAtMs = Date.now() + LOCK_TIMEOUT_MINUTES * 60 * 1000;
  await chrome.storage.local.set({ vaultUrl: normalizedOrigin });
  await chrome.storage.session.set({
    unlocked: true,
    vaultUrl: normalizedOrigin,
    vaultTitle: statusData.vault_title || 'cf-vault',
    sessionToken,
    items: decryptedItems,
    expiresAtMs,
  });

  await chrome.alarms.clear(LOCK_ALARM_NAME);
  chrome.alarms.create(LOCK_ALARM_NAME, { delayInMinutes: LOCK_TIMEOUT_MINUTES });

  return { ok: true, count: decryptedItems.length, vaultTitle: statusData.vault_title || 'cf-vault' };
}

async function fillActiveTabWithItem(tabId, tabUrl, itemId) {
  const session = await getSession();
  if (!session.unlocked) return { ok: false, error: 'LOCKED' };

  const originCheck = isSecureOriginForAutofill(tabUrl);
  if (!originCheck.allowed) {
    return { ok: false, error: 'INSECURE_ORIGIN' };
  }

  const target = session.items.find((i) => i.id === itemId);
  if (!target) return { ok: false, error: 'NOT_FOUND' };

  const domainMatch = matchItemsForTab([target], tabUrl);
  if (domainMatch.length === 0) {
    return { ok: false, error: 'DOMAIN_MISMATCH' };
  }

  const { username, password } = extractLoginFields(target);
  if (!username && !password) return { ok: false, error: 'NO_CREDENTIALS' };

  // Inject strictly into top frame (frameIds: [0]) with origin lock
  const [execResult] = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [0] },
    func: fillCredentialsInPage,
    args: [{ username, password, expectedOrigin: originCheck.origin }],
  });

  await refreshIdleTimer();
  return execResult?.result || { ok: false, error: 'INJECT_FAILED' };
}

// Keyboard command: Ctrl+Shift+L / Cmd+Shift+L auto-fills exact match on active HTTPS tab
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'quick-autofill') return;
  const session = await getSession();
  if (!session.unlocked) return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url) return;

  const originCheck = isSecureOriginForAutofill(tab.url);
  if (!originCheck.allowed) return;

  const matches = matchItemsForTab(session.items, tab.url);
  if (matches.length === 0) return;

  await fillActiveTabWithItem(tab.id, tab.url, matches[0].item.id);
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
          },
        };
      }
      case 'UNLOCK': {
        return await handleUnlock(msg);
      }
      case 'LOCK': {
        await lockVault();
        return { ok: true };
      }
      case 'FILL_TAB': {
        return await fillActiveTabWithItem(msg.tabId, msg.tabUrl, msg.itemId);
      }
      case 'SET_INLINE_ENABLED': {
        await chrome.storage.local.set({ inlineEnabled: Boolean(msg.enabled) });
        return await syncInlineRegistration(Boolean(msg.enabled));
      }
      case 'UPDATE_SETTINGS': {
        await chrome.storage.local.set(msg.patch || {});
        return { ok: true };
      }
      case 'TOUCH_ACTIVITY': {
        await refreshIdleTimer();
        return { ok: true };
      }
      // Used ONLY by optional top-frame inline script
      case 'GET_INLINE_MATCHES': {
        if (sender.frameId !== 0 || !sender.tab?.url) return { locked: true, matches: [] };
        const session = await getSession();
        if (!session.unlocked) return { locked: true, matches: [] };
        const originCheck = isSecureOriginForAutofill(sender.tab.url);
        if (!originCheck.allowed) return { locked: true, matches: [] };

        const matches = matchItemsForTab(session.items, sender.tab.url).map((m) => ({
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

        // Re-verify the requested credential actually belongs to the sender tab's domain!
        const allowedMatches = matchItemsForTab(session.items, sender.tab.url);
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
