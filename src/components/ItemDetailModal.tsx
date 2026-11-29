import React from 'react';
import { ExternalLink, X } from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import type { DecryptedCredential } from '../types';
import { CredentialCard } from './CredentialCard';

interface ItemDetailModalProps {
  item: DecryptedCredential | null;
  searchTerms: string[];
  onClose: () => void;
  onEdit: (item: DecryptedCredential) => void;
  onDuplicate: (item: DecryptedCredential) => void;
  onDelete: (item: DecryptedCredential) => void;
  onToggleFavorite: (id: string) => void;
  onToggleChecklist: (credentialId: string, checklistId: string) => void;
}

export const ItemDetailModal: React.FC<ItemDetailModalProps> = ({
  item,
  searchTerms,
  onClose,
  onEdit,
  onDuplicate,
  onDelete,
  onToggleFavorite,
  onToggleChecklist,
}) => {
  const { t } = useI18n();
  if (!item) return null;

  const hasSubLabel = item.account_label && item.account_label !== 'default';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 sm:p-4"
      onClick={onClose}
    >
      <div
        className="animate-vault-enter flex h-full w-full flex-col overflow-hidden border-vault-hairline bg-vault-bg shadow-vault-float sm:h-auto sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl sm:border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Context Strip */}
        <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-vault-hairline bg-vault-card px-5">
          <div className="flex min-w-0 items-center gap-2 text-xs text-vault-secondary">
            <span className="truncate font-medium text-vault-text">{item.service_name}</span>
            {hasSubLabel && (
              <>
                <span className="text-vault-muted">/</span>
                <span className="truncate font-mono">{item.account_label}</span>
              </>
            )}
            {item.service_url && (
              <a
                href={item.service_url}
                target="_blank"
                rel="noopener noreferrer"
                title={item.service_url}
                className="ml-1 inline-flex h-6 shrink-0 items-center gap-1 rounded border border-vault-hairline bg-vault-raised px-2 text-xs text-vault-secondary hover:text-vault-text"
              >
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>{t('console')}</span>
              </a>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-vault-muted transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Scrollable Full Detail Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <CredentialCard
            item={item}
            searchTerms={searchTerms}
            onEdit={(target) => {
              onClose();
              onEdit(target);
            }}
            onDuplicate={(target) => {
              onClose();
              onDuplicate(target);
            }}
            onDelete={(target) => {
              onClose();
              onDelete(target);
            }}
            onToggleFavorite={onToggleFavorite}
            onToggleChecklist={onToggleChecklist}
          />
        </div>
      </div>
    </div>
  );
};
