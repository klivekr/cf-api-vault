import { extractLoginFields, isSecureOriginForAutofill, matchItemsForTab, parseSafeHttpUrl } from './matcher.js';

const STRINGS = {
  en: {
    vaultUrl: 'Vault URL (your Cloudflare Pages domain)',
    vaultUrlPh: 'https://vault.example.com',
    masterPw: 'Master password',
    pwPh: 'Enter master password',
    unlock: 'Unlock Vault',
    unlocking: 'Deriving keys & decrypting...',
    unlockNote: 'Zero-Knowledge: PBKDF2 + AES-256-GCM keys run locally and stay in RAM only.',
    lock: 'Lock',
    settings: 'Settings',
    back: 'Back',
    searchPh: 'Search logins & keys...',
    matchesTitle: 'Current tab matches',
    allTitle: 'All credentials',
    noMatches: 'No saved logins match this domain.',
    httpWarn: 'Plain HTTP detected. Auto-fill is disabled on non-HTTPS sites for safety.',
    fill: 'Fill',
    copyId: 'ID',
    copyPw: 'PW',
    openWeb: 'Open Vault',
    inlineTitle: 'Inline Auto-Fill icon (Optional)',
    inlineDesc: 'Shows a 🔐 button inside HTTPS password inputs. Requires granting optional https://*/* access.',
    autoClearTitle: '30s clipboard auto-clear',
    autoClearDesc: 'Clears copied passwords from clipboard after 30s while popup is active.',
    on: 'ON',
    off: 'OFF',
    copied: 'Copied to clipboard',
    filledOk: 'Credentials filled on active tab',
    shortcutHint: 'Quick fill: Ctrl+Shift+L (⌘⇧L)',
    inlineEnabledMsg: 'Inline Auto-Fill enabled',
    inlineDisabledMsg: 'Inline Auto-Fill disabled',
    permDenied: 'Host permission denied by user',
    fillFailed: 'No visible login inputs found on page',
  },
  ko: {
    vaultUrl: '금고 서버 주소 (내 Cloudflare Pages URL)',
    vaultUrlPh: 'https://vault.example.com',
    masterPw: '마스터 패스워드',
    pwPh: '마스터 패스워드 입력',
    unlock: '금고 잠금 해제',
    unlocking: '키 파생 및 복호화 중...',
    unlockNote: 'Zero-Knowledge: PBKDF2 + AES-256-GCM 복호화는 메모리(RAM)에서만 수행됩니다.',
    lock: '잠금',
    settings: '설정',
    back: '뒤로',
    searchPh: '로그인 · API 키 검색...',
    matchesTitle: '현재 사이트 일치 항목',
    allTitle: '전체 자격증명',
    noMatches: '현재 도메인과 일치하는 계정이 없습니다.',
    httpWarn: '비암호화 HTTP 페이지입니다. 안전을 위해 자동 채우기가 차단됩니다.',
    fill: '채우기',
    copyId: 'ID',
    copyPw: 'PW',
    openWeb: '웹 금고 열기',
    inlineTitle: '입력창 자동 아이콘 (선택 기능)',
    inlineDesc: 'HTTPS 로그인 폼 옆에 🔐 버튼을 띄웁니다. 켜면 선택적 https://*/* 권한을 요청합니다.',
    autoClearTitle: '30초 후 클립보드 자동 비우기',
    autoClearDesc: '복사된 비밀번호를 30초 뒤 클립보드에서 비워 노출을 줄입니다.',
    on: '켜짐',
    off: '꺼짐',
    copied: '클립보드에 복사됨',
    filledOk: '현재 탭에 자동 입력 완료',
    shortcutHint: '빠른 입력 단축키: Ctrl+Shift+L (⌘⇧L)',
    inlineEnabledMsg: '인라인 자동 아이콘 활성화됨',
    inlineDisabledMsg: '인라인 자동 아이콘 꺼짐 (권한 회수됨)',
    permDenied: '브라우저 권한이 허용되지 않았습니다',
    fillFailed: '현재 화면에서 로그인 입력란을 찾지 못했습니다',
  },
};

const state = {
  lang: navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en',
  theme: 'dark',
  view: 'main', // 'main' | 'settings'
  unlocked: false,
  vaultUrl: '',
  vaultTitle: 'cf-vault',
  items: [],
  expiresAtMs: 0,
  inlineEnabled: false,
  autoClearClipboard: true,
  search: '',
  activeTab: null,
  error: '',
  loading: false,
  toast: '',
};

let toastTimer = null;
let countdownTimer = null;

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
  }, 1800);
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

async function refreshState() {
  const [res, tabs] = await Promise.all([
    chrome.runtime.sendMessage({ type: 'GET_STATE' }),
    chrome.tabs.query({ active: true, currentWindow: true }),
  ]);

  if (tabs && tabs[0]) state.activeTab = tabs[0];
  if (res?.settings) {
    state.vaultUrl = res.settings.vaultUrl || state.vaultUrl;
    state.inlineEnabled = Boolean(res.settings.inlineEnabled);
    state.autoClearClipboard = res.settings.autoClearClipboard !== false;
    if (res.settings.lang === 'ko' || res.settings.lang === 'en') state.lang = res.settings.lang;
    if (res.settings.theme === 'light' || res.settings.theme === 'dark') state.theme = res.settings.theme;
  }
  if (res?.session) {
    state.unlocked = Boolean(res.session.unlocked);
    state.vaultUrl = res.session.vaultUrl || state.vaultUrl;
    state.vaultTitle = res.session.vaultTitle || 'cf-vault';
    state.items = Array.isArray(res.session.items) ? res.session.items : [];
    state.expiresAtMs = res.session.expiresAtMs || 0;
  }
  applyThemeClass();
  render();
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

  // Request permission strictly for the single Vault server origin entered by the user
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

  await refreshState();
}

async function handleFill(itemId) {
  if (!state.activeTab?.id || !state.activeTab?.url) return;
  const res = await chrome.runtime.sendMessage({
    type: 'FILL_TAB',
    tabId: state.activeTab.id,
    tabUrl: state.activeTab.url,
    itemId,
  });
  if (res?.ok) {
    showToast(t('filledOk'));
  } else {
    showToast(res?.reason || res?.error || t('fillFailed'));
  }
}

function buildHeader() {
  const actions = [];

  actions.push(
    el(
      'button',
      {
        type: 'button',
        className: 'pill-btn',
        onClick: async () => {
          state.lang = state.lang === 'ko' ? 'en' : 'ko';
          await chrome.runtime.sendMessage({ type: 'UPDATE_SETTINGS', patch: { lang: state.lang } });
          render();
        },
      },
      state.lang.toUpperCase()
    )
  );

  actions.push(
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
        },
      },
      state.theme === 'dark' ? '☀️' : '🌙'
    )
  );

  if (state.unlocked) {
    actions.push(
      el(
        'button',
        {
          type: 'button',
          className: 'pill-btn',
          onClick: () => {
            state.view = state.view === 'settings' ? 'main' : 'settings';
            render();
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
            state.view = 'main';
            render();
          },
        },
        [
          el('span', { className: 'timer-dot' }),
          el('span', { id: 'lock-timer-text' }, formatRemaining(state.expiresAtMs)),
          el('span', {}, '🔒'),
        ]
      )
    );
  }

  return el('header', { className: 'hdr' }, [
    el('div', { className: 'brand' }, [
      el('span', {}, '🛡️'),
      el('span', { className: 'brand-title' }, state.unlocked ? state.vaultTitle : 'cf-vault'),
    ]),
    el('div', { className: 'hdr-actions' }, actions),
  ]);
}

function buildUnlockBody() {
  const form = el('form', { className: 'card', onSubmit: handleUnlockSubmit }, [
    el('div', { style: 'margin-bottom: 10px;' }, [
      el('label', { className: 'label', for: 'vault-url-input' }, t('vaultUrl')),
      el('input', {
        id: 'vault-url-input',
        type: 'url',
        className: 'input mono',
        placeholder: t('vaultUrlPh'),
        value: state.vaultUrl,
        required: true,
      }),
    ]),
    el('div', { style: 'margin-bottom: 12px;' }, [
      el('label', { className: 'label', for: 'master-pw-input' }, t('masterPw')),
      el('input', {
        id: 'master-pw-input',
        type: 'password',
        className: 'input mono',
        placeholder: t('pwPh'),
        required: true,
        autofocus: true,
      }),
    ]),
    state.error ? el('div', { className: 'error-box', style: 'margin-bottom: 10px;' }, state.error) : null,
    el(
      'button',
      { type: 'submit', className: 'primary-btn', disabled: state.loading },
      state.loading ? t('unlocking') : t('unlock')
    ),
  ]);

  return el('div', { className: 'body' }, [
    el('div', { className: 'notice' }, t('unlockNote')),
    form,
    el('div', { className: 'footer-hint' }, [
      el('span', {}, 'activeTab · Zero-Knowledge'),
      el('span', {}, 'AES-256-GCM'),
    ]),
  ]);
}

function buildCredentialRow(item, username, password, canFill, isMatch) {
  const actions = [];
  if (canFill && isMatch) {
    actions.push(
      el(
        'button',
        { type: 'button', className: 'fill-btn', onClick: () => void handleFill(item.id) },
        t('fill')
      )
    );
  }
  if (username) {
    actions.push(
      el(
        'button',
        { type: 'button', className: 'mini-btn', onClick: () => void copySecret(username) },
        t('copyId')
      )
    );
  }
  if (password) {
    actions.push(
      el(
        'button',
        { type: 'button', className: 'mini-btn', onClick: () => void copySecret(password) },
        t('copyPw')
      )
    );
  }

  return el('div', { className: 'item-row' }, [
    el('div', { className: 'item-meta' }, [
      el('div', { className: 'item-title' }, `${item.service_name} · ${item.title}`),
      el('div', { className: 'item-sub' }, username || item.service_url || '—'),
    ]),
    el('div', { className: 'item-actions' }, actions),
  ]);
}

function buildSettingsBody() {
  return el('div', { className: 'body' }, [
    el('div', { className: 'setting-row' }, [
      el('div', {}, [
        el('div', { style: 'font-weight:600;font-size:12px;' }, t('inlineTitle')),
        el('div', { style: 'font-size:11px;color:var(--secondary);margin-top:3px;' }, t('inlineDesc')),
      ]),
      el(
        'button',
        {
          type: 'button',
          className: 'pill-btn',
          style: state.inlineEnabled ? 'border-color:var(--accent);color:var(--accent);' : '',
          onClick: async () => {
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
          },
        },
        state.inlineEnabled ? t('on') : t('off')
      ),
    ]),
    el('div', { className: 'setting-row' }, [
      el('div', {}, [
        el('div', { style: 'font-weight:600;font-size:12px;' }, t('autoClearTitle')),
        el('div', { style: 'font-size:11px;color:var(--secondary);margin-top:3px;' }, t('autoClearDesc')),
      ]),
      el(
        'button',
        {
          type: 'button',
          className: 'pill-btn',
          style: state.autoClearClipboard ? 'border-color:var(--accent);color:var(--accent);' : '',
          onClick: async () => {
            state.autoClearClipboard = !state.autoClearClipboard;
            await chrome.runtime.sendMessage({
              type: 'UPDATE_SETTINGS',
              patch: { autoClearClipboard: state.autoClearClipboard },
            });
            render();
          },
        },
        state.autoClearClipboard ? t('on') : t('off')
      ),
    ]),
    state.vaultUrl
      ? el(
          'button',
          {
            type: 'button',
            className: 'primary-btn',
            onClick: () => chrome.tabs.create({ url: state.vaultUrl }),
          },
          t('openWeb')
        )
      : null,
  ]);
}

function buildMainBody() {
  const tabUrl = state.activeTab?.url || '';
  const originInfo = isSecureOriginForAutofill(tabUrl);
  const matches = matchItemsForTab(state.items, tabUrl);
  const matchedIds = new Set(matches.map((m) => m.item.id));

  const searchInput = el('input', {
    type: 'search',
    className: 'input',
    placeholder: t('searchPh'),
    value: state.search,
    onInput: (e) => {
      state.search = e.target.value;
      render();
      const elAgain = document.querySelector('input[type="search"]');
      if (elAgain) {
        elAgain.focus();
        elAgain.setSelectionRange(state.search.length, state.search.length);
      }
    },
  });

  const nodes = [searchInput];

  if (tabUrl.startsWith('http://') && !originInfo.isLocal) {
    nodes.push(el('div', { className: 'error-box' }, t('httpWarn')));
  }

  // Matches section
  nodes.push(
    el('div', { className: 'section-title' }, [
      el('span', {}, t('matchesTitle')),
      el('span', {}, originInfo.host || '—'),
    ])
  );

  if (matches.length === 0) {
    nodes.push(el('div', { className: 'notice' }, t('noMatches')));
  } else {
    for (const m of matches) {
      nodes.push(buildCredentialRow(m.item, m.username, m.password, originInfo.allowed, true));
    }
  }

  // Filtered all items
  const q = state.search.trim().toLowerCase();
  const credList = state.items
    .filter((it) => it.entryType !== 'note')
    .filter((it) => {
      if (!q) return true;
      const hay = `${it.service_name} ${it.title} ${it.service_url} ${(it.fields || []).map((f) => `${f.label} ${f.isSecret ? '' : f.value}`).join(' ')}`.toLowerCase();
      return hay.includes(q);
    })
    .slice(0, 20);

  nodes.push(
    el('div', { className: 'section-title', style: 'margin-top:4px;' }, [
      el('span', {}, t('allTitle')),
      el('span', {}, String(state.items.filter((i) => i.entryType !== 'note').length)),
    ])
  );

  for (const item of credList) {
    const { username, password } = extractLoginFields(item);
    if (!username && !password) continue;
    nodes.push(buildCredentialRow(item, username, password, originInfo.allowed, matchedIds.has(item.id)));
  }

  nodes.push(
    el('div', { className: 'footer-hint' }, [
      el('span', {}, t('shortcutHint')),
    ])
  );

  return el('div', { className: 'body' }, nodes);
}

function render() {
  const root = document.getElementById('app');
  if (!root) return;
  root.replaceChildren(
    buildHeader(),
    !state.unlocked
      ? buildUnlockBody()
      : state.view === 'settings'
        ? buildSettingsBody()
        : buildMainBody(),
    state.toast ? el('div', { className: 'toast' }, state.toast) : null
  );
}

if (countdownTimer) clearInterval(countdownTimer);
countdownTimer = setInterval(() => {
  if (!state.unlocked) return;
  const label = document.getElementById('lock-timer-text');
  if (label) label.textContent = formatRemaining(state.expiresAtMs);
  if (state.expiresAtMs && Date.now() >= state.expiresAtMs) {
    state.unlocked = false;
    state.items = [];
    render();
  }
}, 1000);

void refreshState();
