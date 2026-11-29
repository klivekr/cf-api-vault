/**
 * Strict domain/origin parsing and credential field extraction helpers.
 * Never allows substring-spoofed domains (e.g., evil-github.com matching github.com).
 */

export function parseSafeHttpUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isSecureOriginForAutofill(rawTabUrl) {
  const parsed = parseSafeHttpUrl(rawTabUrl);
  if (!parsed) return { allowed: false, isHttps: false, host: '' };
  const host = parsed.hostname.toLowerCase();
  const isLocal = host === 'localhost' || host === '127.0.0.1';
  const isHttps = parsed.protocol === 'https:';
  return {
    allowed: isHttps || isLocal,
    isHttps,
    isLocal,
    host,
    origin: parsed.origin,
  };
}

function normalizeHost(host) {
  return String(host || '').toLowerCase().replace(/^www\./, '');
}

export function extractIgnoredHost(rawUrlOrHost) {
  const parsed = parseSafeHttpUrl(rawUrlOrHost);
  if (!parsed) return '';
  return normalizeHost(parsed.hostname);
}

export function extractTotpField(item) {
  const fields = Array.isArray(item?.fields) ? item.fields : [];
  for (const f of fields) {
    const val = (f.value || '').trim();
    if (!val || f.isMultiline) continue;
    const label = (f.label || '').trim();
    if (
      /^otpauth:\/\/totp\//i.test(val) ||
      /^(totp|otp|2fa|mfa|authenticator|otp[\s_-]?secret|2fa[\s_-]?secret)$/i.test(label)
    ) {
      return { label: label || 'TOTP', value: val };
    }
  }
  return null;
}

/**
 * Computes host match score (0 = no match, 100 = exact match, 60 = legitimate subdomain).
 */
export function scoreHostMatch(tabHost, itemUrlOrHost) {
  const targetParsed = parseSafeHttpUrl(itemUrlOrHost);
  if (!targetParsed) return 0;

  const a = normalizeHost(tabHost);
  const b = normalizeHost(targetParsed.hostname);
  if (!a || !b) return 0;
  if (a === b) return 100;

  // Match legitimate subdomain relationship (e.g. login.example.com <-> example.com)
  // Avoid matching unrelated suffixes or overly generic labels.
  const bParts = b.split('.');
  const aParts = a.split('.');
  if (bParts.length >= 2 && a.endsWith(`.${b}`)) return 70;
  if (aParts.length >= 2 && b.endsWith(`.${a}`)) return 60;
  return 0;
}

export function isBrowserLoginItem(item) {
  if (!item || item.entryType === 'note') return false;
  const tags = Array.isArray(item.tags) ? item.tags.map((t) => String(t).toLowerCase()) : [];
  if (tags.includes('browser-login')) return true;

  const fields = Array.isArray(item.fields) ? item.fields : [];
  const hasExplicitUser = fields.some(
    (f) =>
      !f.isMultiline &&
      (f.value || '').trim() &&
      /^(username|user|email|e-mail|id|account|login|userid|handle)$/i.test((f.label || '').trim())
  );
  const hasExplicitPass = fields.some(
    (f) =>
      !f.isMultiline &&
      (f.value || '').trim() &&
      /^(password|pass|pw|passphrase|pin)$/i.test((f.label || '').trim())
  );
  return hasExplicitUser && hasExplicitPass;
}

export function extractApiSecret(item) {
  const fields = Array.isArray(item?.fields) ? item.fields : [];
  const preferred =
    fields.find(
      (f) =>
        !f.isMultiline &&
        (f.value || '').trim() &&
        /^(api[\s_-]?key|access[\s_-]?token|token|secret[\s_-]?key|secret)$/i.test((f.label || '').trim())
    ) ||
    fields.find((f) => f.isSecret && !f.isMultiline && (f.value || '').trim()) ||
    fields.find((f) => !f.isMultiline && (f.value || '').trim());
  return preferred ? { label: preferred.label || 'Key', value: preferred.value.trim() } : null;
}

export function extractLoginFields(item) {
  const fields = Array.isArray(item?.fields) ? item.fields : [];
  let username = '';
  let password = '';

  for (const f of fields) {
    const label = (f.label || '').trim().toLowerCase();
    const val = (f.value || '').trim();
    if (!val || f.isMultiline) continue;

    if (
      !username &&
      /^(username|user|email|e-mail|id|account|login|userid|handle)$/i.test(label)
    ) {
      username = val;
      continue;
    }
    if (
      !password &&
      (/^(password|pass|pw|passphrase|pin|secret)$/i.test(label) ||
        (f.isSecret && /password|pass|pw/i.test(label)))
    ) {
      password = val;
    }
  }

  // Fallback heuristics if custom labels were used
  if (!username) {
    const u = fields.find(
      (f) => !f.isSecret && !f.isMultiline && (f.value || '').trim() && /(user|mail|login|id)/i.test(f.label || '')
    );
    if (u) username = u.value.trim();
  }
  if (!password) {
    const p = fields.find(
      (f) => f.isSecret && !f.isMultiline && (f.value || '').trim()
    );
    if (p) password = p.value.trim();
  }

  return { username, password };
}

export function matchItemsForTab(items, tabUrl, options = {}) {
  const { includeApi = false } = options;
  const info = isSecureOriginForAutofill(tabUrl);
  if (!info.host) return [];

  const matched = [];
  for (const item of items) {
    if (item.entryType === 'note') continue;
    const isLogin = isBrowserLoginItem(item);
    if (!includeApi && !isLogin) continue;

    const { username, password } = extractLoginFields(item);
    const apiFallback = !isLogin ? extractApiSecret(item) : null;
    if (!username && !password && !apiFallback) continue;

    let bestScore = scoreHostMatch(info.host, item.service_url || '');
    if (bestScore === 0 && item.service_name && item.service_name.includes('.')) {
      bestScore = scoreHostMatch(info.host, item.service_name);
    }
    if (bestScore === 0) {
      for (const f of item.fields || []) {
        if (!f.isSecret && /url|uri|host|domain|site/i.test(f.label || '')) {
          bestScore = Math.max(bestScore, scoreHostMatch(info.host, f.value || ''));
        }
      }
    }

    if (bestScore > 0) {
      matched.push({
        item,
        isLogin,
        score: bestScore,
        username,
        password: password || apiFallback?.value || '',
      });
    }
  }

  matched.sort((a, b) => b.score - a.score || (b.item.is_favorite ? 1 : 0) - (a.item.is_favorite ? 1 : 0));
  return matched;
}
