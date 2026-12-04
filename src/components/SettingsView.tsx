import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ClipboardCheck,
  Download,
  FileDown,
  FileSpreadsheet,
  FileUp,
  Globe,
  KeyRound,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { useTheme } from '../context/ThemeContext';
import { useVault } from '../context/VaultContext';
import { isBookmarkItem, isBrowserLoginItem } from '../lib/classifier';
import {
  exportBrowserBookmarksHtml,
  exportBrowserPasswordsCsv,
} from '../lib/browserBackup';
import { exportEncryptedBackup, exportVaultToMarkdown } from '../lib/formatter';
import { SUPPORTED_LANGUAGES, type LocaleCode } from '../lib/i18n';
import type { EncryptedCredentialRecord, ImportSourceFormat } from '../types';

interface SettingsViewProps {
  onBack: () => void;
  onOpenMdImport: (format?: ImportSourceFormat) => void;
  onToast: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onBack,
  onOpenMdImport,
  onToast,
}) => {
  const { theme, setTheme } = useTheme();
  const { locale, setLocale, t } = useI18n();
  const {
    vaultTitle,
    vaultStatus,
    credentials,
    rawRecords,
    autoClearClipboard,
    setAutoClearClipboard,
    updateVaultTitle,
    deleteCredentialsByIds,
    restoreEncryptedBackup,
    rotateMasterPassword,
  } = useVault();

  const [titleInput, setTitleInput] = useState(vaultTitle);
  const [savingTitle, setSavingTitle] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rotating, setRotating] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSaveTitle = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = titleInput.trim();
    if (!trimmed) {
      onToast(t('errGroupRequired'));
      return;
    }
    try {
      setSavingTitle(true);
      await updateVaultTitle(trimmed);
      onToast(t('toastTitleUpdated'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : t('errSaveFailed'));
    } finally {
      setSavingTitle(false);
    }
  };

  const handleImportBackupFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { credentials?: EncryptedCredentialRecord[] };
      if (!Array.isArray(parsed.credentials) || parsed.credentials.length === 0) {
        onToast(t('toastBackupInvalid'));
        return;
      }
      const count = await restoreEncryptedBackup(parsed.credentials);
      onToast(`${count} ${t('savedItemsCount')}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : t('errSaveFailed'));
    }
  };

  const handleRotate = async (e: React.FormEvent) => {
    e.preventDefault();
    setRotateError(null);

    if (!currentPassword) {
      setRotateError(t('errCurrentPwReq'));
      return;
    }
    if (newPassword.length < 8) {
      setRotateError(t('errPwMin8'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setRotateError(t('errPwMismatch'));
      return;
    }
    if (currentPassword === newPassword) {
      setRotateError(t('errNewPwDiff'));
      return;
    }

    try {
      setRotating(true);
      await rotateMasterPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onToast(t('toastRotated'));
    } catch (err) {
      setRotateError(err instanceof Error ? err.message : t('errAuthFailed'));
    } finally {
      setRotating(false);
    }
  };

  return (
    <div className="animate-vault-enter mx-auto max-w-3xl space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between border-b border-vault-hairline pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-vault-hairline bg-vault-card px-3 text-xs font-medium text-vault-text shadow-vault-card transition-colors duration-150 ease-vault hover:bg-vault-raised-hover"
          >
            <ArrowLeft className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
            <span>{t('backToVault')}</span>
          </button>
          <h2 className="text-base font-medium text-vault-text">{t('settingsTitle')}</h2>
        </div>
        <span className="font-mono text-xs tabular-nums text-vault-muted">
          {t('savedItemsCount')} {credentials.length}
        </span>
      </div>

      {/* Section 1: General */}
      <section className="space-y-4 rounded-2xl border border-vault-hairline bg-vault-card p-5 shadow-vault-card">
        <h3 className="text-sm font-medium text-vault-text">{t('secGeneral')}</h3>

        {/* Vault Title */}
        <form
          onSubmit={handleSaveTitle}
          className="rounded-xl border border-vault-hairline bg-vault-bg p-4"
        >
          <div className="mb-2 flex items-center gap-2">
            <Type className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
            <label className="text-[13px] font-medium text-vault-text">
              {t('vaultNameLabel')}
            </label>
          </div>
          <p className="mb-3 text-xs text-vault-secondary">{t('vaultNameDesc')}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={titleInput}
              maxLength={60}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="KLIVE Vault"
              className="h-9 flex-1 rounded-lg border border-vault-hairline bg-vault-card px-3 text-sm text-vault-text placeholder-vault-muted outline-none focus:border-vault-accent"
            />
            <button
              type="submit"
              disabled={savingTitle || titleInput.trim() === vaultTitle}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-vault-btn-bg px-4 text-xs font-medium text-vault-btn-text transition-[background-color,transform] duration-150 ease-vault hover:bg-vault-btn-hover active:scale-[0.98] disabled:opacity-40"
            >
              <Check className="h-4 w-4" strokeWidth={1.5} />
              <span>{savingTitle ? t('saving') : t('saveName')}</span>
            </button>
          </div>
        </form>

        {/* Language Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-vault-hairline bg-vault-bg p-4">
          <div className="flex items-start gap-2.5">
            <Globe className="mt-0.5 h-4 w-4 shrink-0 text-vault-muted" strokeWidth={1.5} />
            <div>
              <div className="text-[13px] font-medium text-vault-text">{t('languageLabel')}</div>
              <p className="mt-0.5 text-xs text-vault-secondary">{t('languageDesc')}</p>
            </div>
          </div>
          <select
            value={locale}
            onChange={(e) => setLocale(e.target.value as LocaleCode)}
            className="h-9 rounded-lg border border-vault-hairline bg-vault-card px-3 text-xs font-medium text-vault-text outline-none focus:border-vault-accent"
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code} className="bg-vault-card text-vault-text">
                {lang.label}
              </option>
            ))}
          </select>
        </div>

        {/* Theme Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-vault-hairline bg-vault-bg p-4">
          <div>
            <div className="text-[13px] font-medium text-vault-text">{t('themeLabel')}</div>
            <p className="mt-0.5 text-xs text-vault-secondary">{t('themeDesc')}</p>
          </div>
          <div className="flex h-9 items-center rounded-lg border border-vault-hairline bg-vault-raised p-1">
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`inline-flex h-7 items-center gap-1.5 rounded px-3 text-xs font-medium transition-colors duration-150 ease-vault ${
                theme === 'dark'
                  ? 'bg-vault-card text-vault-text shadow-vault-card'
                  : 'text-vault-muted hover:text-vault-secondary'
              }`}
            >
              <Moon className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>{t('themeDark')}</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`inline-flex h-7 items-center gap-1.5 rounded px-3 text-xs font-medium transition-colors duration-150 ease-vault ${
                theme === 'light'
                  ? 'bg-vault-card text-vault-text shadow-vault-card'
                  : 'text-vault-muted hover:text-vault-secondary'
              }`}
            >
              <Sun className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>{t('themeLight')}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Section 2: Data & Backup */}
      <section className="space-y-4 rounded-2xl border border-vault-hairline bg-vault-card p-5 shadow-vault-card">
        <div>
          <h3 className="text-sm font-medium text-vault-text">{t('secData')}</h3>
          <p className="mt-1 text-xs text-vault-secondary">{t('dataDesc')}</p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              exportEncryptedBackup(
                rawRecords,
                vaultStatus?.salt && vaultStatus.canary_cipher && vaultStatus.canary_iv
                  ? {
                      salt: vaultStatus.salt,
                      canary_cipher: vaultStatus.canary_cipher,
                      canary_iv: vaultStatus.canary_iv,
                    }
                  : null
              );
              onToast(t('toastBackupExported'));
            }}
            className="flex h-11 items-center gap-3 rounded-xl border border-vault-hairline bg-vault-bg px-4 text-left transition-colors duration-150 ease-vault hover:bg-vault-raised"
          >
            <Download className="h-4 w-4 shrink-0 text-vault-muted" strokeWidth={1.5} />
            <div>
              <div className="text-[13px] font-medium text-vault-text">{t('jsonBackupTitle')}</div>
              <div className="text-xs text-vault-muted">{t('jsonBackupDesc')}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-11 items-center gap-3 rounded-xl border border-vault-hairline bg-vault-bg px-4 text-left transition-colors duration-150 ease-vault hover:bg-vault-raised"
          >
            <Upload className="h-4 w-4 shrink-0 text-vault-muted" strokeWidth={1.5} />
            <div>
              <div className="text-[13px] font-medium text-vault-text">{t('jsonRestoreTitle')}</div>
              <div className="text-xs text-vault-muted">{t('jsonRestoreDesc')}</div>
            </div>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                void handleImportBackupFile(file);
                e.target.value = '';
              }
            }}
          />

          <button
            type="button"
            onClick={() => onOpenMdImport('markdown')}
            className="flex h-11 items-center gap-3 rounded-xl border border-vault-hairline bg-vault-bg px-4 text-left transition-colors duration-150 ease-vault hover:bg-vault-raised"
          >
            <FileUp className="h-4 w-4 shrink-0 text-vault-muted" strokeWidth={1.5} />
            <div>
              <div className="text-[13px] font-medium text-vault-text">{t('mdImportTitle')}</div>
              <div className="text-xs text-vault-muted">{t('mdImportDesc')}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenMdImport('csv')}
            className="flex h-11 items-center gap-3 rounded-xl border border-vault-hairline bg-vault-bg px-4 text-left transition-colors duration-150 ease-vault hover:bg-vault-raised"
          >
            <Upload className="h-4 w-4 shrink-0 text-vault-muted" strokeWidth={1.5} />
            <div>
              <div className="text-[13px] font-medium text-vault-text">{t('csvImportTitle')}</div>
              <div className="text-xs text-vault-muted">{t('csvImportDesc')}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenMdImport('bookmarks')}
            className="flex h-11 items-center gap-3 rounded-xl border border-vault-hairline bg-vault-bg px-4 text-left transition-colors duration-150 ease-vault hover:bg-vault-raised"
          >
            <Upload className="h-4 w-4 shrink-0 text-vault-muted" strokeWidth={1.5} />
            <div>
              <div className="text-[13px] font-medium text-vault-text">{t('bookmarksImportTitle')}</div>
              <div className="text-xs text-vault-muted">{t('bookmarksImportDesc')}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              exportVaultToMarkdown(credentials, vaultTitle);
              onToast(t('toastMdExported'));
            }}
            className="flex h-11 items-center gap-3 rounded-xl border border-vault-hairline bg-vault-bg px-4 text-left transition-colors duration-150 ease-vault hover:bg-vault-raised"
          >
            <FileDown className="h-4 w-4 shrink-0 text-vault-muted" strokeWidth={1.5} />
            <div>
              <div className="text-[13px] font-medium text-vault-text">{t('mdExportTitle')}</div>
              <div className="text-xs text-vault-muted">{t('mdExportDesc')}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!window.confirm(t('csvExportConfirm'))) return;
              const count = exportBrowserPasswordsCsv(credentials);
              onToast(
                count > 0 ? `${count} ${t('toastCsvExported')}` : t('toastCsvEmpty')
              );
            }}
            className="flex h-11 items-center gap-3 rounded-xl border border-vault-hairline bg-vault-bg px-4 text-left transition-colors duration-150 ease-vault hover:bg-vault-raised"
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0 text-vault-muted" strokeWidth={1.5} />
            <div>
              <div className="text-[13px] font-medium text-vault-text">{t('csvExportTitle')}</div>
              <div className="text-xs text-vault-muted">{t('csvExportDesc')}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              const count = exportBrowserBookmarksHtml(credentials, vaultTitle);
              onToast(
                count > 0
                  ? `${count} ${t('toastBookmarksExported')}`
                  : t('toastBookmarksEmpty')
              );
            }}
            className="flex h-11 items-center gap-3 rounded-xl border border-vault-hairline bg-vault-bg px-4 text-left transition-colors duration-150 ease-vault hover:bg-vault-raised"
          >
            <Bookmark className="h-4 w-4 shrink-0 text-vault-muted" strokeWidth={1.5} />
            <div>
              <div className="text-[13px] font-medium text-vault-text">
                {t('bookmarksExportTitle')}
              </div>
              <div className="text-xs text-vault-muted">{t('bookmarksExportDesc')}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={async () => {
              const targets = credentials.filter(isBrowserLoginItem).map((c) => c.id);
              if (targets.length === 0) {
                onToast(t('toastCsvEmpty'));
                return;
              }
              if (!window.confirm(t('clearLoginsConfirm'))) return;
              const deleted = await deleteCredentialsByIds(targets);
              onToast(`${deleted} ${t('toastLoginsCleared')}`);
            }}
            className="flex h-11 items-center gap-3 rounded-xl border border-vault-hairline bg-vault-bg px-4 text-left transition-colors duration-150 ease-vault hover:bg-vault-negative/5"
          >
            <Trash2 className="h-4 w-4 shrink-0 text-vault-negative/80" strokeWidth={1.5} />
            <div>
              <div className="text-[13px] font-medium text-vault-text">{t('clearLoginsTitle')}</div>
              <div className="text-xs text-vault-muted">{t('clearLoginsDesc')}</div>
            </div>
          </button>

          <button
            type="button"
            onClick={async () => {
              const targets = credentials.filter(isBookmarkItem).map((c) => c.id);
              if (targets.length === 0) {
                onToast(t('toastBookmarksEmpty'));
                return;
              }
              if (!window.confirm(t('clearBookmarksConfirm'))) return;
              const deleted = await deleteCredentialsByIds(targets);
              onToast(`${deleted} ${t('toastBookmarksCleared')}`);
            }}
            className="flex h-11 items-center gap-3 rounded-xl border border-vault-hairline bg-vault-bg px-4 text-left transition-colors duration-150 ease-vault hover:bg-vault-negative/5"
          >
            <Trash2 className="h-4 w-4 shrink-0 text-vault-negative/80" strokeWidth={1.5} />
            <div>
              <div className="text-[13px] font-medium text-vault-text">
                {t('clearBookmarksTitle')}
              </div>
              <div className="text-xs text-vault-muted">{t('clearBookmarksDesc')}</div>
            </div>
          </button>
        </div>
      </section>

      {/* Section 3: Security & Key Rotation */}
      <section className="space-y-4 rounded-2xl border border-vault-hairline bg-vault-card p-5 shadow-vault-card">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
          <h3 className="text-sm font-medium text-vault-text">{t('secSecurity')}</h3>
        </div>

        <div className="flex items-start justify-between gap-4 rounded-xl border border-vault-hairline bg-vault-bg p-4">
          <div className="flex items-start gap-2.5">
            <ClipboardCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-vault-muted"
              strokeWidth={1.5}
            />
            <div>
              <div className="text-[13px] font-medium text-vault-text">{t('autoClearTitle')}</div>
              <p className="mt-1 text-xs leading-relaxed text-vault-secondary">
                {t('autoClearDesc')}
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoClearClipboard}
            onClick={() => setAutoClearClipboard(!autoClearClipboard)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 ease-vault ${
              autoClearClipboard
                ? 'border-vault-accent bg-vault-accent'
                : 'border-vault-hairline bg-vault-raised'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150 ease-vault ${
                autoClearClipboard ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <form
          onSubmit={handleRotate}
          className="space-y-4 rounded-xl border border-vault-hairline bg-vault-bg p-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
              <span className="text-[13px] font-medium text-vault-text">{t('rotateTitle')}</span>
            </div>
            <span className="font-mono text-xs tabular-nums text-vault-muted">
              {t('rotateCount')} {credentials.length}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-vault-secondary">{t('rotateDesc')}</p>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-vault-secondary">
              {t('currentPw')}
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              placeholder={t('placeholderEnterPw')}
              className="h-9 w-full rounded-lg border border-vault-hairline bg-vault-card px-3 font-mono text-sm text-vault-text placeholder-vault-muted outline-none focus:border-vault-accent"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-vault-secondary">
                {t('newPw')}
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                placeholder={t('placeholderMin8')}
                className="h-9 w-full rounded-lg border border-vault-hairline bg-vault-card px-3 font-mono text-sm text-vault-text placeholder-vault-muted outline-none focus:border-vault-accent"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-vault-secondary">
                {t('confirmNewPw')}
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                placeholder={t('placeholderReenterPw')}
                className="h-9 w-full rounded-lg border border-vault-hairline bg-vault-card px-3 font-mono text-sm text-vault-text placeholder-vault-muted outline-none focus:border-vault-accent"
              />
            </div>
          </div>

          {rotateError && (
            <div className="rounded-lg border border-vault-negative/30 bg-vault-negative/10 px-3 py-2 text-xs text-vault-negative">
              {rotateError}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={rotating}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-vault-btn-bg px-4 text-xs font-medium text-vault-btn-text transition-[background-color,transform] duration-150 ease-vault hover:bg-vault-btn-hover active:scale-[0.98] disabled:opacity-50"
            >
              <Check className="h-4 w-4" strokeWidth={1.5} />
              <span>{rotating ? t('rotatingPw') : t('changePw')}</span>
            </button>
          </div>
        </form>

        <div className="rounded-xl border border-vault-hairline bg-vault-bg p-4">
          <div className="mb-3 text-[13px] font-medium text-vault-text">{t('shortcutsTitle')}</div>
          <div className="grid grid-cols-1 gap-2 text-xs text-vault-secondary sm:grid-cols-2">
            <div className="flex items-center justify-between">
              <span>{t('scSearch')}</span>
              <span className="flex gap-1">
                <kbd className="rounded border border-vault-hairline bg-vault-card px-1.5 py-0.5 font-mono text-vault-muted">
                  /
                </kbd>
                <kbd className="rounded border border-vault-hairline bg-vault-card px-1.5 py-0.5 font-mono text-vault-muted">
                  ⌘K
                </kbd>
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>{t('scResetSearch')}</span>
              <kbd className="rounded border border-vault-hairline bg-vault-card px-1.5 py-0.5 font-mono text-vault-muted">
                Esc
              </kbd>
            </div>
            <div className="flex items-center justify-between">
              <span>{t('scNewItem')}</span>
              <kbd className="rounded border border-vault-hairline bg-vault-card px-1.5 py-0.5 font-mono text-vault-muted">
                N
              </kbd>
            </div>
            <div className="flex items-center justify-between">
              <span>{t('scNewNote')}</span>
              <kbd className="rounded border border-vault-hairline bg-vault-card px-1.5 py-0.5 font-mono text-vault-muted">
                M
              </kbd>
            </div>
            <div className="flex items-center justify-between">
              <span>{t('scToggleTheme')}</span>
              <kbd className="rounded border border-vault-hairline bg-vault-card px-1.5 py-0.5 font-mono text-vault-muted">
                T
              </kbd>
            </div>
          </div>
        </div>
        <div className="mt-2 flex flex-col gap-3 rounded-xl border border-vault-hairline bg-vault-bg p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-[13px] font-medium text-vault-text">{t('extensionTitle')}</div>
            <div className="mt-1 text-xs text-vault-secondary">{t('extensionDesc')}</div>
          </div>
          <a
            href="https://github.com/klivekr/cf-vault#readme"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-vault-hairline bg-vault-card px-3 text-xs font-medium text-vault-text transition-colors duration-150 ease-vault hover:bg-vault-raised"
          >
            <Download className="h-3.5 w-3.5 text-vault-muted" strokeWidth={1.5} />
            <span>{t('extensionDownloadBtn')}</span>
          </a>
        </div>
      </section>
    </div>
  );
};
