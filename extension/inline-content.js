/**
 * Optional inline form helper registered ONLY when the user explicitly opts in
 * via Settings ("Enable inline autofill icon on HTTPS sites").
 *
 * Security & cleanup invariants:
 * - Never injects on the user's own Vault server origin or user-ignored domains.
 * - Never receives unlocked vault items; queries match metadata only on click.
 * - Immediately cleans up orphaned badges on SPA route transitions / logins.
 * - Offers non-intrusive Save/Update login prompt on form submit when unlocked.
 */
(() => {
  if (window !== window.top) return;
  if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') return;
  if (window.__cfVaultInlineLoaded) return;
  window.__cfVaultInlineLoaded = true;

  let activeMenuHost = null;
  let activeSaveBannerHost = null;
  const boundEntries = new Set(); // { passInput, badge }

  const removeMenu = () => {
    if (activeMenuHost) {
      activeMenuHost.remove();
      activeMenuHost = null;
    }
  };

  const removeSaveBanner = () => {
    if (activeSaveBannerHost) {
      activeSaveBannerHost.remove();
      activeSaveBannerHost = null;
    }
  };

  const destroyAllBadges = () => {
    removeMenu();
    for (const entry of Array.from(boundEntries)) {
      entry.badge.remove();
      delete entry.passInput.dataset.cfVaultBound;
      boundEntries.delete(entry);
    }
  };

  const isVisible = (el) => {
    if (!el || !el.isConnected || el.disabled || el.readOnly) return false;
    const style = window.getComputedStyle(el);
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      parseFloat(style.opacity || '1') === 0
    ) {
      return false;
    }
    const r = el.getBoundingClientRect();
    return r.width >= 60 && r.height >= 18;
  };

  const cleanupAndReposition = () => {
    for (const entry of Array.from(boundEntries)) {
      if (!entry.passInput.isConnected || !isVisible(entry.passInput) || entry.passInput.type !== 'password') {
        entry.badge.remove();
        delete entry.passInput.dataset.cfVaultBound;
        boundEntries.delete(entry);
        continue;
      }
      const r = entry.passInput.getBoundingClientRect();
      entry.badge.style.display = 'block';
      entry.badge.style.top = `${window.scrollY + r.top + (r.height - 20) / 2}px`;
      entry.badge.style.left = `${window.scrollX + r.right - 28}px`;
    }
  };

  const setNativeValue = (input, value) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
    input.focus({ preventScroll: true });
    if (setter) setter.call(input, value);
    else input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const findAssociatedUsernameInput = (passInput) => {
    const root = passInput.form || document;
    const inputs = Array.from(root.querySelectorAll('input'));
    const idx = inputs.indexOf(passInput);
    const slice = idx > 0 ? inputs.slice(0, idx) : inputs;
    return (
      slice
        .reverse()
        .find((el) => {
          const t = (el.type || 'text').toLowerCase();
          if (!['text', 'email', 'tel', ''].includes(t) || el.disabled || el.readOnly) return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        }) || null
    );
  };

  const createMinimalKeySvg = () => {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '13');
    svg.setAttribute('height', '13');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', '#334155');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');

    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('x', '5');
    rect.setAttribute('y', '11');
    rect.setAttribute('width', '14');
    rect.setAttribute('height', '10');
    rect.setAttribute('rx', '2');

    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M8 11V7a4 4 0 0 1 8 0v4');

    svg.append(rect, path);
    return svg;
  };

  const showSaveBanner = (action, candidate) => {
    removeSaveBanner();
    const isKo = (navigator.language || '').toLowerCase().startsWith('ko');
    const host = document.createElement('div');
    host.dataset.cfVaultSaveBanner = '1';
    host.style.position = 'fixed';
    host.style.top = '14px';
    host.style.right = '14px';
    host.style.zIndex = '2147483647';

    const shadow = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = `
      .card { width: 292px; background: #ffffff; color: #0f172a; border: 1px solid rgba(15,23,42,0.16);
              border-radius: 12px; box-shadow: 0 14px 36px rgba(15,23,42,0.18); font-family: system-ui, sans-serif;
              font-size: 12px; padding: 12px; }
      .top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
      .brand { font-weight: 700; font-size: 12px; color: #0f172a; }
      .close { border: none; background: transparent; color: #64748b; cursor: pointer; font-size: 14px; }
      .desc { color: #334155; line-height: 1.45; margin-bottom: 10px; }
      .meta { font-family: ui-monospace, monospace; font-size: 11px; color: #64748b; margin-top: 3px; word-break: break-all; }
      .actions { display: flex; gap: 6px; justify-content: flex-end; }
      .btn { height: 28px; padding: 0 10px; border-radius: 7px; border: 1px solid rgba(15,23,42,0.16);
             background: #f8fafc; color: #334155; font-size: 11px; font-weight: 600; cursor: pointer; white-space: nowrap; }
      .btn:hover { background: #f1f5f9; }
      .primary { background: #0f172a; color: #ffffff; border-color: #0f172a; }
      .primary:hover { background: #1e293b; }
    `;
    shadow.appendChild(style);

    const card = document.createElement('div');
    card.className = 'card';

    const top = document.createElement('div');
    top.className = 'top';
    const brand = document.createElement('span');
    brand.className = 'brand';
    brand.textContent =
      action === 'update'
        ? isKo
          ? 'cf-vault 비밀번호 변경 감지'
          : 'cf-vault Update Password?'
        : isKo
          ? 'cf-vault 로그인 저장'
          : 'Save Login to cf-vault?';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'close';
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'DISMISS_PENDING_SAVE' }, () => {});
      removeSaveBanner();
    });
    top.append(brand, closeBtn);

    const desc = document.createElement('div');
    desc.className = 'desc';
    desc.textContent =
      action === 'update'
        ? isKo
          ? `${candidate.host} 계정의 새 비밀번호를 금고에 업데이트할까요?`
          : `Update stored password for ${candidate.host}?`
        : isKo
          ? `${candidate.host} 로그인 정보를 암호화해 금고에 저장할까요?`
          : `Save new credentials for ${candidate.host}?`;
    if (candidate.username) {
      const meta = document.createElement('div');
      meta.className = 'meta';
      meta.textContent = candidate.username;
      desc.appendChild(meta);
    }

    const actions = document.createElement('div');
    actions.className = 'actions';

    const neverBtn = document.createElement('button');
    neverBtn.type = 'button';
    neverBtn.className = 'btn';
    neverBtn.textContent = isKo ? '이 사이트 제외' : 'Never';
    neverBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'DISMISS_PENDING_SAVE' }, () => {});
      chrome.runtime.sendMessage({ type: 'TOGGLE_IGNORE_HOST', hostOrUrl: window.location.origin }, () => {});
      destroyAllBadges();
      removeSaveBanner();
    });

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'btn primary';
    saveBtn.textContent =
      action === 'update' ? (isKo ? '업데이트' : 'Update') : isKo ? '저장' : 'Save';
    saveBtn.addEventListener('click', () => {
      saveBtn.disabled = true;
      chrome.runtime.sendMessage({ type: 'COMMIT_PENDING_SAVE' }, (res) => {
        if (res?.ok) {
          removeSaveBanner();
        } else {
          saveBtn.disabled = false;
        }
      });
    });

    actions.append(neverBtn, saveBtn);
    card.append(top, desc, actions);
    shadow.appendChild(card);
    document.documentElement.appendChild(host);
    activeSaveBannerHost = host;
  };

  const openChooser = (targetInput) => {
    removeMenu();
    chrome.runtime.sendMessage(
      { type: 'GET_INLINE_MATCHES', pageUrl: window.location.href },
      (res) => {
        if (chrome.runtime.lastError || !res) return;

        const rect = targetInput.getBoundingClientRect();
        const host = document.createElement('div');
        host.style.position = 'fixed';
        host.style.top = `${Math.min(window.innerHeight - 180, rect.bottom + 6)}px`;
        host.style.left = `${Math.max(8, Math.min(window.innerWidth - 260, rect.left))}px`;
        host.style.zIndex = '2147483647';

        const shadow = host.attachShadow({ mode: 'closed' });
        const style = document.createElement('style');
        style.textContent = `
          .box { width: 252px; background: #ffffff; color: #0f172a; border: 1px solid rgba(15,23,42,0.14);
                 border-radius: 10px; box-shadow: 0 12px 30px rgba(15,23,42,0.16); font-family: system-ui, sans-serif;
                 font-size: 12px; overflow: hidden; }
          .hdr { padding: 8px 10px; border-bottom: 1px solid rgba(15,23,42,0.08); display: flex; justify-content: space-between;
                 color: #64748b; font-size: 11px; font-weight: 600; background: #f8fafc; }
          .btn { display: block; width: 100%; text-align: left; background: transparent; border: none; color: inherit;
                 padding: 8px 10px; cursor: pointer; border-bottom: 1px solid rgba(15,23,42,0.06); }
          .btn:last-child { border-bottom: none; }
          .btn:hover { background: #f1f5f9; }
          .title { font-weight: 600; color: #0f172a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .sub { color: #64748b; font-size: 11px; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .msg { padding: 10px; color: #64748b; line-height: 1.4; }
        `;
        shadow.appendChild(style);

        const box = document.createElement('div');
        box.className = 'box';

        const hdr = document.createElement('div');
        hdr.className = 'hdr';
        const brand = document.createElement('span');
        brand.textContent = 'cf-vault';
        const closeBtn = document.createElement('span');
        closeBtn.textContent = '×';
        closeBtn.style.cursor = 'pointer';
        closeBtn.addEventListener('click', removeMenu);
        hdr.append(brand, closeBtn);
        box.appendChild(hdr);

        if (res.locked) {
          const msg = document.createElement('div');
          msg.className = 'msg';
          msg.textContent = 'Vault locked. Click toolbar icon to unlock.';
          box.appendChild(msg);
        } else if (!Array.isArray(res.matches) || res.matches.length === 0) {
          const msg = document.createElement('div');
          msg.className = 'msg';
          msg.textContent = 'No matching credentials for this domain.';
          box.appendChild(msg);
        } else {
          for (const m of res.matches.slice(0, 5)) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn';
            const titleEl = document.createElement('div');
            titleEl.className = 'title';
            titleEl.textContent = m.title || m.service_name;
            const subEl = document.createElement('div');
            subEl.className = 'sub';
            subEl.textContent = m.usernameHint || m.service_name;
            btn.append(titleEl, subEl);
            btn.addEventListener('click', () => {
              chrome.runtime.sendMessage(
                { type: 'FETCH_SINGLE_CREDENTIAL_FOR_INLINE', id: m.id, pageUrl: window.location.href },
                (credRes) => {
                  if (credRes?.ok) {
                    const userInput =
                      targetInput.type === 'password'
                        ? findAssociatedUsernameInput(targetInput)
                        : targetInput;
                    if (userInput && credRes.username) setNativeValue(userInput, credRes.username);
                    if (targetInput.type === 'password' && credRes.password) {
                      setNativeValue(targetInput, credRes.password);
                    }
                  }
                  removeMenu();
                }
              );
            });
            box.appendChild(btn);
          }
        }

        shadow.appendChild(box);
        document.documentElement.appendChild(host);
        activeMenuHost = host;
      }
    );
  };

  const attachBadge = (passInput) => {
    if (passInput.dataset.cfVaultBound) return;
    if (!isVisible(passInput)) return;
    const ph = (passInput.placeholder || '').toLowerCase();
    const ac = (passInput.autocomplete || '').toLowerCase();
    if (ac === 'new-password' && ph.includes('8')) return;

    passInput.dataset.cfVaultBound = '1';

    const badge = document.createElement('div');
    badge.style.position = 'absolute';
    badge.style.zIndex = '2147483646';
    const shadow = badge.attachShadow({ mode: 'closed' });
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = 'cf-vault Auto-Fill';
    btn.style.cssText =
      'width:22px;height:20px;border-radius:5px;border:1px solid rgba(15,23,42,0.16);background:rgba(255,255,255,0.92);padding:0;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 2px rgba(15,23,42,0.08);';
    btn.appendChild(createMinimalKeySvg());
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openChooser(passInput);
    });
    shadow.appendChild(btn);

    document.documentElement.appendChild(badge);
    boundEntries.add({ passInput, badge });
    cleanupAndReposition();
  };

  const scan = () => {
    cleanupAndReposition();
    document.querySelectorAll('input[type="password"]').forEach(attachBadge);
  };

  let lastSubmittedSig = '';
  const inspectFormSubmit = (formOrContainer) => {
    const root = formOrContainer || document;
    const passInputs = Array.from(root.querySelectorAll('input[type="password"]')).filter(
      (el) => (el.value || '').length >= 3
    );
    if (passInputs.length === 0) return;

    const passInput = passInputs[passInputs.length - 1];
    const password = passInput.value;
    const userInput = findAssociatedUsernameInput(passInput);
    const username = (userInput?.value || '').trim();
    const sig = `${username}|${password}`;
    if (!sig || sig === lastSubmittedSig) return;
    lastSubmittedSig = sig;
    window.setTimeout(() => {
      lastSubmittedSig = '';
    }, 3000);

    chrome.runtime.sendMessage(
      {
        type: 'CHECK_SAVE_OR_UPDATE_LOGIN',
        pageUrl: window.location.href,
        title: document.title,
        username,
        password,
      },
      (res) => {
        if (chrome.runtime.lastError || !res) return;
        if ((res.action === 'save' || res.action === 'update') && res.candidate) {
          showSaveBanner(res.action, res.candidate);
        }
      }
    );
  };

  chrome.runtime.sendMessage({ type: 'CHECK_IS_VAULT_ORIGIN', origin: window.location.origin }, (res) => {
    if (chrome.runtime.lastError || res?.isVaultOrigin) return;

    if (res?.pendingSave) {
      showSaveBanner(res.pendingSave.action, res.pendingSave);
    }

    scan();
    const observer = new MutationObserver(() => {
      removeMenu();
      scan();
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'hidden', 'type'],
    });

    if (res?.savePromptEnabled !== false) {
      document.addEventListener(
        'submit',
        (e) => {
          inspectFormSubmit(e.target instanceof HTMLFormElement ? e.target : document);
        },
        true
      );
      document.addEventListener(
        'click',
        (e) => {
          const btn = e.target instanceof Element ? e.target.closest('button, input[type="submit"]') : null;
          if (!btn) return;
          const btnType = (btn.getAttribute('type') || '').toLowerCase();
          if (btnType === 'button') return;
          inspectFormSubmit(btn.closest('form') || document);
        },
        true
      );
    }

    window.addEventListener('resize', cleanupAndReposition, { passive: true });
    window.addEventListener('scroll', cleanupAndReposition, { passive: true });
    window.addEventListener('popstate', () => {
      removeMenu();
      scan();
    });
    window.addEventListener('hashchange', () => {
      removeMenu();
      scan();
    });
    window.setInterval(() => {
      if (boundEntries.size > 0) cleanupAndReposition();
    }, 600);

    document.addEventListener('click', (e) => {
      if (activeMenuHost && !activeMenuHost.contains(e.target)) {
        removeMenu();
      }
    });
  });
})();
