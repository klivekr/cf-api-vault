import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  CalendarClock,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  CopyPlus,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode,
  Key,
  Link2,
  ShieldCheck,
  Square,
  Star,
  StickyNote,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { useVault } from '../context/VaultContext';
import {
  downloadTextFile,
  findBearerToken,
  formatTimestamp,
  getDaysUntilExpiry,
  suggestKeyFilename,
  toEnvFormat,
  toJsonFormat,
} from '../lib/formatter';
import { generateTotpCode, isTotpFieldLike } from '../lib/totp';
import type { CredentialField, DecryptedCredential } from '../types';
import { HighlightText } from './HighlightText';

interface CredentialCardProps {
  item: DecryptedCredential;
  searchTerms: string[];
  onEdit: (item: DecryptedCredential) => void;
  onDuplicate: (item: DecryptedCredential) => void;
  onDelete: (item: DecryptedCredential) => void;
  onToggleFavorite: (id: string) => void;
  onToggleChecklist: (credentialId: string, checklistId: string) => void;
}

const TotpLiveBar: React.FC<{
  secret: string;
  label: string;
  onCopyCode: (code: string) => void;
  copied: boolean;
}> = ({ secret, label, onCopyCode, copied }) => {
  const { t } = useI18n();
  const [totp, setTotp] = useState<{ code: string; remainingSeconds: number; period: number } | null>(null);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void generateTotpCode(secret).then((res) => {
        if (active) setTotp(res);
      });
    };
    refresh();
    const timer = window.setInterval(refresh, 1000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [secret]);

  if (!totp) return null;
  const formatted =
    totp.code.length === 6 ? `${totp.code.slice(0, 3)} ${totp.code.slice(3)}` : totp.code;

  return (
    <div className="mt-2 flex items-center justify-between gap-2 rounded-md border border-vault-accent/25 bg-vault-accent/5 px-2.5 py-1.5">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-vault-accent" strokeWidth={1.6} />
        <span className="text-[11px] font-medium text-vault-secondary">{label} · {t('totpLiveLabel')}</span>
        <span className="font-mono text-sm font-semibold tracking-wider tabular-nums text-vault-accent">
          {formatted}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <span
          className={`font-mono text-[11px] tabular-nums ${
            totp.remainingSeconds <= 5 ? 'text-vault-negative font-semibold' : 'text-vault-muted'
          }`}
        >
          {totp.remainingSeconds}s
        </span>
        <button
          type="button"
          onClick={() => onCopyCode(totp.code)}
          className={`inline-flex h-6 items-center gap-1 rounded px-2 text-[11px] font-medium transition-colors duration-150 ease-vault ${
            copied
              ? 'bg-vault-positive/15 text-vault-positive'
              : 'bg-vault-card text-vault-text border border-vault-hairline hover:bg-vault-raised'
          }`}
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3 text-vault-muted" />}
          <span>{copied ? t('copied') : t('copy')}</span>
        </button>
      </div>
    </div>
  );
};

export const CredentialCard: React.FC<CredentialCardProps> = ({
  item,
  searchTerms,
  onEdit,
  onDuplicate,
  onDelete,
  onToggleFavorite,
  onToggleChecklist,
}) => {
  const { copyToClipboard } = useVault();
  const { t } = useI18n();

  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [snippetRevealed, setSnippetRevealed] = useState(false);
  const [memoRevealed, setMemoRevealed] = useState(false);
  const [memoExpanded, setMemoExpanded] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const triggerCopy = async (key: string, text: string, isSensitive = true) => {
    await copyToClipboard(text, isSensitive);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1500);
  };

  const toggleReveal = (fieldId: string) => {
    setRevealedIds((prev) => ({ ...prev, [fieldId]: !prev[fieldId] }));
  };

  const toggleExpand = (fieldId: string) => {
    setExpandedIds((prev) => ({ ...prev, [fieldId]: !prev[fieldId] }));
  };

  const isNote = item.payload.entryType === 'note';
  const tags = item.payload.tags ?? [];
  const checklists = item.payload.checklists ?? [];
  const links = item.payload.links ?? [];
  const daysLeft = getDaysUntilExpiry(item.expires_at);
  const bearerValue = findBearerToken(item.payload.fields);
  const hasFields = item.payload.fields.length > 0;
  const hasSnippet = item.payload.snippet.trim().length > 0;
  const hasMemo = item.payload.memo.trim().length > 0;

  const isSnippetSecret = item.payload.snippetIsSecret !== false;
  const showSnippet = !isSnippetSecret || snippetRevealed;

  const isMemoSecret = Boolean(item.payload.memoIsSecret);
  const showMemo = !isMemoSecret || memoRevealed;

  const maskedSnippetPreview = item.payload.snippet
    .split('\n')
    .slice(0, 3)
    .map((line) => '•'.repeat(Math.min(36, Math.max(12, line.length))))
    .join('\n');

  const memoLines = item.payload.memo.split('\n');
  const isLongMemo = memoLines.length > 6;

  const renderField = (field: CredentialField) => {
    const isRevealed = !field.isSecret || Boolean(revealedIds[field.id]);
    const isExpanded = Boolean(expandedIds[field.id]);
    const copyId = `field-${field.id}`;
    const isCopied = copiedKey === copyId;

    const lines = field.value.split('\n');
    const totalLines = lines.length;
    const previewLines = lines.slice(0, 2).join('\n');

    return (
      <div
        key={field.id}
        className="rounded-lg border border-vault-hairline bg-vault-bg p-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[13px] font-medium text-vault-secondary">
              <HighlightText text={field.label} terms={searchTerms} />
            </span>
            {field.isMultiline && (
              <span className="shrink-0 font-mono text-xs tabular-nums text-vault-muted">
                {totalLines}L
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {field.isSecret && (
              <button
                type="button"
                onClick={() => toggleReveal(field.id)}
                className="flex h-7 w-7 items-center justify-center rounded text-vault-muted transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text"
                title={isRevealed ? t('hide') : t('show')}
              >
                {isRevealed ? (
                  <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={1.5} />
                )}
              </button>
            )}

            {field.isMultiline && (
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    suggestKeyFilename(item.title, field.label, field.value),
                    field.value
                  )
                }
                className="inline-flex h-7 items-center gap-1 rounded px-2 text-xs text-vault-secondary transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text"
                title={t('saveFileTooltip')}
              >
                <Download className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
                <span className="hidden sm:inline">{t('saveFile')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void triggerCopy(copyId, field.value, field.isSecret)}
              className={`inline-flex h-7 items-center gap-1.5 rounded px-2 text-xs font-medium transition-colors duration-150 ease-vault active:scale-[0.98] ${
                isCopied
                  ? 'bg-vault-positive/15 text-vault-positive'
                  : 'bg-vault-raised text-vault-text hover:bg-vault-raised-hover'
              }`}
              title={t('copy')}
            >
              {isCopied ? (
                <>
                  <Check className="h-4 w-4" strokeWidth={1.5} />
                  <span>{t('copied')}</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
                  <span>{t('copy')}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {field.isMultiline ? (
          <div className="mt-2">
            <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded bg-vault-code p-2 font-mono text-xs leading-relaxed text-vault-text">
              {isRevealed
                ? isExpanded
                  ? field.value
                  : `${previewLines}${totalLines > 2 ? '\n...' : ''}`
                : '••••••••••••••••••••••••••••••••••••••••\n••••••••••••••••••••'}
            </pre>
            {totalLines > 2 && isRevealed && (
              <button
                type="button"
                onClick={() => toggleExpand(field.id)}
                className="mt-2 inline-flex items-center gap-1 text-xs text-vault-secondary transition-colors duration-150 ease-vault hover:text-vault-text"
              >
                {isExpanded ? (
                  <>
                    <ChevronUp className="h-4 w-4" strokeWidth={1.5} />
                    <span>{t('collapse')}</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-4 w-4" strokeWidth={1.5} />
                    <span className="tabular-nums">
                      {t('expandLines')} ({totalLines})
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        ) : (
          <div className="mt-2 overflow-x-auto font-mono text-[13px] text-vault-text">
            {isRevealed ? (
              <span className="break-all">
                <HighlightText text={field.value} terms={searchTerms} />
              </span>
            ) : (
              <span className="tracking-widest text-vault-muted">
                {'•'.repeat(Math.min(24, Math.max(8, field.value.length)))}
              </span>
            )}
          </div>
        )}
        {!field.isMultiline && isTotpFieldLike(field.label, field.value) && (
          <TotpLiveBar
            secret={field.value}
            label={field.label || 'TOTP'}
            copied={copiedKey === `totp-${field.id}`}
            onCopyCode={(code) => void triggerCopy(`totp-${field.id}`, code, true)}
          />
        )}
      </div>
    );
  };

  const renderMemoBlock = () => {
    if (!hasMemo) return null;
    const isCopied = copiedKey === 'memo';

    return (
      <div className="rounded-lg border border-vault-hairline bg-vault-bg p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-vault-secondary">
            <StickyNote className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
            <span>{isNote ? t('memoBodyLabel') : t('memoLabel')}</span>
          </span>
          <div className="flex items-center gap-1">
            {isMemoSecret && (
              <button
                type="button"
                onClick={() => setMemoRevealed((prev) => !prev)}
                className="flex h-7 w-7 items-center justify-center rounded text-vault-muted transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text"
                title={memoRevealed ? t('hide') : t('show')}
              >
                {memoRevealed ? (
                  <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={1.5} />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => void triggerCopy('memo', item.payload.memo, isMemoSecret)}
              className={`inline-flex h-7 items-center gap-1.5 rounded px-2 text-xs font-medium transition-colors duration-150 ease-vault active:scale-[0.98] ${
                isCopied
                  ? 'bg-vault-positive/15 text-vault-positive'
                  : 'bg-vault-raised text-vault-text hover:bg-vault-raised-hover'
              }`}
            >
              {isCopied ? (
                <>
                  <Check className="h-4 w-4" strokeWidth={1.5} />
                  <span>{t('copied')}</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
                  <span>{t('copy')}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {showMemo ? (
          <>
            <div className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-vault-text">
              <HighlightText
                text={
                  isLongMemo && !memoExpanded
                    ? `${memoLines.slice(0, 6).join('\n')}\n...`
                    : item.payload.memo
                }
                terms={searchTerms}
              />
            </div>
            {isLongMemo && (
              <button
                type="button"
                onClick={() => setMemoExpanded((prev) => !prev)}
                className="mt-2 inline-flex items-center gap-1 text-xs text-vault-secondary hover:text-vault-text"
              >
                {memoExpanded ? (
                  <>
                    <ChevronUp className="h-4 w-4" strokeWidth={1.5} />
                    <span>{t('collapse')}</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-4 w-4" strokeWidth={1.5} />
                    <span className="tabular-nums">
                      {t('expandLines')} ({memoLines.length})
                    </span>
                  </>
                )}
              </button>
            )}
          </>
        ) : (
          <div className="font-mono text-xs tracking-widest text-vault-muted">
            ••••••••••••••••••••••••••••••••
          </div>
        )}
      </div>
    );
  };

  const renderChecklists = () => {
    if (checklists.length === 0) return null;
    const doneCount = checklists.filter((c) => c.done).length;
    return (
      <div className="rounded-lg border border-vault-hairline bg-vault-bg p-3">
        <div className="mb-2 flex items-center justify-between text-xs text-vault-secondary">
          <span className="flex items-center gap-1.5 font-medium">
            <CheckSquare className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
            <span>{t('checklistLabel')}</span>
          </span>
          <span className="font-mono tabular-nums text-vault-muted">
            {doneCount}/{checklists.length}
          </span>
        </div>
        <div className="space-y-1.5">
          {checklists.map((chk) => (
            <button
              key={chk.id}
              type="button"
              onClick={() => onToggleChecklist(item.id, chk.id)}
              className="flex w-full items-start gap-2 rounded px-1 py-1 text-left text-[13px] transition-colors duration-150 ease-vault hover:bg-vault-raised/60"
            >
              {chk.done ? (
                <CheckSquare
                  className="mt-0.5 h-4 w-4 shrink-0 text-vault-positive"
                  strokeWidth={1.5}
                />
              ) : (
                <Square className="mt-0.5 h-4 w-4 shrink-0 text-vault-muted" strokeWidth={1.5} />
              )}
              <span className={chk.done ? 'text-vault-muted line-through' : 'text-vault-text'}>
                <HighlightText text={chk.text} terms={searchTerms} />
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderLinks = () => {
    if (links.length === 0) return null;
    return (
      <div className="rounded-lg border border-vault-hairline bg-vault-bg p-3">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-vault-secondary">
          <Link2 className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
          <span>{t('linksLabel')}</span>
        </div>
        <div className="space-y-1.5">
          {links.map((lnk) => {
            const copyId = `lnk-${lnk.id}`;
            const isCopied = copiedKey === copyId;
            return (
              <div
                key={lnk.id}
                className="flex items-center justify-between gap-2 rounded bg-vault-card px-2.5 py-1.5"
              >
                <a
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-w-0 items-center gap-1.5 text-[13px] text-vault-accent hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                  <span className="truncate">
                    <HighlightText text={lnk.label || lnk.url} terms={searchTerms} />
                  </span>
                </a>
                <button
                  type="button"
                  onClick={() => void triggerCopy(copyId, lnk.url, false)}
                  className={`inline-flex h-6 shrink-0 items-center gap-1 rounded px-2 text-xs ${
                    isCopied
                      ? 'bg-vault-positive/15 text-vault-positive'
                      : 'bg-vault-raised text-vault-secondary hover:text-vault-text'
                  }`}
                >
                  {isCopied ? (
                    <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                  ) : (
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                  )}
                  <span>{isCopied ? t('copied') : 'URL'}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderSnippet = () => {
    if (!hasSnippet) return null;
    return (
      <div className="rounded-lg border border-vault-hairline bg-vault-bg p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-medium text-vault-secondary">
            <Terminal className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
            <span>{isNote ? t('codeBlockLabel') : t('snippetLabel')}</span>
          </span>
          <div className="flex items-center gap-1">
            {isSnippetSecret && (
              <button
                type="button"
                onClick={() => setSnippetRevealed((prev) => !prev)}
                className="flex h-7 w-7 items-center justify-center rounded text-vault-muted transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text"
                title={snippetRevealed ? t('hide') : t('show')}
              >
                {snippetRevealed ? (
                  <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={1.5} />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => void triggerCopy('snippet', item.payload.snippet, isSnippetSecret)}
              className={`inline-flex h-7 items-center gap-1.5 rounded px-2 text-xs font-medium transition-colors duration-150 ease-vault active:scale-[0.98] ${
                copiedKey === 'snippet'
                  ? 'bg-vault-positive/15 text-vault-positive'
                  : 'bg-vault-raised text-vault-text hover:bg-vault-raised-hover'
              }`}
            >
              {copiedKey === 'snippet' ? (
                <>
                  <Check className="h-4 w-4" strokeWidth={1.5} />
                  <span>{t('copied')}</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
                  <span>{t('copy')}</span>
                </>
              )}
            </button>
          </div>
        </div>
        <pre
          className={`overflow-x-auto whitespace-pre-wrap break-all rounded bg-vault-code p-2 font-mono text-xs ${
            showSnippet ? 'text-vault-text' : 'tracking-widest text-vault-muted'
          }`}
        >
          {showSnippet ? (
            <HighlightText text={item.payload.snippet} terms={searchTerms} />
          ) : (
            maskedSnippetPreview
          )}
        </pre>
      </div>
    );
  };

  return (
    <article className="flex flex-col justify-between rounded-xl border border-vault-hairline bg-vault-card p-4 shadow-vault-card transition-colors duration-150 ease-vault hover:border-vault-hairline-strong">
      <div>
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="truncate text-sm font-medium text-vault-text">
                <HighlightText text={item.title} terms={searchTerms} />
              </h4>
              {isNote && (
                <span className="inline-flex items-center gap-1 rounded border border-vault-hairline bg-vault-raised px-1.5 py-0.5 text-xs text-vault-secondary">
                  {tags.some((tg) => tg.toLowerCase() === 'bookmark') ? (
                    <>
                      <Bookmark className="h-3 w-3 text-vault-accent" strokeWidth={1.5} />
                      <span>{t('bookmarkBadge')}</span>
                    </>
                  ) : (
                    <>
                      <StickyNote className="h-3 w-3 text-vault-muted" strokeWidth={1.5} />
                      <span>{t('noteBadge')}</span>
                    </>
                  )}
                </span>
              )}
              {daysLeft !== null && (
                <span
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-xs tabular-nums ${
                    daysLeft < 0 || daysLeft <= 30
                      ? 'border border-vault-negative/30 bg-vault-negative/10 text-vault-negative'
                      : 'border border-vault-hairline bg-vault-bg text-vault-muted'
                  }`}
                >
                  <CalendarClock className="h-3.5 w-3.5" strokeWidth={1.5} />
                  {daysLeft < 0 ? `${t('expiredShort')} (${item.expires_at})` : `D-${daysLeft}`}
                </span>
              )}
            </div>

            {tags.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded border border-vault-hairline bg-vault-bg px-1.5 py-0.5 font-mono text-xs text-vault-muted"
                  >
                    #<HighlightText text={tag} terms={searchTerms} />
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onToggleFavorite(item.id)}
              className={`flex h-8 w-8 items-center justify-center rounded transition-colors duration-150 ease-vault hover:bg-vault-raised sm:h-7 sm:w-7 ${
                item.is_favorite ? 'text-vault-accent' : 'text-vault-muted hover:text-vault-text'
              }`}
              title={t('favoriteTooltip')}
            >
              <Star
                className={`h-4 w-4 ${item.is_favorite ? 'fill-vault-accent' : ''}`}
                strokeWidth={1.5}
              />
            </button>
            <button
              type="button"
              onClick={() => onDuplicate(item)}
              className="flex h-8 w-8 items-center justify-center rounded text-vault-muted transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text sm:h-7 sm:w-7"
              title={t('duplicateTooltip')}
            >
              <CopyPlus className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => onEdit(item)}
              className="flex h-8 w-8 items-center justify-center rounded text-vault-muted transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text sm:h-7 sm:w-7"
              title={t('editTooltip')}
            >
              <Edit3 className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => onDelete(item)}
              className="flex h-8 w-8 items-center justify-center rounded text-vault-muted transition-colors duration-150 ease-vault hover:bg-vault-negative/10 hover:text-vault-negative sm:h-7 sm:w-7"
              title={t('deleteTooltip')}
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {isNote ? (
            <>
              {renderMemoBlock()}
              {renderChecklists()}
              {item.payload.fields.map(renderField)}
              {renderLinks()}
              {renderSnippet()}
            </>
          ) : (
            <>
              {item.payload.fields.map(renderField)}
              {renderSnippet()}
              {renderChecklists()}
              {renderLinks()}
              {renderMemoBlock()}
            </>
          )}
        </div>
      </div>

      <div className="mt-3 space-y-2 border-t border-vault-hairline pt-3">
        {(hasFields || hasSnippet || (isNote && hasMemo)) && (
          <div className="flex flex-wrap items-center gap-2">
            {hasFields && (
              <button
                type="button"
                onClick={() => void triggerCopy('env', toEnvFormat(item.payload.fields), true)}
                className={`inline-flex h-7 items-center gap-1.5 rounded border px-2 font-mono text-xs transition-colors duration-150 ease-vault active:scale-[0.98] ${
                  copiedKey === 'env'
                    ? 'border-vault-positive/40 bg-vault-positive/15 text-vault-positive'
                    : 'border-vault-hairline bg-vault-bg text-vault-secondary hover:bg-vault-raised hover:text-vault-text'
                }`}
              >
                {copiedKey === 'env' ? (
                  <Check className="h-4 w-4" strokeWidth={1.5} />
                ) : (
                  <FileCode className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
                )}
                <span>{copiedKey === 'env' ? t('copied') : '.env'}</span>
              </button>
            )}

            {bearerValue && (
              <button
                type="button"
                onClick={() => void triggerCopy('bearer', bearerValue, true)}
                className={`inline-flex h-7 items-center gap-1.5 rounded border px-2 font-mono text-xs transition-colors duration-150 ease-vault active:scale-[0.98] ${
                  copiedKey === 'bearer'
                    ? 'border-vault-positive/40 bg-vault-positive/15 text-vault-positive'
                    : 'border-vault-hairline bg-vault-bg text-vault-secondary hover:bg-vault-raised hover:text-vault-text'
                }`}
              >
                {copiedKey === 'bearer' ? (
                  <Check className="h-4 w-4" strokeWidth={1.5} />
                ) : (
                  <Key className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
                )}
                <span>{copiedKey === 'bearer' ? t('copied') : 'Bearer'}</span>
              </button>
            )}

            {hasFields && (
              <button
                type="button"
                onClick={() => void triggerCopy('json', toJsonFormat(item.payload.fields), true)}
                className={`inline-flex h-7 items-center gap-1.5 rounded border px-2 font-mono text-xs transition-colors duration-150 ease-vault active:scale-[0.98] ${
                  copiedKey === 'json'
                    ? 'border-vault-positive/40 bg-vault-positive/15 text-vault-positive'
                    : 'border-vault-hairline bg-vault-bg text-vault-secondary hover:bg-vault-raised hover:text-vault-text'
                }`}
              >
                {copiedKey === 'json' ? (
                  <Check className="h-4 w-4" strokeWidth={1.5} />
                ) : (
                  <Code2 className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
                )}
                <span>{copiedKey === 'json' ? t('copied') : 'JSON'}</span>
              </button>
            )}

            {hasSnippet && (
              <button
                type="button"
                onClick={() =>
                  void triggerCopy('snippet-btn', item.payload.snippet, isSnippetSecret)
                }
                className={`inline-flex h-7 items-center gap-1.5 rounded border px-2 font-mono text-xs transition-colors duration-150 ease-vault active:scale-[0.98] ${
                  copiedKey === 'snippet-btn'
                    ? 'border-vault-positive/40 bg-vault-positive/15 text-vault-positive'
                    : 'border-vault-hairline bg-vault-bg text-vault-secondary hover:bg-vault-raised hover:text-vault-text'
                }`}
              >
                {copiedKey === 'snippet-btn' ? (
                  <Check className="h-4 w-4" strokeWidth={1.5} />
                ) : (
                  <Terminal className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
                )}
                <span>
                  {copiedKey === 'snippet-btn'
                    ? t('copied')
                    : isNote
                      ? t('codeBlockLabel')
                      : t('snippetLabel')}
                </span>
              </button>
            )}

            {isNote && hasMemo && (
              <button
                type="button"
                onClick={() => {
                  const safeName =
                    item.title
                      .toLowerCase()
                      .replace(/[^a-z0-9가-힣._-]+/g, '-')
                      .replace(/^-+|-+$/g, '') || 'note';
                  downloadTextFile(
                    `${safeName}.md`,
                    `# ${item.title}\n\n${item.payload.memo}`,
                    'text/markdown;charset=utf-8'
                  );
                }}
                className="inline-flex h-7 items-center gap-1.5 rounded border border-vault-hairline bg-vault-bg px-2 font-mono text-xs text-vault-secondary transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text"
              >
                <Download className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
                <span>{t('saveMd')}</span>
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs tabular-nums text-vault-muted">
          <span>
            {t('createdLabel')} {formatTimestamp(item.created_at, true)}
          </span>
          <span>
            {t('updatedLabel')} {formatTimestamp(item.updated_at, true)}
          </span>
        </div>
      </div>
    </article>
  );
};
