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

const STRINGS = {
  en: {
    vaultUrl: 'Vault URL (your Cloudflare Pages domain)',
    vaultUrlPh: 'https://vault.example.com',
    useTabOrigin: 'Use active tab URL',
    masterPw: 'Master password',
    pwPh: 'Enter master password',
    unlock: 'Unlock Vault',
    unlocking: 'Deriving keys & decrypting...',
    unlockNote: 'Zero-Knowledge: PBKDF2 + AES-256-GCM keys run locally and stay in RAM only.',
    lock: 'Lock',
    settings: 'Settings',
    back: 'Back',
    syncTooltip: 'Refresh synced items from Vault server',
    syncedOk: 'Synced with Vault server',
    searchPh: 'Search logins & keys... (↑↓ / Enter)',
    tabLogins: 'Logins',
    tabApi: 'API · Keys',
    tabAll: 'All',
    matchesTitle: 'Current site matches',
    savedLoginsTitle: 'Browser logins',
    savedApiTitle: 'API & service keys',
    noMatches: 'No saved logins match this site.',
    noLoginsHint: 'No browser logins saved yet. Import CSV or sync bookmarks in Settings.',
    noApiHint: 'No API keys found.',
    httpWarn: 'Plain HTTP detected. Auto-fill is disabled on non-HTTPS sites for safety.',
    fill: 'Fill',
    insertKey: 'Insert',
    copyId: 'ID',
    copyPw: 'PW',
    copyKey: 'Copy',
    otpLabel: '2FA',
    otpCopy: 'OTP',
    otpFill: 'Fill OTP',
    openWeb: 'Open Web Vault Backup / Settings',
    openShortcuts: 'Set Shortcuts (Alt+Shift+V)',
    popupShortcutTitle: 'Global popup shortcut (Alt+Shift+V)',
    popupShortcutDesc: 'Opens this popup anywhere. Manage ON/OFF or key binding in Browser Shortcuts.',
    quickShortcutTitle: 'Quick Auto-Fill shortcut (Ctrl+Shift+L)',
    quickShortcutDesc: 'Turn ON/OFF one-key credential injection for Ctrl+Shift+L (⌘⇧L).',
    inlineTitle: 'Inline Auto-Fill icon (Optional)',
    inlineDesc: 'Shows a clean lock button inside HTTPS password inputs (skips Vault & ignored sites).',
    savePromptTitle: 'Save & password-update prompt',
    savePromptDesc: 'Detects login/password changes on HTTPS sites and offers encrypted Vault save.',
    includeApiTitle: 'Include API keys in site Auto-Fill',
    includeApiDesc: 'Allow API/Token items with matching URLs to appear in site Auto-Fill & Ctrl+Shift+L.',
    showApiTabTitle: 'Show API · Keys tab in popup',
    showApiTabDesc: 'Keep developer API tokens hidden from popup when turned off.',
    autoClearTitle: '30s clipboard auto-clear',
    autoClearDesc: 'Clears copied secrets from clipboard after 30s while popup stays active.',
    syncSectionTitle: 'Bookmarks Sync & Password CSV Tools',
    syncBookmarksToVault: 'Browser Bookmarks → Vault',
    restoreBookmarksFromVault: 'Vault Bookmarks → Browser',
    exportCsvBtn: 'Export Passwords (.csv)',
    importCsvBtn: 'Import Passwords (.csv)',
    openPwMgrBtn: 'Browser Password Manager',
    csvPwdGuide:
      'Browsers restrict extensions from reading built-in passwords directly. Export CSV from Password Manager, then import above.',
    ignoredTitle: 'Excluded domains (Inline & Save prompt)',
    ignoredEmpty: 'No excluded domains.',
    ignoreThisSite: 'Exclude site',
    ignoredThisSite: 'Excluded (Undo)',
    pendingSaveTitle: 'Save new login?',
    pendingUpdateTitle: 'Update changed password?',
    saveBtn: 'Save',
    updateBtn: 'Update',
    neverBtn: 'Exclude site',
    on: 'ON',
    off: 'OFF',
    copied: 'Copied to clipboard',
    filledOk: 'Filled on active tab',
    shortcutHint: 'Alt+Shift+V · Ctrl+Shift+L · ↑↓ Enter',
    inlineEnabledMsg: 'Inline Auto-Fill enabled',
    inlineDisabledMsg: 'Inline Auto-Fill disabled',
    permDenied: 'Browser permission denied',
    fillFailed: 'Focus an input or open a login page first',
    syncDone: 'Bookmarks synced',
    restoreDone: 'Bookmarks restored to browser',
    noBookmarksInVault: 'No bookmarks found in Vault',
    csvEmpty: 'No browser logins to export',
    csvImported: 'logins imported',
  },
  ko: {
    vaultUrl: '금고 서버 주소 (내 Cloudflare Pages URL)',
    vaultUrlPh: 'https://vault.example.com',
    useTabOrigin: '현재 탭 주소 입력',
    masterPw: '마스터 패스워드',
    pwPh: '마스터 패스워드 입력',
    unlock: '금고 잠금 해제',
    unlocking: '키 파생 및 복호화 중...',
    unlockNote: 'Zero-Knowledge: PBKDF2 + AES-256-GCM 복호화는 메모리(RAM)에서만 수행됩니다.',
    lock: '잠금',
    settings: '설정',
    back: '뒤로',
    syncTooltip: '웹 금고와 최신 목록 동기화',
    syncedOk: '웹 금고와 동기화 완료',
    searchPh: '검색... (↑↓ 이동 · Enter 실행)',
    tabLogins: '웹 로그인',
    tabApi: 'API · 키',
    tabAll: '전체',
    matchesTitle: '현재 사이트 일치 항목',
    savedLoginsTitle: '저장된 웹 로그인',
    savedApiTitle: 'API · 서비스 키',
    noMatches: '현재 도메인과 일치하는 항목이 없습니다.',
    noLoginsHint: '저장된 웹 로그인이 없습니다. 설정에서 CSV 가져오기나 북마크 동기화를 이용하세요.',
    noApiHint: '표시할 API 키가 없습니다.',
    httpWarn: '비암호화 HTTP 페이지입니다. 안전을 위해 자동 채우기가 차단됩니다.',
    fill: '채우기',
    insertKey: '삽입',
    copyId: 'ID',
    copyPw: 'PW',
    copyKey: '복사',
    otpLabel: '2FA',
    otpCopy: 'OTP 복사',
    otpFill: 'OTP 입력',
    openWeb: '웹 금고 백업·가져오기 열기',
    openShortcuts: '단축키 설정 (Alt+Shift+V)',
    popupShortcutTitle: '팝업 열기 전역 단축키 (Alt+Shift+V)',
    popupShortcutDesc: '어느 화면에서나 팝업을 엽니다. 브라우저 단축키 창에서 켜기/끄기·키 변경이 가능합니다.',
    quickShortcutTitle: '빠른 자동 입력 단축키 (Ctrl+Shift+L)',
    quickShortcutDesc: 'Ctrl+Shift+L (⌘⇧L) 원클릭 자동 입력 단축키 사용 여부를 끄거나 켭니다.',
    inlineTitle: '입력창 자동 아이콘 (선택 기능)',
    inlineDesc: 'HTTPS 로그인 입력창 옆에 심플한 자물쇠 버튼을 띄웁니다 (금고·제외 사이트 자동 배제).',
    savePromptTitle: '신규 로그인 · 비밀번호 변경 저장 알림',
    savePromptDesc: '로그인 폼 제출 시 새 계정이나 바뀐 비밀번호를 감지해 암호화 저장을 제안합니다.',
    includeApiTitle: 'API 키도 Auto-Fill 매칭에 포함',
    includeApiDesc: 'URL이 일치하는 API/토큰 항목도 사이트 일치 목록 및 Ctrl+Shift+L 대상으로 포함합니다.',
    showApiTabTitle: '팝업에 API · 키 탭 표시',
    showApiTabDesc: '끄면 팝업에서 웹 로그인만 깔끔하게 보여줍니다.',
    autoClearTitle: '30초 후 클립보드 자동 비우기',
    autoClearDesc: '복사된 비밀값을 30초 뒤 클립보드에서 비워 노출을 줄입니다.',
    syncSectionTitle: '북마크 직접 동기화 · 암호 CSV 도구',
    syncBookmarksToVault: '브라우저 북마크 → 금고 백업',
    restoreBookmarksFromVault: '금고 북마크 → 브라우저 복구',
    exportCsvBtn: '암호 CSV 내보내기 (.csv)',
    importCsvBtn: '암호 CSV 가져오기 (.csv)',
    openPwMgrBtn: '브라우저 암호 관리자 열기',
    csvPwdGuide:
      '보안 정책상 확장앱이 브라우저 내장 암호를 직접 읽을 수 없어, 암호 관리자에서 CSV로 내보낸 뒤 위 [CSV 가져오기]로 연동합니다.',
    ignoredTitle: '자동 아이콘·저장 제외 사이트',
    ignoredEmpty: '제외된 사이트가 없습니다.',
    ignoreThisSite: '이 사이트 제외',
    ignoredThisSite: '제외됨 (해제)',
    pendingSaveTitle: '새 로그인 정보를 금고에 저장할까요?',
    pendingUpdateTitle: '변경된 비밀번호를 금고에 업데이트할까요?',
    saveBtn: '저장',
    updateBtn: '업데이트',
    neverBtn: '이 사이트 제외',
    on: '켜짐',
    off: '꺼짐',
    copied: '클립보드에 복사됨',
    filledOk: '현재 탭에 입력 완료',
    shortcutHint: 'Alt+Shift+V · Ctrl+Shift+L · ↑↓ Enter',
    inlineEnabledMsg: '인라인 자동 아이콘 활성화됨',
    inlineDisabledMsg: '인라인 자동 아이콘 꺼짐 (권한 회수됨)',
    permDenied: '브라우저 권한이 허용되지 않았습니다',
    fillFailed: '입력란을 클릭(포커스)하거나 로그인 화면에서 시도하세요',
    syncDone: '북마크 동기화 완료',
    restoreDone: '브라우저에 북마크 폴더 복구 완료',
    noBookmarksInVault: '금고에 저장된 북마크가 없습니다',
    csvEmpty: '내보낼 웹 로그인 항목이 없습니다',
    csvImported: '건 가져오기 완료',
  },
};

const state = {
  lang: navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en',
  theme: 'dark',
  view: 'main',
  filterTab: 'logins',
  selectedIdx: 0,
  unlocked: false,
  vaultUrl: '',
  vaultTitle: 'cf-vault',
  items: [],
  expiresAtMs: 0,
  lastSyncedMs: 0,
  pendingSave: null,
  inlineEnabled: false,
  savePromptEnabled: true,
  quickAutofillShortcutEnabled: true,
  includeApiInAutofill: false,
  showApiTab: true,
  autoClearClipboard: true,
  ignoredHosts: [],
  search: '',
  activeTab: null,
  error: '',
  loading: false,
  toast: '',
};

let toastTimer = null;
let countdownTimer = null;
let csvInputEl = null;

function t(key) {
  return STRINGS[state.lang]?.[key] || STRINGS.en[key] || key;
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') node.className = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v !== false && v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  for (const child of Array.isArray(children) ? children : [children]) {
    if (child === null || child === undefined) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function showToast(msg) {
  state.toast = msg;
  render();
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    state.toast = '';
    render();
  }, 2200);
}

async function copySecret(text) {
  if (!text) return;
  await navigator.clipboard.writeText(text);
  showToast(t('copied'));
  chrome.runtime.sendMessage({ type: 'TOUCH_ACTIVITY' }).catch(() => {});
  if (state.autoClearClipboard) {
    const copiedValue = text;
    setTimeout(async () => {
      try {
        const cur = await navigator.clipboard.readText();
        if (cur === copiedValue) await navigator.clipboard.writeText('');
      } catch {
        // Ignore if popup already closed
      }
    }, 30000);
  }
}

function formatRemaining(ms) {
  const sec = Math.max(0, Math.floor((ms - Date.now()) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function applyThemeClass() {
  document.documentElement.classList.remove('dark', 'light');
  document.documentElement.classList.add(state.theme);
}

function applyBackendState(res) {
  if (res?.settings) {
    state.vaultUrl = res.settings.vaultUrl || state.vaultUrl;
    state.inlineEnabled = Boolean(res.settings.inlineEnabled);
    state.savePromptEnabled = res.settings.savePromptEnabled !== false;
    state.quickAutofillShortcutEnabled = res.settings.quickAutofillShortcutEnabled !== false;
    state.includeApiInAutofill = Boolean(res.settings.includeApiInAutofill);
    state.showApiTab = res.settings.showApiTab !== false;
    state.autoClearClipboard = res.settings.autoClearClipboard !== false;
    state.ignoredHosts = Array.isArray(res.settings.ignoredHosts) ? res.settings.ignoredHosts : [];
    if (res.settings.lang === 'ko' || res.settings.lang === 'en') state.lang = res.settings.lang;
    if (res.settings.theme === 'light' || res.settings.theme === 'dark') state.theme = res.settings.theme;
  }
  if (!state.showApiTab) state.filterTab = 'logins';
  if (res?.session) {
    state.unlocked = Boolean(res.session.unlocked);
    state.vaultUrl = res.session.vaultUrl || state.vaultUrl;
    state.vaultTitle = res.session.vaultTitle || 'cf-vault';
    state.items = Array.isArray(res.session.items) ? res.session.items : [];
    state.expiresAtMs = res.session.expiresAtMs || 0;
    state.lastSyncedMs = res.session.lastSyncedMs || 0;
    state.pendingSave = res.session.pendingSave || null;
  }
}

async function refreshState(syncIfStale = false) {
  const [res, tabs] = await Promise.all([
    chrome.runtime.sendMessage({ type: 'GET_STATE' }),
    chrome.tabs.query({ active: true, currentWindow: true }),
  ]);

  if (tabs && tabs[0]) state.activeTab = tabs[0];
  applyBackendState(res);

  // Auto-prefill Vault URL when user opens popup on their own Vault page for the first time
  if (!state.unlocked && !state.vaultUrl && state.activeTab?.url) {
    const tabOriginInfo = isSecureOriginForAutofill(state.activeTab.url);
    if (tabOriginInfo.allowed) {
      state.vaultUrl = tabOriginInfo.origin;
    }
  }

  applyThemeClass();
  render();
  void refreshAllTotpDom();

  if (
    syncIfStale &&
    state.unlocked &&
    Date.now() - state.lastSyncedMs > 30_000
  ) {
    const syncRes = await chrome.runtime.sendMessage({ type: 'REFRESH_VAULT' }).catch(() => null);
    if (syncRes?.ok) {
      const fresh = await chrome.runtime.sendMessage({ type: 'GET_STATE' });
      applyBackendState(fresh);
      render();
      void refreshAllTotpDom();
    }
  }
}

async function handleUnlockSubmit(e) {
  e.preventDefault();
  state.error = '';
  const urlVal = document.getElementById('vault-url-input')?.value?.trim() || '';
  const pwVal = document.getElementById('master-pw-input')?.value || '';

  const parsed = parseSafeHttpUrl(urlVal);
  if (!parsed) {
    state.error = 'https:// URL format required';
    render();
    return;
  }

  const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !isLocal) {
    state.error = 'HTTPS is required for remote servers';
    render();
    return;
  }

  const granted = await chrome.permissions.request({ origins: [`${parsed.origin}/*`] });
  if (!granted) {
    state.error = t('permDenied');
    render();
    return;
  }

  state.loading = true;
  state.vaultUrl = parsed.origin;
  render();

  const res = await chrome.runtime.sendMessage({
    type: 'UNLOCK',
    vaultUrl: parsed.origin,
    masterPassword: pwVal,
  });

  state.loading = false;
  if (res?.error || !res?.ok) {
    state.error = res?.error || 'Unlock failed';
    render();
    return;
  }

  await refreshState(false);
}

async function handleFill(itemId, mode = 'login') {
  if (!state.activeTab?.id || !state.activeTab?.url) return;
  const res = await chrome.runtime.sendMessage({
    type: 'FILL_TAB',
    tabId: state.activeTab.id,
    tabUrl: state.activeTab.url,
    itemId,
    mode,
  });
  if (res?.ok) {
    showToast(t('filledOk'));
  } else {
    showToast(res?.reason || res?.error || t('fillFailed'));
  }
}

function detectBrowserUrl(kind) {
  const ua = navigator.userAgent.toLowerCase();
  if (kind === 'shortcuts') {
    if (ua.includes('firefox')) return 'about:addons';
    if (ua.includes('edg/')) return 'edge://extensions/shortcuts';
    if (ua.includes('whale')) return 'whale://extensions/shortcuts';
    return 'chrome://extensions/shortcuts';
  }
  if (ua.includes('firefox')) return 'about:logins';
  if (ua.includes('edg/')) return 'edge://settings/passwords';
  if (ua.includes('whale')) return 'whale://settings/passwords';
  return 'chrome://password-manager/passwords';
}

function parseBrowserCsvText(csvText) {
  const text = String(csvText || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else inQuotes = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') inQuotes = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((c) => c.trim().length > 0)) rows.push(row);
  }
  if (rows.length < 2) return [];

  const hdr = rows[0].map((h) => h.trim().toLowerCase());
  const pick = (names) => names.map((n) => hdr.indexOf(n)).find((idx) => idx !== -1) ?? -1;
  const nameIdx = pick(['name', 'title', 'service']);
  const urlIdx = pick(['url', 'login_uri', 'uri', 'origin', 'website']);
  const userIdx = pick(['username', 'login_username', 'user', 'email', 'account']);
  const passIdx = pick(['password', 'login_password', 'pass']);
  const noteIdx = pick(['note', 'notes', 'memo', 'comment']);
  if (urlIdx === -1 && userIdx === -1 && passIdx === -1) return [];

  const parsed = [];
  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const g = (i) => (i >= 0 && i < cols.length ? cols[i].trim() : '');
    const rawName = g(nameIdx);
    const rawUrl = g(urlIdx);
    const username = g(userIdx);
    const password = g(passIdx);
    const memo = g(noteIdx);
    if (!rawName && !rawUrl && !username && !password) continue;

    const urlObj = parseSafeHttpUrl(rawUrl);
    const serviceUrl = urlObj ? urlObj.origin : '';
    const host = urlObj ? urlObj.hostname.replace(/^www\./, '') : '';
    const serviceName = rawName || host || 'Browser Logins';
    parsed.push({
      service_name: serviceName,
      service_url: serviceUrl,
      title: username ? `${serviceName} (${username})` : serviceName,
      username,
      password,
      memo,
    });
  }
  return parsed;
}

function downloadFileText(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function refreshAllTotpDom() {
  const nodes = document.querySelectorAll('[data-totp-secret]');
  for (const node of nodes) {
    const secret = node.getAttribute('data-totp-secret') || '';
    const res = await generateTotpCode(secret);
    const codeEl = node.querySelector('.totp-code');
    const timerEl = node.querySelector('.totp-timer');
    if (res && codeEl && timerEl) {
      const formatted = res.code.length === 6 ? `${res.code.slice(0, 3)} ${res.code.slice(3)}` : res.code;
      codeEl.textContent = formatted;
      node.setAttribute('data-totp-code', res.code);
      timerEl.textContent = `${res.remainingSeconds}s`;
    }
  }
}

function buildHeader() {
  const actions = [
    el(
      'button',
      {
        type: 'button',
        className: 'pill-btn',
        onClick: async () => {
          state.lang = state.lang === 'ko' ? 'en' : 'ko';
          await chrome.runtime.sendMessage({ type: 'UPDATE_SETTINGS', patch: { lang: state.lang } });
          render();
          void refreshAllTotpDom();
        },
      },
      state.lang.toUpperCase()
    ),
    el(
      'button',
      {
        type: 'button',
        className: 'pill-btn',
        onClick: async () => {
          state.theme = state.theme === 'dark' ? 'light' : 'dark';
          applyThemeClass();
          await chrome.runtime.sendMessage({ type: 'UPDATE_SETTINGS', patch: { theme: state.theme } });
          render();
          void refreshAllTotpDom();
        },
      },
      state.theme === 'dark' ? 'Light' : 'Dark'
    ),
  ];

  if (state.unlocked) {
    actions.push(
      el(
        'button',
        {
          type: 'button',
          className: 'pill-btn',
          title: t('syncTooltip'),
          onClick: async () => {
            const res = await chrome.runtime.sendMessage({ type: 'REFRESH_VAULT' });
            if (res?.ok) {
              await refreshState(false);
              showToast(t('syncedOk'));
            }
          },
        },
        '↻'
      )
    );

    actions.push(
      el(
        'button',
        {
          type: 'button',
          className: 'pill-btn',
          onClick: () => {
            state.view = state.view === 'settings' ? 'main' : 'settings';
            render();
            void refreshAllTotpDom();
          },
        },
        state.view === 'settings' ? t('back') : t('settings')
      )
    );

    actions.push(
      el(
        'button',
        {
          type: 'button',
          className: 'pill-btn',
          onClick: async () => {
            await chrome.runtime.sendMessage({ type: 'LOCK' });
            state.unlocked = false;
            state.items = [];
            state.pendingSave = null;
            state.view = 'main';
            render();
          },
        },
        [
          el('span', { className: 'timer-dot' }),
          el('span', { id: 'lock-timer-text' }, formatRemaining(state.expiresAtMs)),
          el('span', {}, t('lock')),
        ]
      )
    );
  }

  return el('header', { className: 'hdr' }, [
    el('div', { className: 'brand' }, [
      el('img', {
        src: 'icons/icon48.png',
        alt: '',
        width: '18',
        height: '18',
        style: 'border-radius:4px;flex-shrink:0;',
      }),
      el('span', { className: 'brand-title' }, state.unlocked ? state.vaultTitle : 'cf-vault'),
    ]),
    el('div', { className: 'hdr-actions' }, actions),
  ]);
}

function buildUnlockBody() {
  const activeOrigin = state.activeTab?.url ? isSecureOriginForAutofill(state.activeTab.url) : null;
  const form = el('form', { className: 'card', onSubmit: handleUnlockSubmit }, [
    el('div', { style: 'display:flex;align-items:center;justify-content:space-between;margin-bottom:5px;' }, [
      el('label', { className: 'label', for: 'vault-url-input', style: 'margin:0;' }, t('vaultUrl')),
      activeOrigin?.allowed && activeOrigin.origin !== state.vaultUrl
        ? el(
            'button',
            {
              type: 'button',
              className: 'mini-btn',
              onClick: () => {
                const inp = document.getElementById('vault-url-input');
                if (inp) inp.value = activeOrigin.origin;
              },
            },
            t('useTabOrigin')
          )
        : null,
    ]),
    el('input', {
      id: 'vault-url-input',
      type: 'url',
      className: 'input mono',
      placeholder: t('vaultUrlPh'),
      value: state.vaultUrl,
      required: true,
    }),
    el('label', { className: 'label', for: 'master-pw-input', style: 'margin-top:10px;' }, t('masterPw')),
    el('input', {
      id: 'master-pw-input',
      type: 'password',
      className: 'input',
      placeholder: t('pwPh'),
      required: true,
      autofocus: true,
    }),
    state.error ? el('div', { className: 'error-box' }, state.error) : null,
    el(
      'button',
      { type: 'submit', className: 'primary-btn', style: 'margin-top:12px;', disabled: state.loading },
      state.loading ? t('unlocking') : t('unlock')
    ),
  ]);

  return el('div', { className: 'body' }, [
    form,
    el('div', { className: 'notice' }, t('unlockNote')),
  ]);
}

function buildPendingSaveBanner() {
  const cand = state.pendingSave;
  if (!cand) return null;
  return el('div', { className: 'pending-banner' }, [
    el('div', { style: 'font-weight:600;font-size:12px;' }, cand.action === 'update' ? t('pendingUpdateTitle') : t('pendingSaveTitle')),
    el('div', { style: 'font-size:11px;color:var(--secondary);word-break:break-all;' }, `${cand.host}${cand.username ? ` · ${cand.username}` : ''}`),
    el('div', { style: 'display:flex;gap:6px;justify-content:flex-end;' }, [
      el(
        'button',
        {
          type: 'button',
          className: 'mini-btn',
          onClick: async () => {
            await chrome.runtime.sendMessage({ type: 'DISMISS_PENDING_SAVE' });
            await chrome.runtime.sendMessage({ type: 'TOGGLE_IGNORE_HOST', hostOrUrl: cand.host });
            await refreshState(false);
          },
        },
        t('neverBtn')
      ),
      el(
        'button',
        {
          type: 'button',
          className: 'mini-btn',
          onClick: async () => {
            await chrome.runtime.sendMessage({ type: 'DISMISS_PENDING_SAVE' });
            await refreshState(false);
          },
        },
        '×'
      ),
      el(
        'button',
        {
          type: 'button',
          className: 'fill-btn',
          onClick: async () => {
            const res = await chrome.runtime.sendMessage({ type: 'COMMIT_PENDING_SAVE' });
            if (res?.ok) {
              await refreshState(false);
              showToast(t('syncedOk'));
            }
          },
        },
        cand.action === 'update' ? t('updateBtn') : t('saveBtn')
      ),
    ]),
  ]);
}

function buildRow(item, opts) {
  const { isMatch, isLogin, username, password, apiSecret, totpField, canFill, isSelected } = opts;
  const actions = [];

  if (canFill && isMatch && isLogin) {
    actions.push(
      el(
        'button',
        { type: 'button', className: 'fill-btn', onClick: () => void handleFill(item.id, 'login') },
        t('fill')
      )
    );
  } else if (canFill && !isLogin && apiSecret) {
    actions.push(
      el(
        'button',
        { type: 'button', className: 'mini-btn', onClick: () => void handleFill(item.id, 'api_single') },
        t('insertKey')
      )
    );
  }

  if (isLogin) {
    if (username) {
      actions.push(
        el('button', { type: 'button', className: 'mini-btn', onClick: () => void copySecret(username) }, t('copyId'))
      );
    }
    if (password) {
      actions.push(
        el('button', { type: 'button', className: 'mini-btn', onClick: () => void copySecret(password) }, t('copyPw'))
      );
    }
  } else if (apiSecret) {
    actions.push(
      el('button', { type: 'button', className: 'mini-btn', onClick: () => void copySecret(apiSecret.value) }, t('copyKey'))
    );
  }

  const subText = isLogin
    ? username || item.service_url || '—'
    : apiSecret
      ? `${apiSecret.label} · ${item.service_url || item.service_name}`
      : item.service_name;

  const titleText = !item.title
    ? item.service_name || '—'
    : !item.service_name || item.title.toLowerCase().startsWith(item.service_name.toLowerCase())
      ? item.title
      : `${item.service_name} · ${item.title}`;

  const rowHeader = el('div', { style: 'display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;' }, [
    el('div', { className: 'item-meta' }, [
      el('div', { className: 'item-title' }, titleText),
      el('div', { className: 'item-sub' }, subText),
    ]),
    el('div', { className: 'item-actions' }, actions),
  ]);

  const rowChildren = [rowHeader];
  if (totpField) {
    rowChildren.push(
      el(
        'div',
        {
          className: 'totp-row',
          'data-totp-secret': totpField.value,
          'data-totp-code': '',
        },
        [
          el('div', { className: 'totp-left' }, [
            el('span', { style: 'font-size:10px;color:var(--muted);font-weight:600;' }, t('otpLabel')),
            el('span', { className: 'totp-code' }, '••• •••'),
            el('span', { className: 'totp-timer' }, '--s'),
          ]),
          el('div', { style: 'display:flex;gap:4px;' }, [
            el(
              'button',
              {
                type: 'button',
                className: 'mini-btn',
                onClick: async () => {
                  const res = await generateTotpCode(totpField.value);
                  if (res?.code) void copySecret(res.code);
                },
              },
              t('otpCopy')
            ),
            canFill
              ? el(
                  'button',
                  {
                    type: 'button',
                    className: 'mini-btn',
                    onClick: () => void handleFill(item.id, 'totp_single'),
                  },
                  t('otpFill')
                )
              : null,
          ]),
        ]
      )
    );
  }

  return el(
    'div',
    {
      className: `item-row${isSelected ? ' selected' : ''}`,
      style: 'flex-direction:column;align-items:stretch;gap:4px;',
    },
    rowChildren
  );
}

function buildSettingToggle(title, desc, checked, onToggle) {
  return el('div', { className: 'setting-row' }, [
    el('div', { style: 'min-width:0;flex:1;' }, [
      el('div', { style: 'font-weight:600;font-size:12px;' }, title),
      el('div', { style: 'font-size:11px;color:var(--secondary);margin-top:3px;' }, desc),
    ]),
    el(
      'button',
      {
        type: 'button',
        className: 'pill-btn',
        style: checked ? 'border-color:var(--accent);color:var(--accent);' : '',
        onClick: onToggle,
      },
      checked ? t('on') : t('off')
    ),
  ]);
}

function buildSettingsBody() {
  if (!csvInputEl) {
    csvInputEl = document.createElement('input');
    csvInputEl.type = 'file';
    csvInputEl.accept = '.csv,text/csv';
    csvInputEl.style.display = 'none';
    csvInputEl.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const text = await file.text();
      const parsed = parseBrowserCsvText(text);
      if (parsed.length === 0) {
        showToast(t('csvEmpty'));
        return;
      }
      const res = await chrome.runtime.sendMessage({ type: 'IMPORT_PASSWORDS_CSV_ITEMS', items: parsed });
      if (res?.ok) {
        await refreshState(false);
        showToast(`${res.added} ${t('csvImported')}`);
      } else {
        showToast(res?.error || 'CSV import failed');
      }
    });
    document.body.appendChild(csvInputEl);
  }

  return el('div', { className: 'body' }, [
    buildSettingToggle(t('quickShortcutTitle'), t('quickShortcutDesc'), state.quickAutofillShortcutEnabled, async () => {
      state.quickAutofillShortcutEnabled = !state.quickAutofillShortcutEnabled;
      await chrome.runtime.sendMessage({
        type: 'UPDATE_SETTINGS',
        patch: { quickAutofillShortcutEnabled: state.quickAutofillShortcutEnabled },
      });
      render();
    }),

    el('div', { className: 'setting-row' }, [
      el('div', { style: 'min-width:0;flex:1;' }, [
        el('div', { style: 'font-weight:600;font-size:12px;' }, t('popupShortcutTitle')),
        el('div', { style: 'font-size:11px;color:var(--secondary);margin-top:3px;' }, t('popupShortcutDesc')),
      ]),
      el(
        'button',
        {
          type: 'button',
          className: 'pill-btn',
          onClick: () => chrome.tabs.create({ url: detectBrowserUrl('shortcuts') }),
        },
        t('openShortcuts').split('(')[0].trim()
      ),
    ]),

    buildSettingToggle(t('inlineTitle'), t('inlineDesc'), state.inlineEnabled, async () => {
      if (!state.inlineEnabled) {
        const granted = await chrome.permissions.request({ origins: ['https://*/*'] });
        if (!granted) {
          showToast(t('permDenied'));
          return;
        }
        const res = await chrome.runtime.sendMessage({ type: 'SET_INLINE_ENABLED', enabled: true });
        state.inlineEnabled = Boolean(res?.enabled);
        showToast(t('inlineEnabledMsg'));
      } else {
        await chrome.runtime.sendMessage({ type: 'SET_INLINE_ENABLED', enabled: false });
        await chrome.permissions.remove({ origins: ['https://*/*'] }).catch(() => {});
        state.inlineEnabled = false;
        showToast(t('inlineDisabledMsg'));
      }
      render();
    }),

    buildSettingToggle(t('savePromptTitle'), t('savePromptDesc'), state.savePromptEnabled, async () => {
      state.savePromptEnabled = !state.savePromptEnabled;
      await chrome.runtime.sendMessage({
        type: 'UPDATE_SETTINGS',
        patch: { savePromptEnabled: state.savePromptEnabled },
      });
      render();
    }),

    buildSettingToggle(t('includeApiTitle'), t('includeApiDesc'), state.includeApiInAutofill, async () => {
      state.includeApiInAutofill = !state.includeApiInAutofill;
      await chrome.runtime.sendMessage({
        type: 'UPDATE_SETTINGS',
        patch: { includeApiInAutofill: state.includeApiInAutofill },
      });
      render();
    }),

    buildSettingToggle(t('showApiTabTitle'), t('showApiTabDesc'), state.showApiTab, async () => {
      state.showApiTab = !state.showApiTab;
      if (!state.showApiTab) state.filterTab = 'logins';
      await chrome.runtime.sendMessage({
        type: 'UPDATE_SETTINGS',
        patch: { showApiTab: state.showApiTab },
      });
      render();
    }),

    buildSettingToggle(t('autoClearTitle'), t('autoClearDesc'), state.autoClearClipboard, async () => {
      state.autoClearClipboard = !state.autoClearClipboard;
      await chrome.runtime.sendMessage({
        type: 'UPDATE_SETTINGS',
        patch: { autoClearClipboard: state.autoClearClipboard },
      });
      render();
    }),

    // Bookmarks direct sync & Password CSV hub
    el('div', { className: 'sync-card' }, [
      el('div', { style: 'font-weight:600;font-size:12px;' }, t('syncSectionTitle')),
      el('div', { className: 'sync-grid' }, [
        el(
          'button',
          {
            type: 'button',
            className: 'mini-btn',
            style: 'height:32px;justify-content:center;',
            onClick: async () => {
              const granted = await chrome.permissions.request({ permissions: ['bookmarks'] });
              if (!granted) {
                showToast(t('permDenied'));
                return;
              }
              const res = await chrome.runtime.sendMessage({ type: 'SYNC_BOOKMARKS_TO_VAULT' });
              if (res?.ok) {
                await refreshState(false);
                showToast(`${t('syncDone')} (+${res.foldersAdded}/~${res.foldersUpdated})`);
              } else {
                showToast(res?.error || 'Sync failed');
              }
            },
          },
          t('syncBookmarksToVault')
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'mini-btn',
            style: 'height:32px;justify-content:center;',
            onClick: async () => {
              const granted = await chrome.permissions.request({ permissions: ['bookmarks'] });
              if (!granted) {
                showToast(t('permDenied'));
                return;
              }
              const res = await chrome.runtime.sendMessage({ type: 'RESTORE_BOOKMARKS_TO_BROWSER' });
              if (res?.ok) {
                if (res.linksCount === 0) showToast(t('noBookmarksInVault'));
                else showToast(`${t('restoreDone')} (${res.linksCount})`);
              } else {
                showToast(res?.error || 'Restore failed');
              }
            },
          },
          t('restoreBookmarksFromVault')
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'mini-btn',
            style: 'height:32px;justify-content:center;',
            onClick: () => csvInputEl.click(),
          },
          t('importCsvBtn')
        ),
        el(
          'button',
          {
            type: 'button',
            className: 'mini-btn',
            style: 'height:32px;justify-content:center;',
            onClick: async () => {
              const res = await chrome.runtime.sendMessage({ type: 'EXPORT_LOGINS_CSV_DATA' });
              if (res?.ok && res.count > 0) {
                downloadFileText(`cf-vault-passwords-${new Date().toISOString().slice(0, 10)}.csv`, res.csv, 'text/csv;charset=utf-8');
                showToast(`${res.count} exported`);
              } else {
                showToast(t('csvEmpty'));
              }
            },
          },
          t('exportCsvBtn')
        ),
      ]),
      el(
        'button',
        {
          type: 'button',
          className: 'pill-btn',
          style: 'width:100%;height:30px;',
          onClick: () => chrome.tabs.create({ url: detectBrowserUrl('passwords') }),
        },
        t('openPwMgrBtn')
      ),
      el('div', { style: 'font-size:11px;color:var(--muted);line-height:1.45;' }, t('csvPwdGuide')),
    ]),

    // Ignored domains manager
    el('div', { className: 'sync-card' }, [
      el('div', { style: 'font-weight:600;font-size:12px;' }, t('ignoredTitle')),
      state.ignoredHosts.length === 0
        ? el('div', { style: 'font-size:11px;color:var(--muted);' }, t('ignoredEmpty'))
        : el(
            'div',
            { className: 'ignore-list' },
            state.ignoredHosts.map((host) =>
              el('span', { className: 'ignore-chip' }, [
                el('span', {}, host),
                el(
                  'button',
                  {
                    type: 'button',
                    onClick: async () => {
                      const res = await chrome.runtime.sendMessage({ type: 'REMOVE_IGNORE_HOST', host });
                      if (res?.ok) {
                        state.ignoredHosts = res.ignoredHosts;
                        render();
                      }
                    },
                  },
                  '×'
                ),
              ])
            )
          ),
    ]),

    state.vaultUrl
      ? el(
          'button',
          {
            type: 'button',
            className: 'primary-btn',
            onClick: () => chrome.tabs.create({ url: `${state.vaultUrl}/#settings` }),
          },
          t('openWeb')
        )
      : null,
  ]);
}

function getActionableRows(tabUrl, originInfo) {
  const matches = matchItemsForTab(state.items, tabUrl, {
    includeApi: state.includeApiInAutofill,
  });
  const matchedIds = new Set(matches.map((m) => m.item.id));

  const q = state.search.trim().toLowerCase();
  const baseCreds = state.items
    .filter((it) => it.entryType !== 'note')
    .filter((it) => {
      const isLogin = isBrowserLoginItem(it);
      if (state.filterTab === 'logins') return isLogin;
      if (state.filterTab === 'api') return !isLogin;
      return true;
    })
    .filter((it) => {
      if (!q) return true;
      const hay = `${it.service_name} ${it.title} ${it.service_url} ${(it.fields || [])
        .map((f) => `${f.label} ${f.isSecret ? '' : f.value}`)
        .join(' ')}`.toLowerCase();
      return hay.includes(q);
    })
    .slice(0, 25);

  const navActions = [];
  for (const m of matches) {
    navActions.push({
      id: m.item.id,
      type: 'match',
      run: () => (originInfo.allowed ? handleFill(m.item.id, 'login') : copySecret(m.password || m.username)),
    });
  }
  for (const item of baseCreds) {
    if (matchedIds.has(item.id)) continue;
    const isLogin = isBrowserLoginItem(item);
    const { username, password } = extractLoginFields(item);
    const apiSecret = extractApiSecret(item);
    navActions.push({
      id: `list-${item.id}`,
      type: 'list',
      run: () =>
        isLogin
          ? copySecret(password || username)
          : originInfo.allowed && apiSecret
            ? handleFill(item.id, 'api_single')
            : copySecret(apiSecret?.value || ''),
    });
  }

  return { matches, matchedIds, baseCreds, navActions };
}

function buildMainBody() {
  const tabUrl = state.activeTab?.url || '';
  const originInfo = isSecureOriginForAutofill(tabUrl);
  const currentHost = extractIgnoredHost(tabUrl);
  const isCurrentHostIgnored = Boolean(currentHost && state.ignoredHosts.includes(currentHost));
  const { matches, matchedIds, baseCreds, navActions } = getActionableRows(tabUrl, originInfo);

  if (state.selectedIdx >= navActions.length) {
    state.selectedIdx = Math.max(0, navActions.length - 1);
  }

  const searchInput = el('input', {
    type: 'search',
    className: 'input',
    placeholder: t('searchPh'),
    value: state.search,
    autofocus: true,
    onInput: (e) => {
      state.search = e.target.value;
      state.selectedIdx = 0;
      render();
      void refreshAllTotpDom();
      const elAgain = document.querySelector('input[type="search"]');
      if (elAgain) {
        elAgain.focus();
        elAgain.setSelectionRange(state.search.length, state.search.length);
      }
    },
    onKeyDown: (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (navActions.length > 0) {
          state.selectedIdx = (state.selectedIdx + 1) % navActions.length;
          render();
          void refreshAllTotpDom();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (navActions.length > 0) {
          state.selectedIdx = (state.selectedIdx - 1 + navActions.length) % navActions.length;
          render();
          void refreshAllTotpDom();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const selected = navActions[state.selectedIdx];
        if (selected) void selected.run();
      }
    },
  });

  const nodes = [buildPendingSaveBanner(), searchInput].filter(Boolean);

  if (state.showApiTab) {
    const loginCount = state.items.filter((it) => it.entryType !== 'note' && isBrowserLoginItem(it)).length;
    const apiCount = state.items.filter((it) => it.entryType !== 'note' && !isBrowserLoginItem(it)).length;

    nodes.push(
      el('div', { className: 'tabs-row' }, [
        el(
          'button',
          {
            type: 'button',
            className: `tab-btn${state.filterTab === 'logins' ? ' active' : ''}`,
            onClick: () => {
              state.filterTab = 'logins';
              state.selectedIdx = 0;
              render();
              void refreshAllTotpDom();
            },
          },
          `${t('tabLogins')} (${loginCount})`
        ),
        el(
          'button',
          {
            type: 'button',
            className: `tab-btn${state.filterTab === 'api' ? ' active' : ''}`,
            onClick: () => {
              state.filterTab = 'api';
              state.selectedIdx = 0;
              render();
              void refreshAllTotpDom();
            },
          },
          `${t('tabApi')} (${apiCount})`
        ),
        el(
          'button',
          {
            type: 'button',
            className: `tab-btn${state.filterTab === 'all' ? ' active' : ''}`,
            onClick: () => {
              state.filterTab = 'all';
              state.selectedIdx = 0;
              render();
              void refreshAllTotpDom();
            },
          },
          t('tabAll')
        ),
      ])
    );
  }

  if (originInfo.host && !originInfo.allowed) {
    nodes.push(el('div', { className: 'warn-box' }, t('httpWarn')));
  }

  nodes.push(
    el('div', { className: 'section-title' }, [
      el('span', {}, t('matchesTitle')),
      el('span', {}, originInfo.host || '—'),
    ])
  );

  let flatIdx = 0;
  if (matches.length === 0) {
    nodes.push(el('div', { className: 'notice' }, t('noMatches')));
  } else {
    for (const m of matches) {
      const isSelected = flatIdx === state.selectedIdx;
      flatIdx += 1;
      nodes.push(
        buildRow(m.item, {
          isMatch: true,
          isLogin: m.isLogin,
          username: m.username,
          password: m.password,
          apiSecret: extractApiSecret(m.item),
          totpField: extractTotpField(m.item),
          canFill: originInfo.allowed,
          isSelected,
        })
      );
    }
  }

  const listTitle =
    state.filterTab === 'api'
      ? t('savedApiTitle')
      : state.filterTab === 'logins'
        ? t('savedLoginsTitle')
        : t('tabAll');

  nodes.push(
    el('div', { className: 'section-title', style: 'margin-top:4px;' }, [
      el('span', {}, listTitle),
      el('span', {}, String(baseCreds.length)),
    ])
  );

  if (baseCreds.length === 0) {
    nodes.push(
      el(
        'div',
        { className: 'notice' },
        state.filterTab === 'api' ? t('noApiHint') : t('noLoginsHint')
      )
    );
  } else {
    for (const item of baseCreds) {
      const isLogin = isBrowserLoginItem(item);
      const { username, password } = extractLoginFields(item);
      const apiSecret = extractApiSecret(item);
      const totpField = extractTotpField(item);
      if (isLogin && !username && !password && !totpField) continue;
      if (!isLogin && !apiSecret && !totpField) continue;

      const isMatched = matchedIds.has(item.id);
      const isSelected = !isMatched && flatIdx === state.selectedIdx;
      if (!isMatched) flatIdx += 1;

      nodes.push(
        buildRow(item, {
          isMatch: isMatched,
          isLogin,
          username,
          password,
          apiSecret,
          totpField,
          canFill: originInfo.allowed,
          isSelected,
        })
      );
    }
  }

  nodes.push(
    el('div', { className: 'footer-hint' }, [
      el('span', {}, t('shortcutHint')),
      currentHost && state.vaultUrl !== originInfo.origin
        ? el(
            'button',
            {
              type: 'button',
              className: 'mini-btn',
              style: 'height:20px;font-size:10px;',
              onClick: async () => {
                const res = await chrome.runtime.sendMessage({
                  type: 'TOGGLE_IGNORE_HOST',
                  hostOrUrl: currentHost,
                });
                if (res?.ok) {
                  state.ignoredHosts = res.ignoredHosts;
                  render();
                  void refreshAllTotpDom();
                }
              },
            },
            isCurrentHostIgnored ? t('ignoredThisSite') : t('ignoreThisSite')
          )
        : null,
    ])
  );
  return el('div', { className: 'body' }, nodes);
}

function render() {
  const root = document.getElementById('app');
  if (!root) return;
  const children = [
    buildHeader(),
    !state.unlocked
      ? buildUnlockBody()
      : state.view === 'settings'
        ? buildSettingsBody()
        : buildMainBody(),
    state.toast ? el('div', { className: 'toast' }, state.toast) : null,
  ].filter(Boolean);
  root.replaceChildren(...children);
}

if (countdownTimer) clearInterval(countdownTimer);
countdownTimer = setInterval(() => {
  if (!state.unlocked) return;
  const label = document.getElementById('lock-timer-text');
  if (label) label.textContent = formatRemaining(state.expiresAtMs);
  void refreshAllTotpDom();
  if (state.expiresAtMs && Date.now() >= state.expiresAtMs) {
    state.unlocked = false;
    state.items = [];
    render();
  }
}, 1000);

void refreshState(true);
