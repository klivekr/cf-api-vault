/**
 * Optional inline form helper registered ONLY when the user explicitly opts in
 * via Settings ("Enable inline autofill icon on HTTPS sites").
 *
 * Security invariants:
 * - Never receives unlocked vault items automatically; only queries match metadata on user focus/click.
 * - Uses closed Shadow DOM so page scripts cannot inspect or spoof the control.
 * - Never injects into iframes (allFrames: false at registration time).
 */
(() => {
  if (window !== window.top) return;
  if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') return;
  if (window.__cfVaultInlineLoaded) return;
  window.__cfVaultInlineLoaded = true;

  let activeMenuHost = null;

  const removeMenu = () => {
    if (activeMenuHost) {
      activeMenuHost.remove();
      activeMenuHost = null;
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
    return slice.reverse().find((el) => {
      const t = (el.type || 'text').toLowerCase();
      if (!['text', 'email', 'tel', ''].includes(t) || el.disabled || el.readOnly) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }) || null;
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
          .box { width: 252px; background: #151922; color: #f1f5f9; border: 1px solid rgba(226,232,240,0.16);
                 border-radius: 10px; box-shadow: 0 12px 32px rgba(0,0,0,0.45); font-family: system-ui, sans-serif;
                 font-size: 12px; overflow: hidden; }
          .hdr { padding: 8px 10px; border-bottom: 1px solid rgba(226,232,240,0.08); display: flex; justify-content: space-between;
                 color: #94a3b8; font-size: 11px; font-weight: 600; }
          .btn { display: block; width: 100%; text-align: left; background: transparent; border: none; color: inherit;
                 padding: 8px 10px; cursor: pointer; border-bottom: 1px solid rgba(226,232,240,0.06); }
          .btn:last-child { border-bottom: none; }
          .btn:hover { background: #1c222e; }
          .title { font-weight: 600; color: #f1f5f9; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .sub { color: #94a3b8; font-size: 11px; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .msg { padding: 10px; color: #94a3b8; line-height: 1.4; }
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
          msg.textContent = 'Vault locked. Click extension icon to unlock.';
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
    passInput.dataset.cfVaultBound = '1';

    const rect = passInput.getBoundingClientRect();
    if (rect.width < 60 || rect.height < 18) return;

    const badge = document.createElement('div');
    badge.style.position = 'absolute';
    badge.style.zIndex = '2147483646';
    const shadow = badge.attachShadow({ mode: 'closed' });
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = 'cf-vault Auto-Fill';
    btn.textContent = '🔐';
    btn.style.cssText =
      'width:22px;height:22px;border-radius:5px;border:1px solid rgba(56,189,248,0.4);background:#151922;color:#38bdf8;font-size:12px;line-height:20px;padding:0;cursor:pointer;display:flex;align-items:center;justify-content:center;';
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openChooser(passInput);
    });
    shadow.appendChild(btn);

    const positionBadge = () => {
      if (!document.contains(passInput)) {
        badge.remove();
        return;
      }
      const r = passInput.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        badge.style.display = 'none';
        return;
      }
      badge.style.display = 'block';
      badge.style.top = `${window.scrollY + r.top + (r.height - 22) / 2}px`;
      badge.style.left = `${window.scrollX + r.right - 28}px`;
    };

    document.documentElement.appendChild(badge);
    positionBadge();
    window.addEventListener('resize', positionBadge, { passive: true });
    window.addEventListener('scroll', positionBadge, { passive: true });
  };

  const scan = () => {
    document.querySelectorAll('input[type="password"]').forEach(attachBadge);
  };

  scan();
  const observer = new MutationObserver(() => scan());
  observer.observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('click', (e) => {
    if (activeMenuHost && !activeMenuHost.contains(e.target)) {
      removeMenu();
    }
  });
})();
