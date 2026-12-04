import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  ExternalLink,
  FileUp,
  Globe,
  KeyRound,
  Layers,
  Plus,
  Star,
  StickyNote,
} from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { isGroupDirectoryItem } from '../lib/classifier';
import { formatTimestamp, parseUtcTimestamp } from '../lib/formatter';
import type { DecryptedCredential, SmartFilter } from '../types';
import { CredentialCard } from './CredentialCard';
import type { ModalTab } from './CredentialModal';

interface HomeOverviewProps {
  credentials: DecryptedCredential[];
  totalCount: number;
  credentialCount: number;
  browserLoginCount: number;
  noteCount: number;
  bookmarkCount: number;
  favoriteCount: number;
  expiringCount: number;
  onSelectSmartFilter: (filter: SmartFilter) => void;
  onSelectGroup: (groupName: string) => void;
  onAddToGroup: (groupName: string, serviceUrl: string | null) => void;
  onQuickNew: (tab: ModalTab) => void;
  onEdit: (item: DecryptedCredential) => void;
  onDuplicate: (item: DecryptedCredential) => void;
  onDelete: (item: DecryptedCredential) => void;
  onToggleFavorite: (id: string) => void;
  onToggleChecklist: (credentialId: string, checklistId: string) => void;
}

const MONOGRAM_TONES = [
  'border-sky-500/25 bg-sky-500/10 text-sky-600 dark:text-sky-300',
  'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  'border-indigo-500/25 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
  'border-vault-hairline bg-vault-raised text-vault-secondary',
];

function getMonogramTone(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return MONOGRAM_TONES[hash % MONOGRAM_TONES.length];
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

export const HomeOverview: React.FC<HomeOverviewProps> = ({
  credentials,
  totalCount,
  credentialCount,
  browserLoginCount,
  noteCount,
  bookmarkCount,
  favoriteCount,
  expiringCount,
  onSelectSmartFilter,
  onSelectGroup,
  onAddToGroup,
  onQuickNew,
  onEdit,
  onDuplicate,
  onDelete,
  onToggleFavorite,
  onToggleChecklist,
}) => {
  const { t } = useI18n();

  const groupSummaries = React.useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        total: number;
        creds: number;
        notes: number;
        serviceUrl: string | null;
        latestUpdated: string;
        latestTs: number;
      }
    >();

    for (const item of credentials) {
      if (!isGroupDirectoryItem(item)) continue;
      const key = item.service_name;
      const existing = map.get(key);
      const isNote = item.payload.entryType === 'note';
      const ts = parseUtcTimestamp(item.updated_at);

      if (!existing) {
        map.set(key, {
          name: key,
          total: 1,
          creds: isNote ? 0 : 1,
          notes: isNote ? 1 : 0,
          serviceUrl: item.service_url,
          latestUpdated: item.updated_at,
          latestTs: ts,
        });
      } else {
        existing.total += 1;
        if (isNote) existing.notes += 1;
        else existing.creds += 1;
        if (!existing.serviceUrl && item.service_url) existing.serviceUrl = item.service_url;
        if (ts > existing.latestTs) {
          existing.latestTs = ts;
          existing.latestUpdated = item.updated_at;
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [credentials]);

  const favorites = React.useMemo(
    () => credentials.filter((c) => c.is_favorite),
    [credentials]
  );

  const tiles: Array<{
    label: string;
    value: number;
    filter: SmartFilter;
    icon: React.ReactNode;
    danger?: boolean;
  }> = [
    {
      label: t('statCredentials'),
      value: credentialCount,
      filter: 'credentials',
      icon: <KeyRound className="h-4 w-4 text-vault-accent" strokeWidth={1.5} />,
    },
    {
      label: t('statBrowserLogins'),
      value: browserLoginCount,
      filter: 'logins',
      icon: <Globe className="h-4 w-4 text-vault-accent" strokeWidth={1.5} />,
    },
    {
      label: t('statNotes'),
      value: noteCount,
      filter: 'notes',
      icon: <StickyNote className="h-4 w-4 text-vault-secondary" strokeWidth={1.5} />,
    },
    {
      label: t('statBookmarks'),
      value: bookmarkCount,
      filter: 'bookmarks',
      icon: <Bookmark className="h-4 w-4 text-vault-secondary" strokeWidth={1.5} />,
    },
    {
      label: t('statFavorites'),
      value: favoriteCount,
      filter: 'favorites',
      icon: <Star className="h-4 w-4 text-vault-accent" strokeWidth={1.5} />,
    },
    {
      label: t('statExpiring'),
      value: expiringCount,
      filter: 'expiring',
      icon: (
        <AlertTriangle
          className={`h-4 w-4 ${expiringCount > 0 ? 'text-vault-negative' : 'text-vault-muted'}`}
          strokeWidth={1.5}
        />
      ),
      danger: expiringCount > 0,
    },
  ];

  return (
    <div className="animate-vault-enter space-y-6">
      {/* Asymmetric Bento Summary + Quick Actions */}
      <section className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-2xl border border-vault-hairline bg-vault-card p-5 shadow-vault-card lg:col-span-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-vault-muted">
                <Layers className="h-3.5 w-3.5 text-vault-accent" strokeWidth={1.5} />
                <span>{t('statTotal')}</span>
              </span>
              <div className="mt-2 flex items-baseline gap-2.5">
                <button
                  type="button"
                  onClick={() => onSelectSmartFilter('all')}
                  className="font-mono text-3xl font-medium tracking-tight tabular-nums text-vault-text transition-colors duration-150 hover:text-vault-accent"
                >
                  {totalCount}
                </button>
                <span className="font-mono text-xs tabular-nums text-vault-muted">
                  {t('groupsDirectory')} {groupSummaries.length}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectSmartFilter('all')}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-vault-hairline bg-vault-raised px-2.5 text-xs font-medium text-vault-secondary transition-colors duration-150 hover:border-vault-hairline-strong hover:text-vault-text"
            >
              <span>{t('viewAllItems')}</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-2 border-t border-vault-hairline pt-3.5">
            <button
              type="button"
              onClick={() => onQuickNew('credential')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-vault-btn-bg px-3 text-xs font-medium text-vault-btn-text transition-[background-color,transform] duration-150 ease-vault hover:bg-vault-btn-hover active:scale-[0.98]"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>{t('quickAddCred')}</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickNew('note')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-vault-hairline bg-vault-raised px-3 text-xs font-medium text-vault-text transition-colors duration-150 ease-vault hover:border-vault-hairline-strong hover:bg-vault-raised-hover"
            >
              <StickyNote className="h-3.5 w-3.5 text-vault-muted" strokeWidth={1.5} />
              <span>{t('quickAddNote')}</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickNew('markdown')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-vault-hairline bg-vault-bg px-3 text-xs font-medium text-vault-secondary transition-colors duration-150 ease-vault hover:border-vault-hairline-strong hover:text-vault-text"
            >
              <FileUp className="h-3.5 w-3.5 text-vault-muted" strokeWidth={1.5} />
              <span>{t('quickImport')}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:col-span-7">
          {tiles.map((tile) => (
            <button
              key={tile.filter}
              type="button"
              onClick={() => onSelectSmartFilter(tile.filter)}
              className="flex flex-col justify-between rounded-2xl border border-vault-hairline bg-vault-card p-4 text-left shadow-vault-card transition-[border-color,transform,background-color] duration-150 ease-vault hover:-translate-y-[1px] hover:border-vault-hairline-strong hover:bg-vault-raised/35"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-vault-muted">{tile.label}</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-vault-hairline bg-vault-bg">
                  {tile.icon}
                </span>
              </div>
              <span
                className={`mt-2.5 font-mono text-2xl font-medium tabular-nums ${
                  tile.danger ? 'text-vault-negative' : 'text-vault-text'
                }`}
              >
                {tile.value}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Groups Directory Grid */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-medium text-vault-text">{t('groupsDirectory')}</h2>
            <span className="font-mono text-xs tabular-nums text-vault-muted">
              {groupSummaries.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectSmartFilter('all')}
            className="inline-flex items-center gap-1 text-xs text-vault-secondary transition-colors duration-150 hover:text-vault-text"
          >
            <span>{t('viewAllItems')}</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {groupSummaries.map((grp) => (
            <div
              key={grp.name}
              role="button"
              tabIndex={0}
              onClick={() => onSelectGroup(grp.name)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectGroup(grp.name);
                }
              }}
              className="group flex cursor-pointer flex-col justify-between rounded-xl border border-vault-hairline bg-vault-card p-4 shadow-vault-card transition-[border-color,transform,background-color] duration-150 ease-vault hover:-translate-y-[1px] hover:border-vault-hairline-strong hover:bg-vault-raised/30 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-vault-accent"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-medium ${getMonogramTone(
                      grp.name
                    )}`}
                  >
                    {getMonogram(grp.name)}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-vault-text">{grp.name}</div>
                    <div className="mt-0.5 flex items-center gap-2 font-mono text-xs tabular-nums text-vault-muted">
                      {grp.creds > 0 && (
                        <span>
                          {t('credsShort')} {grp.creds}
                        </span>
                      )}
                      {grp.notes > 0 && (
                        <span>
                          {t('notesShort')} {grp.notes}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div
                  className="flex shrink-0 items-center gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  {grp.serviceUrl && (
                    <a
                      href={grp.serviceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={t('console')}
                      className="flex h-7 w-7 items-center justify-center rounded text-vault-muted transition-colors duration-150 hover:bg-vault-raised hover:text-vault-text"
                    >
                      <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onAddToGroup(grp.name, grp.serviceUrl)}
                    title={t('addToGroup')}
                    className="flex h-7 w-7 items-center justify-center rounded text-vault-muted transition-colors duration-150 hover:bg-vault-raised hover:text-vault-text"
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-vault-hairline pt-2.5 font-mono text-xs tabular-nums text-vault-muted">
                <span>
                  {t('latestUpdate')} {formatTimestamp(grp.latestUpdated, false)}
                </span>
                <span className="rounded bg-vault-raised px-1.5 py-0.5 text-vault-secondary">
                  {grp.total}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Pinned Favorites (Quick Access) */}
      {favorites.length > 0 && (
        <section>
          <div className="mb-3 flex items-center gap-2">
            <h2 className="text-sm font-medium text-vault-text">{t('pinnedFavorites')}</h2>
            <span className="font-mono text-xs tabular-nums text-vault-muted">
              {favorites.length}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {favorites.map((item) => (
              <CredentialCard
                key={item.id}
                item={item}
                searchTerms={[]}
                onEdit={onEdit}
                onDuplicate={onDuplicate}
                onDelete={onDelete}
                onToggleFavorite={onToggleFavorite}
                onToggleChecklist={onToggleChecklist}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
