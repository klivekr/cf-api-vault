import React, { useEffect, useRef } from 'react';
import {
  ArrowUpDown,
  LayoutGrid,
  List,
  Menu,
  Moon,
  Plus,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { useTheme } from '../context/ThemeContext';
import type { SortOption, ViewMode } from '../types';

interface SearchBarProps {
  query: string;
  onQueryChange: (val: string) => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  onAddNew: () => void;
  onAddNoteShortcut: () => void;
  matchedCount: number;
  totalCount: number;
  onOpenMobileSidebar?: () => void;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  query,
  onQueryChange,
  sortBy,
  onSortChange,
  viewMode,
  onViewModeChange,
  onAddNew,
  onAddNoteShortcut,
  matchedCount,
  totalCount,
  onOpenMobileSidebar,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { theme, toggleTheme } = useTheme();
  const { t } = useI18n();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        return;
      }

      const activeTag = (document.activeElement?.tagName ?? '').toLowerCase();
      const isTyping =
        activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select';

      if (e.key === '/' && !isTyping) {
        e.preventDefault();
        inputRef.current?.focus();
      } else if (e.key === 'Escape' && document.activeElement === inputRef.current) {
        onQueryChange('');
        inputRef.current?.blur();
      } else if (!isTyping && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === 'n') {
          e.preventDefault();
          onAddNew();
        } else if (key === 'm') {
          e.preventDefault();
          onAddNoteShortcut();
        } else if (key === 't') {
          e.preventDefault();
          toggleTheme();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onAddNew, onAddNoteShortcut, onQueryChange, toggleTheme]);

  return (
    <header className="sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-vault-hairline bg-vault-bg/95 px-4 py-3 sm:min-h-[64px] sm:px-6">
      {onOpenMobileSidebar && (
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="order-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-vault-hairline bg-vault-card text-vault-secondary transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text lg:hidden"
          title={t('menuOpen')}
        >
          <Menu className="h-4 w-4" strokeWidth={1.5} />
        </button>
      )}

      {/* Search Input */}
      <div className="relative order-2 min-w-[160px] flex-1">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-vault-muted"
          strokeWidth={1.5}
        />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={t('searchPlaceholder')}
          className="h-9 w-full rounded-lg border border-vault-hairline bg-vault-card pl-9 pr-20 text-sm text-vault-text placeholder-vault-muted shadow-vault-card outline-none transition-colors duration-150 ease-vault focus:border-vault-accent sm:pr-24"
        />
        <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
          {query ? (
            <>
              <span className="font-mono text-xs tabular-nums text-vault-secondary">
                {matchedCount}/{totalCount}
              </span>
              <button
                type="button"
                onClick={() => onQueryChange('')}
                className="flex h-6 w-6 items-center justify-center rounded text-vault-muted transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text"
                title={t('resetSearch')}
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </>
          ) : (
            <div className="hidden items-center gap-1 sm:flex">
              <kbd className="rounded border border-vault-hairline bg-vault-raised px-1.5 py-0.5 font-mono text-xs text-vault-muted">
                /
              </kbd>
              <kbd className="rounded border border-vault-hairline bg-vault-raised px-1.5 py-0.5 font-mono text-xs text-vault-muted">
                ⌘K
              </kbd>
            </div>
          )}
        </div>
      </div>

      {/* Unified Primary Action */}
      <button
        type="button"
        onClick={onAddNew}
        title={t('newItemTooltip')}
        className="order-3 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-vault-btn-bg px-3 text-xs font-medium text-vault-btn-text transition-[background-color,transform] duration-150 ease-vault hover:bg-vault-btn-hover active:scale-[0.98] sm:order-6 sm:px-4"
      >
        <Plus className="h-4 w-4" strokeWidth={1.5} />
        <span className="hidden sm:inline">{t('newItem')}</span>
        <span className="sm:hidden">{t('addShort')}</span>
      </button>

      {/* Secondary Controls */}
      <div className="order-4 flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
        <div className="relative flex h-9 flex-1 items-center rounded-lg border border-vault-hairline bg-vault-card px-2.5 shadow-vault-card sm:flex-none">
          <ArrowUpDown className="mr-1.5 h-4 w-4 shrink-0 text-vault-muted" strokeWidth={1.5} />
          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as SortOption)}
            title={t('sortTooltip')}
            className="h-full w-full bg-transparent pr-1 text-xs font-medium text-vault-text outline-none sm:w-auto"
          >
            <option value="default" className="bg-vault-card text-vault-text">
              {t('sortDefault')}
            </option>
            <option value="updated_desc" className="bg-vault-card text-vault-text">
              {t('sortUpdated')}
            </option>
            <option value="created_desc" className="bg-vault-card text-vault-text">
              {t('sortCreated')}
            </option>
            <option value="name_asc" className="bg-vault-card text-vault-text">
              {t('sortName')}
            </option>
            <option value="expires_asc" className="bg-vault-card text-vault-text">
              {t('sortExpires')}
            </option>
          </select>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          title={theme === 'dark' ? t('switchToLight') : t('switchToDark')}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-vault-hairline bg-vault-card text-vault-secondary shadow-vault-card transition-colors duration-150 ease-vault hover:bg-vault-raised-hover hover:text-vault-text active:scale-[0.98]"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" strokeWidth={1.5} />
          ) : (
            <Moon className="h-4 w-4" strokeWidth={1.5} />
          )}
        </button>

        <div className="flex h-9 shrink-0 items-center rounded-lg border border-vault-hairline bg-vault-raised p-1">
          <button
            type="button"
            onClick={() => onViewModeChange('grouped')}
            className={`flex h-7 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors duration-150 ease-vault ${
              viewMode === 'grouped'
                ? 'bg-vault-card text-vault-text shadow-vault-card'
                : 'text-vault-muted hover:text-vault-secondary'
            }`}
            title={t('groupView')}
          >
            <LayoutGrid className="h-4 w-4" strokeWidth={1.5} />
            <span className="hidden xl:inline">{t('groupView')}</span>
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('compact')}
            className={`flex h-7 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors duration-150 ease-vault ${
              viewMode === 'compact'
                ? 'bg-vault-card text-vault-text shadow-vault-card'
                : 'text-vault-muted hover:text-vault-secondary'
            }`}
            title={t('listView')}
          >
            <List className="h-4 w-4" strokeWidth={1.5} />
            <span className="hidden xl:inline">{t('listView')}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
