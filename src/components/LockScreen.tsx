import React, { useState } from 'react';
import { Eye, EyeOff, Globe, KeyRound, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { useTheme } from '../context/ThemeContext';
import { useVault } from '../context/VaultContext';
import { SUPPORTED_LANGUAGES, type LocaleCode } from '../lib/i18n';

export const LockScreen: React.FC = () => {
  const { phase, vaultTitle, setupVault, unlockVault, error: contextError } = useVault();
  const { theme, toggleTheme } = useTheme();
  const { locale, setLocale, t } = useI18n();
  const isSetup = phase === 'setup';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!password) {
      setLocalError(t('errPwRequired'));
      return;
    }

    if (isSetup) {
      if (password.length < 8) {
        setLocalError(t('errPwMin8'));
        return;
      }
      if (password !== confirmPassword) {
        setLocalError(t('errPwMismatch'));
        return;
      }
    }

    try {
      setSubmitting(true);
      if (isSetup) {
        await setupVault(password);
      } else {
        await unlockVault(password);
      }
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : t('errAuthFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = localError || contextError;

  return (
    <div className="vault-dot-grid flex min-h-screen items-center justify-center bg-vault-bg px-4 py-12 text-vault-text">
      <div className="animate-vault-enter w-full max-w-[448px] rounded-2xl border border-vault-hairline-strong bg-vault-card p-6 shadow-vault-float">
        {/* Flat Identity Header */}
        <div className="mb-6 flex items-center justify-between gap-2 border-b border-vault-hairline pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-vault-hairline bg-vault-raised text-vault-text">
              <ShieldCheck className="h-5 w-5" strokeWidth={1.5} />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-medium tracking-tight text-vault-text">
                {vaultTitle}
              </h1>
              <p className="truncate text-xs text-vault-muted">{t('vaultTagline')}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {/* Compact Language Selector */}
            <div className="relative flex h-8 items-center rounded-lg border border-vault-hairline bg-vault-raised px-2">
              <Globe className="mr-1 h-3.5 w-3.5 text-vault-muted" strokeWidth={1.5} />
              <select
                value={locale}
                onChange={(e) => setLocale(e.target.value as LocaleCode)}
                aria-label={t('languageLabel')}
                className="bg-transparent font-mono text-xs text-vault-text outline-none"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option
                    key={lang.code}
                    value={lang.code}
                    className="bg-vault-card text-vault-text"
                  >
                    {lang.short}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? t('switchToLight') : t('switchToDark')}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-vault-hairline bg-vault-raised text-vault-secondary transition-colors duration-150 ease-vault hover:bg-vault-raised-hover hover:text-vault-text"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.5} />
              )}
            </button>
          </div>
        </div>

        {/* Status & Zero-Knowledge Spec Strip */}
        <div className="mb-5 rounded-lg border border-vault-hairline bg-vault-bg px-3 py-3 text-xs leading-relaxed text-vault-secondary">
          <div className="mb-1.5 flex items-center gap-1.5 font-mono text-xs text-vault-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-vault-muted" />
            <span>{isSetup ? t('statusUninitialized') : t('statusLocked')}</span>
          </div>
          <p>{isSetup ? t('setupNotice') : t('unlockNotice')}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-2 block text-xs font-medium text-vault-secondary">
              {t('masterPassword')}
            </label>
            <div className="relative">
              <KeyRound
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vault-muted"
                strokeWidth={1.5}
              />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                placeholder={isSetup ? t('placeholderMin8') : t('placeholderEnterPw')}
                className="h-10 w-full rounded-lg border border-vault-hairline bg-vault-bg pl-10 pr-10 font-mono text-sm text-vault-text placeholder-vault-muted outline-none transition-colors duration-150 ease-vault focus:border-vault-accent focus:ring-2 focus:ring-vault-accent/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-vault-muted transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text"
                title={showPassword ? t('hide') : t('show')}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={1.5} />
                )}
              </button>
            </div>
          </div>

          {isSetup && (
            <div>
              <label className="mb-2 block text-xs font-medium text-vault-secondary">
                {t('confirmPassword')}
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vault-muted"
                  strokeWidth={1.5}
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder={t('placeholderReenterPw')}
                  className="h-10 w-full rounded-lg border border-vault-hairline bg-vault-bg pl-10 pr-4 font-mono text-sm text-vault-text placeholder-vault-muted outline-none transition-colors duration-150 ease-vault focus:border-vault-accent focus:ring-2 focus:ring-vault-accent/20"
                />
              </div>
            </div>
          )}

          {displayError && (
            <div className="rounded-lg border border-vault-negative/30 bg-vault-negative/10 px-3 py-2 text-xs text-vault-negative">
              {displayError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-vault-btn-bg px-4 text-sm font-medium text-vault-btn-text transition-[background-color,transform,opacity] duration-150 ease-vault hover:bg-vault-btn-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" strokeWidth={1.5} />
            <span>
              {submitting
                ? t('derivingKeys')
                : isSetup
                  ? t('initAndStart')
                  : t('unlockVault')}
            </span>
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-vault-hairline pt-4 text-xs text-vault-muted">
          <span className="font-mono">PBKDF2 100k · HKDF · AES-256-GCM</span>
          <span className="tabular-nums">{t('autoLockFooter')}</span>
        </div>
      </div>
    </div>
  );
};
