import React from 'react';
import { ExternalLink, Plus, User } from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import type { DecryptedCredential } from '../types';
import { CredentialCard } from './CredentialCard';
import { HighlightText } from './HighlightText';

interface ServiceGroupProps {
  serviceName: string;
  items: DecryptedCredential[];
  searchTerms: string[];
  onAddToGroup: (serviceName: string, serviceUrl: string | null) => void;
  onEdit: (item: DecryptedCredential) => void;
  onDuplicate: (item: DecryptedCredential) => void;
  onDelete: (item: DecryptedCredential) => void;
  onToggleFavorite: (id: string) => void;
  onToggleChecklist: (credentialId: string, checklistId: string) => void;
}

function getMonogram(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return 'V';
  const words = cleaned.split(/[\s._/-]+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export const ServiceGroup: React.FC<ServiceGroupProps> = ({
  serviceName,
  items,
  searchTerms,
  onAddToGroup,
  onEdit,
  onDuplicate,
  onDelete,
  onToggleFavorite,
  onToggleChecklist,
}) => {
  const { t } = useI18n();
  const firstWithUrl = items.find((i) => i.service_url);
  const serviceUrl = firstWithUrl?.service_url ?? null;

  const accountMap = new Map<string, DecryptedCredential[]>();
  for (const item of items) {
    const acct = item.account_label?.trim() || 'default';
    if (!accountMap.has(acct)) accountMap.set(acct, []);
    accountMap.get(acct)!.push(item);
  }

  return (
    <section className="rounded-2xl border border-vault-hairline bg-vault-card/60 p-4 shadow-vault-card sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-vault-hairline pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-vault-hairline bg-vault-raised font-mono text-xs font-medium text-vault-secondary">
            {getMonogram(serviceName)}
          </div>
          <h2 className="truncate text-base font-medium text-vault-text">
            <HighlightText text={serviceName} terms={searchTerms} />
          </h2>
          <span className="font-mono text-xs tabular-nums text-vault-muted">{items.length}</span>
          {serviceUrl && (
            <a
              href={serviceUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={serviceUrl}
              className="ml-1 inline-flex h-6 items-center gap-1 rounded border border-vault-hairline bg-vault-raised px-2 text-xs text-vault-secondary transition-colors duration-150 ease-vault hover:text-vault-text"
            >
              <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">{t('console')}</span>
            </a>
          )}
        </div>

        <button
          type="button"
          onClick={() => onAddToGroup(serviceName, serviceUrl)}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-vault-hairline bg-vault-raised px-3 text-xs font-medium text-vault-text shadow-vault-inset transition-colors duration-150 ease-vault hover:bg-vault-raised-hover active:scale-[0.98]"
        >
          <Plus className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
          <span>{t('addToGroup')}</span>
        </button>
      </div>

      <div className="space-y-6">
        {Array.from(accountMap.entries()).map(([accountLabel, acctItems]) => {
          const showSubHeader = accountLabel !== 'default';
          return (
            <div key={accountLabel}>
              {showSubHeader && (
                <div className="mb-3 flex items-center gap-2 text-xs text-vault-secondary">
                  <User className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
                  <span className="font-mono text-vault-text">
                    <HighlightText text={accountLabel} terms={searchTerms} />
                  </span>
                  <span className="font-mono tabular-nums text-vault-muted">
                    {acctItems.length}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {acctItems.map((item) => (
                  <CredentialCard
                    key={item.id}
                    item={item}
                    searchTerms={searchTerms}
                    onEdit={onEdit}
                    onDuplicate={onDuplicate}
                    onDelete={onDelete}
                    onToggleFavorite={onToggleFavorite}
                    onToggleChecklist={onToggleChecklist}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
