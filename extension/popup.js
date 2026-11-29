import {
  extractApiSecret,
  extractLoginFields,
  isBrowserLoginItem,
  isSecureOriginForAutofill,
  matchItemsForTab,
  parseSafeHttpUrl,
} from './matcher.js';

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
    searchPh: 'Search logins & keys... (↑↓ / Enter)',
    tabLogins: 'Logins',
    tabApi: 'API · Keys',
    tabAll: 'All',
    matchesTitle: 'Current site matches',
    savedLoginsTitle: 'Browser logins',
    savedApiTitle: 'API & service keys',
    noMatches: 'No saved logins match this site.',
    noLoginsHint: 'No browser logins saved yet. Import CSV or add logins in Web Vault.',
    noApiHint: 'No API keys found.',
    httpWarn: 'Plain HTTP detected. Auto-fill is disabled on non-HTTPS sites for safety.',
    fill: 'Fill',
    insertKey: 'Insert',
    copyId: 'ID',
    copyPw: 'PW',
    copyKey: 'Copy',
    openWeb: 'Open Web Vault',
    openShortcuts: 'Change Browser Shortcuts',
    inlineTitle: 'Inline Auto-Fill icon (Optional)',
    inlineDesc: 'Shows a clean lock button inside HTTPS password inputs (skips your Vault site).',
    includeApiTitle: 'Include API keys in site Auto-Fill',
    includeApiDesc: 'Allow API/Token items with matching URLs to appear in site Auto-Fill & Ctrl+Shift+L.',
    showApiTabTitle: 'Show API · Keys tab in popup',
    showApiTabDesc: 'Keep developer API tokens hidden from popup when turned off.',
    autoClearTitle: '30s clipboard auto-clear',
    autoClearDesc: 'Clears copied secrets from clipboard after 30s while popup stays active.',
    on: 'ON',
    off: 'OFF',
    copied: 'Copied to clipboard',
    filledOk: 'Filled on active tab',
    shortcutHint: 'Quick Fill: Ctrl+Shift+L (⌘⇧L) · ↑↓ + Enter',
    inlineEnabledMsg: 'Inline Auto-Fill enabled',
    inlineDisabledMsg: 'Inline Auto-Fill disabled',
    permDenied: 'Host permission denied by user',
    fillFailed: 'Focus an input or open a login page first',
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
    searchPh: '검색... (↑↓ 이동 · Enter 실행)',
    tabLogins: '웹 로그인',
    tabApi: 'API · 키',
    tabAll: '전체',
    matchesTitle: '현재 사이트 일치 항목',
    savedLoginsTitle: '저장된 웹 로그인',
    savedApiTitle: 'API · 서비스 키',
    noMatches: '현재 도메인과 일치하는 항목이 없습니다.',
    noLoginsHint: '저장된 웹 로그인이 없습니다. 웹 금고에서 CSV를 가져오거나 추가하세요.',
    noApiHint: '표시할 API 키가 없습니다.',
    httpWarn: '비암호화 HTTP 페이지입니다. 안전을 위해 자동 채우기가 차단됩니다.',
    fill: '채우기',
    insertKey: '삽입',
    copyId: 'ID',
    copyPw: 'PW',
    copyKey: '복사',
    openWeb: '웹 금고 열기',
    openShortcuts: '브라우저 단축키 설정 열기',
    inlineTitle: '입력창 자동 아이콘 (선택 기능)',
    inlineDesc: 'HTTPS 로그인 입력창 옆에 심플한 자물쇠 버튼을 띄웁니다 (금고 사이트 제외).',
    includeApiTitle: 'API 키도 Auto-Fill 매칭에 포함',
    includeApiDesc: 'URL이 일치하는 API/토큰 항목도 사이트 일치 목록 및 Ctrl+Shift+L 대상으로 포함합니다.',
    showApiTabTitle: '팝업에 API · 키 탭 표시',
    showApiTabDesc: '끄면 팝업에서 웹 로그인만 깔끔하게 보여줍니다.',
    autoClearTitle: '30초 후 클립보드 자동 비우기',
    autoClearDesc: '복사된 비밀값을 30초 뒤 클립보드에서 비워 노출을 줄입니다.',
    on: '켜짐',
    off: '꺼짐',
    copied: '클립보드에 복사됨',
    filledOk: '현재 탭에 입력 완료',
    shortcutHint: '단축키: Ctrl+Shift+L (⌘⇧L) · ↑↓ + Enter',
    inlineEnabledMsg: '인라인 자동 아이콘 활성화됨',
    inlineDisabledMsg: '인라인 자동 아이콘 꺼짐 (권한 회수됨)',
    permDenied: '브라우저 권한이 허용되지 않았습니다',
    fillFailed: '입력란을 클릭(포커스)하거나 로그인 화면에서 시도하세요',
  },
};

const state = {
  lang: navigator.language.toLowerCase().startsWith('ko') ? 'ko' : 'en',
  theme: 'dark',
  view: 'main',
  filterTab: 'logins', // 'logins' | 'api' | 'all'
  selectedIdx: 0,
  unlocked: false,
  vaultUrl: '',
  vaultTitle: 'cf-vault',
  items: [],
  expiresAtMs: 0,
  inlineEnabled: false,
  includeApiInAutofill: false,
  showApiTab: true,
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
    state.includeApiInAutofill = Boolean(res.settings.includeApiInAutofill);
    state.showApiTab = res.settings.showApiTab !== false;
    state.autoClearClipboard = res.settings.autoClearClipboard !== false;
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

function buildRow(item, opts) {
  const { isMatch, isLogin, username, password, apiSecret, canFill, isSelected } = opts;
  const actions = [];

  if (canFill && isMatch) {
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
        {
          type: 'button',
          className: 'mini-btn',
          onClick: () => void handleFill(item.id, 'api_single'),
        },
        t('insertKey')
      )
    );
  }

  if (isLogin) {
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
  } else if (apiSecret) {
    actions.push(
      el(
        'button',
        { type: 'button', className: 'mini-btn', onClick: () => void copySecret(apiSecret.value) },
        t('copyKey')
      )
    );
  }

  const subText = isLogin
    ? username || item.service_url || '—'
    : apiSecret
      ? `${apiSecret.label} · ${item.service_url || item.service_name}`
      : item.service_name;

  const titleText =
    item.title && item.title !== item.service_name
      ? `${item.service_name} · ${item.title}`
      : item.service_name || item.title || '—';

  return el('div', { className: `item-row${isSelected ? ' selected' : ''}` }, [
    el('div', { className: 'item-meta' }, [
      el('div', { className: 'item-title' }, titleText),
      el('div', { className: 'item-sub' }, subText),
    ]),
    el('div', { className: 'item-actions' }, actions),
  ]);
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
  return el('div', { className: 'body' }, [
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
    el(
      'button',
      {
        type: 'button',
        className: 'pill-btn',
        style: 'width:100%;height:34px;',
        onClick: () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }),
      },
      t('openShortcuts')
    ),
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
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (navActions.length > 0) {
          state.selectedIdx = (state.selectedIdx - 1 + navActions.length) % navActions.length;
          render();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const selected = navActions[state.selectedIdx];
        if (selected) void selected.run();
      }
    },
  });

  const nodes = [searchInput];

  if (state.showApiTab) {
    const loginCount = state.items.filter((i) => i.entryType !== 'note' && isBrowserLoginItem(i)).length;
    const apiCount = state.items.filter((i) => i.entryType !== 'note' && !isBrowserLoginItem(i)).length;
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
            },
          },
          t('tabAll')
        ),
      ])
    );
  }

  if (tabUrl.startsWith('http://') && !originInfo.isLocal) {
    nodes.push(el('div', { className: 'error-box' }, t('httpWarn')));
  }

  let flatIdx = 0;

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
      const isSelected = flatIdx === state.selectedIdx;
      flatIdx += 1;
      nodes.push(
        buildRow(m.item, {
          isMatch: true,
          isLogin: m.isLogin,
          username: m.username,
          password: m.password,
          apiSecret: extractApiSecret(m.item),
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
      if (isLogin && !username && !password) continue;
      if (!isLogin && !apiSecret) continue;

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
          canFill: originInfo.allowed,
          isSelected,
        })
      );
    }
  }

  nodes.push(el('div', { className: 'footer-hint' }, [el('span', {}, t('shortcutHint'))]));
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
  if (state.expiresAtMs && Date.now() >= state.expiresAtMs) {
    state.unlocked = false;
    state.items = [];
    render();
  }
}, 1000);

void refreshState();
