/**
 * Self-contained DOM autofill executor injected strictly into top-frame (frameIds: [0])
 * upon explicit user gesture (button click or Ctrl+Shift+L shortcut).
 */
export function fillCredentialsInPage(payload) {
  if (!payload || typeof payload !== 'object') return { ok: false, reason: 'INVALID_PAYLOAD' };
  const { username, password, singleValue, preferOtp, expectedOrigin } = payload;

  // Defense against TOCTOU navigation hijacking
  if (expectedOrigin && window.location.origin !== expectedOrigin) {
    return { ok: false, reason: 'ORIGIN_MISMATCH' };
  }

  const isVisible = (el) => {
    if (!el || el.disabled || el.readOnly) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  // Use native HTMLInputElement value setter so React / Vue / Angular controlled inputs update cleanly
  const nativeInputSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value'
  )?.set;

  const setNativeValue = (input, val) => {
    if (!input) return;
    input.focus({ preventScroll: true });
    if (nativeInputSetter) {
      nativeInputSetter.call(input, val);
    } else {
      input.value = val;
    }
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  if (singleValue) {
    const active = document.activeElement;
    if (active && active.tagName === 'INPUT' && isVisible(active)) {
      setNativeValue(active, singleValue);
      return { ok: true, filledCount: 1 };
    }
    if (preferOtp) {
      const otpInput = Array.from(document.querySelectorAll('input')).find((el) => {
        if (!isVisible(el)) return false;
        const hint = `${el.autocomplete || ''} ${el.name || ''} ${el.id || ''} ${el.placeholder || ''} ${el.inputMode || ''}`.toLowerCase();
        return /one-time-code|otp|totp|2fa|mfa|token|passcode/.test(hint);
      });
      if (otpInput) {
        setNativeValue(otpInput, singleValue);
        return { ok: true, filledCount: 1 };
      }
    }
    const visiblePass = Array.from(document.querySelectorAll('input')).find(
      (el) => isVisible(el) && el.type === 'password'
    );
    if (visiblePass) {
      setNativeValue(visiblePass, singleValue);
      return { ok: true, filledCount: 1 };
    }
    return { ok: false, reason: 'NO_FOCUSED_INPUT' };
  }

  const allInputs = Array.from(document.querySelectorAll('input')).filter(isVisible);
  const passwordInputs = allInputs.filter(
    (el) => el.type === 'password' || /pass|pwd|pw/i.test(el.autocomplete || '')
  );

  let targetPass = passwordInputs[0] || null;
  let targetUser = null;

  const isLikelyUserInput = (el) => {
    const type = (el.type || 'text').toLowerCase();
    if (!['text', 'email', 'tel', ''].includes(type)) return false;
    if (el === targetPass) return false;
    const attrHint = `${el.autocomplete || ''} ${el.name || ''} ${el.id || ''} ${el.placeholder || ''}`.toLowerCase();
    if (/search|otp|code|captcha|coupon|promo/i.test(attrHint)) return false;
    return true;
  };

  if (targetPass) {
    // Prefer a visible username/email input inside the same <form>, just preceding targetPass
    const scopeRoot = targetPass.form || document;
    const scopeInputs = Array.from(scopeRoot.querySelectorAll('input')).filter(isVisible);
    const passIdx = scopeInputs.indexOf(targetPass);
    const candidates = (passIdx > 0 ? scopeInputs.slice(0, passIdx) : scopeInputs).filter(
      isLikelyUserInput
    );
    targetUser =
      candidates.reverse().find((el) =>
        /user|mail|login|id|account|auth/i.test(
          `${el.autocomplete || ''} ${el.name || ''} ${el.id || ''} ${el.type || ''}`
        )
      ) ||
      candidates[0] ||
      null;
  } else {
    // Single-step username page (e.g., Google/Microsoft step-1 login)
    const activeEl = document.activeElement;
    if (activeEl && activeEl.tagName === 'INPUT' && isVisible(activeEl) && isLikelyUserInput(activeEl)) {
      targetUser = activeEl;
    } else {
      targetUser = allInputs.find(
        (el) =>
          isLikelyUserInput(el) &&
          /user|mail|login|id|account/i.test(
            `${el.autocomplete || ''} ${el.name || ''} ${el.id || ''} ${el.type || ''}`
          )
      ) || allInputs.find(isLikelyUserInput) || null;
    }
  }

  let filledCount = 0;
  if (targetUser && username) {
    setNativeValue(targetUser, username);
    filledCount += 1;
  }
  if (targetPass && password) {
    setNativeValue(targetPass, password);
    filledCount += 1;
  }

  if (filledCount === 0) {
    return { ok: false, reason: 'NO_LOGIN_INPUT_FOUND' };
  }
  return { ok: true, filledCount };
}
