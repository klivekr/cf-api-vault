import React from 'react';
import {
  AlertTriangle,
  Bookmark,
  Folder,
  Globe,
  Hash,
  Home,
  KeyRound,
  Layers,
  Lock,
  Settings,
  ShieldCheck,
  Star,
  StickyNote,
} from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import type { SmartFilter } from '../types';

interface GroupCount {
  name: string;
  count: number;
}

interface SidebarProps {
  vaultTitle: string;
  activePage: 'vault' | 'settings';
  totalCount: number;
  credentialCount: number;
  browserLoginCount: number;
  noteCount: number;
  bookmarkCount: number;
  favoriteCount: number;
  expiringCount: number;
  groups: GroupCount[];
  tags: GroupCount[];
  smartFilter: SmartFilter;
  selectedGroup: string | null;
  selectedTag: string | null;
  remainingSeconds: number;
  autoClearClipboard: boolean;
  onGoHome: () => void;
  onSelectSmartFilter: (filter: SmartFilter) => void;
  onSelectGroup: (group: string | null) => void;
  onSelectTag: (tag: string | null) => void;
  onOpenSettings: () => void;
  onLock: () => void;
}

function formatCountdown(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const Sidebar: React.FC<SidebarProps> = ({
  vaultTitle,
  activePage,
  totalCount,
  credentialCount,
  browserLoginCount,
  noteCount,
  bookmarkCount,
  favoriteCount,
  expiringCount,
  groups,
  tags,
  smartFilter,
  selectedGroup,
  selectedTag,
  remainingSeconds,
  autoClearClipboard,
  onGoHome,
  onSelectSmartFilter,
  onSelectGroup,
  onSelectTag,
  onOpenSettings,
  onLock,
}) => {
  const { t } = useI18n();

  const navBtnClass = (active: boolean) =>
    `flex h-8 w-full items-center justify-between rounded-lg px-2 text-[13px] transition-colors duration-150 ease-vault ${
      active
        ? 'bg-vault-card font-medium text-vault-text shadow-vault-card ring-1 ring-vault-hairline'
        : 'text-vault-secondary hover:bg-vault-card/60 hover:text-vault-text'
    }`;

  const isVaultView = activePage === 'vault';

  return (
    <aside className="flex h-full w-[264px] shrink-0 flex-col border-r border-vault-hairline bg-vault-sidebar">
      {/* Branding (click -> Home) + Integrated Lock Timer Button */}
      <div className="flex h-16 items-center justify-between gap-2 border-b border-vault-hairline px-4">
        <button
          type="button"
          onClick={onGoHome}
          title={t('goHomeTooltip')}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-lg py-1 text-left transition-opacity duration-150 ease-vault hover:opacity-80"
        >
          <ShieldCheck className="h-5 w-5 shrink-0 text-vault-text" strokeWidth={1.5} />
          <span className="truncate text-[15px] font-medium tracking-tight text-vault-text">
            {vaultTitle}
          </span>
        </button>

        <button
          type="button"
          onClick={onLock}
          title={t('lockTooltip')}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-vault-hairline bg-vault-card px-2.5 font-mono text-xs tabular-nums text-vault-secondary shadow-vault-inset transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text active:scale-[0.98]"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-vault-positive" />
          <span>{formatCountdown(remainingSeconds)}</span>
          <Lock className="h-3.5 w-3.5 text-vault-muted" strokeWidth={1.5} />
        </button>
      </div>

      {/* Scrollable Navigation */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {/* Smart Filters */}
        <div>
          <div className="mb-2 px-2 text-xs font-medium text-vault-muted">{t('viewSection')}</div>
          <div className="space-y-1">
            <button
              type="button"
              onClick={onGoHome}
              className={navBtnClass(
                isVaultView && smartFilter === 'home' && !selectedGroup && !selectedTag
              )}
            >
              <span className="flex items-center gap-2">
                <span className="flex w-4 justify-center">
                  <Home
                    className={`h-4 w-4 ${
                      isVaultView && smartFilter === 'home' && !selectedGroup && !selectedTag
                        ? 'text-vault-accent'
                        : 'text-vault-muted'
                    }`}
                    strokeWidth={1.5}
                  />
                </span>
                <span>{t('navHome')}</span>
              </span>
              <span className="font-mono text-xs tabular-nums text-vault-muted">
                {groups.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectSmartFilter('all');
                onSelectGroup(null);
                onSelectTag(null);
              }}
              className={navBtnClass(
                isVaultView && smartFilter === 'all' && !selectedGroup && !selectedTag
              )}
            >
              <span className="flex items-center gap-2">
                <span className="flex w-4 justify-center">
                  <Layers
                    className={`h-4 w-4 ${
                      isVaultView && smartFilter === 'all' && !selectedGroup && !selectedTag
                        ? 'text-vault-accent'
                        : 'text-vault-muted'
                    }`}
                    strokeWidth={1.5}
                  />
                </span>
                <span>{t('navAll')}</span>
              </span>
              <span className="font-mono text-xs tabular-nums text-vault-muted">{totalCount}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectSmartFilter('credentials');
                onSelectGroup(null);
              }}
              className={navBtnClass(isVaultView && smartFilter === 'credentials')}
            >
              <span className="flex items-center gap-2">
                <span className="flex w-4 justify-center">
                  <KeyRound
                    className={`h-4 w-4 ${
                      isVaultView && smartFilter === 'credentials'
                        ? 'text-vault-accent'
                        : 'text-vault-muted'
                    }`}
                    strokeWidth={1.5}
                  />
                </span>
                <span>{t('navCredentials')}</span>
              </span>
              <span className="font-mono text-xs tabular-nums text-vault-muted">
                {credentialCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectSmartFilter('logins');
                onSelectGroup(null);
              }}
              className={navBtnClass(isVaultView && smartFilter === 'logins')}
            >
              <span className="flex items-center gap-2">
                <span className="flex w-4 justify-center">
                  <Globe
                    className={`h-4 w-4 ${
                      isVaultView && smartFilter === 'logins'
                        ? 'text-vault-accent'
                        : 'text-vault-muted'
                    }`}
                    strokeWidth={1.5}
                  />
                </span>
                <span>{t('navBrowserLogins')}</span>
              </span>
              <span className="font-mono text-xs tabular-nums text-vault-muted">
                {browserLoginCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectSmartFilter('notes');
                onSelectGroup(null);
              }}
              className={navBtnClass(isVaultView && smartFilter === 'notes')}
            >
              <span className="flex items-center gap-2">
                <span className="flex w-4 justify-center">
                  <StickyNote
                    className={`h-4 w-4 ${
                      isVaultView && smartFilter === 'notes'
                        ? 'text-vault-accent'
                        : 'text-vault-muted'
                    }`}
                    strokeWidth={1.5}
                  />
                </span>
                <span>{t('navNotes')}</span>
              </span>
              <span className="font-mono text-xs tabular-nums text-vault-muted">{noteCount}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectSmartFilter('bookmarks');
                onSelectGroup(null);
              }}
              className={navBtnClass(isVaultView && smartFilter === 'bookmarks')}
            >
              <span className="flex items-center gap-2">
                <span className="flex w-4 justify-center">
                  <Bookmark
                    className={`h-4 w-4 ${
                      isVaultView && smartFilter === 'bookmarks'
                        ? 'text-vault-accent'
                        : 'text-vault-muted'
                    }`}
                    strokeWidth={1.5}
                  />
                </span>
                <span>{t('navBookmarks')}</span>
              </span>
              <span className="font-mono text-xs tabular-nums text-vault-muted">
                {bookmarkCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectSmartFilter('favorites');
                onSelectGroup(null);
              }}
              className={navBtnClass(isVaultView && smartFilter === 'favorites')}
            >
              <span className="flex items-center gap-2">
                <span className="flex w-4 justify-center">
                  <Star
                    className={`h-4 w-4 ${
                      isVaultView && smartFilter === 'favorites'
                        ? 'text-vault-accent'
                        : 'text-vault-muted'
                    }`}
                    strokeWidth={1.5}
                  />
                </span>
                <span>{t('navFavorites')}</span>
              </span>
              <span className="font-mono text-xs tabular-nums text-vault-muted">
                {favoriteCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectSmartFilter('expiring');
                onSelectGroup(null);
              }}
              className={navBtnClass(isVaultView && smartFilter === 'expiring')}
            >
              <span className="flex items-center gap-2">
                <span className="flex w-4 justify-center">
                  <AlertTriangle
                    className={`h-4 w-4 ${
                      (isVaultView && smartFilter === 'expiring') || expiringCount > 0
                        ? 'text-vault-negative'
                        : 'text-vault-muted'
                    }`}
                    strokeWidth={1.5}
                  />
                </span>
                <span>{t('navExpiring')}</span>
              </span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  expiringCount > 0 ? 'text-vault-negative' : 'text-vault-muted'
                }`}
              >
                {expiringCount}
              </span>
            </button>
          </div>
        </div>

        {/* Unified Groups */}
        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between px-2">
            <span className="text-xs font-medium text-vault-muted">
              {t('groupsSection')} ({groups.length})
            </span>
            {selectedGroup && (
              <button
                type="button"
                onClick={() => onSelectGroup(null)}
                className="text-xs text-vault-accent hover:underline"
              >
                {t('clear')}
              </button>
            )}
          </div>
          {groups.length === 0 ? (
            <div className="px-2 py-2 text-xs text-vault-muted">{t('noGroups')}</div>
          ) : (
            <div className="space-y-1">
              {groups.map((grp) => {
                const active = isVaultView && selectedGroup === grp.name;
                return (
                  <button
                    key={grp.name}
                    type="button"
                    onClick={() => onSelectGroup(active ? null : grp.name)}
                    className={navBtnClass(active)}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="flex w-4 shrink-0 justify-center">
                        <Folder
                          className={`h-4 w-4 ${active ? 'text-vault-accent' : 'text-vault-muted'}`}
                          strokeWidth={1.5}
                        />
                      </span>
                      <span className="truncate">{grp.name}</span>
                    </span>
                    <span className="ml-2 shrink-0 font-mono text-xs tabular-nums text-vault-muted">
                      {grp.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Optional Free-Form Tags */}
        {tags.length > 0 && (
          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between px-2">
              <span className="text-xs font-medium text-vault-muted">
                {t('tagsSection')} ({tags.length})
              </span>
              {selectedTag && (
                <button
                  type="button"
                  onClick={() => onSelectTag(null)}
                  className="text-xs text-vault-accent hover:underline"
                >
                  {t('clear')}
                </button>
              )}
            </div>
            <div className="space-y-1">
              {tags.map((tag) => {
                const active = isVaultView && selectedTag === tag.name;
                return (
                  <button
                    key={tag.name}
                    type="button"
                    onClick={() => onSelectTag(active ? null : tag.name)}
                    className={navBtnClass(active)}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="flex w-4 shrink-0 justify-center">
                        <Hash
                          className={`h-4 w-4 ${active ? 'text-vault-accent' : 'text-vault-muted'}`}
                          strokeWidth={1.5}
                        />
                      </span>
                      <span className="truncate">{tag.name}</span>
                    </span>
                    <span className="ml-2 shrink-0 font-mono text-xs tabular-nums text-vault-muted">
                      {tag.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Clean Single Settings Footer */}
      <div className="border-t border-vault-hairline p-4">
        <button
          type="button"
          onClick={onOpenSettings}
          className={navBtnClass(activePage === 'settings')}
        >
          <span className="flex items-center gap-2">
            <span className="flex w-4 justify-center">
              <Settings
                className={`h-4 w-4 ${
                  activePage === 'settings' ? 'text-vault-accent' : 'text-vault-muted'
                }`}
                strokeWidth={1.5}
              />
            </span>
            <span>{t('settings')}</span>
          </span>
          {autoClearClipboard && (
            <span className="h-1.5 w-1.5 rounded-full bg-vault-positive" title={t('autoClearActiveTip')} />
          )}
        </button>
      </div>
    </aside>
  );
};
