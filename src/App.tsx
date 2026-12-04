import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  CopyPlus,
  Edit3,
  ExternalLink,
  Lock,
  Plus,
  ShieldCheck,
  Star,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { CredentialCard } from './components/CredentialCard';
import { CredentialModal, type ModalTab } from './components/CredentialModal';
import { HighlightText } from './components/HighlightText';
import { HomeOverview } from './components/HomeOverview';
import { ItemDetailModal } from './components/ItemDetailModal';
import { LockScreen } from './components/LockScreen';
import { SearchBar } from './components/SearchBar';
import { ServiceGroup } from './components/ServiceGroup';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { I18nProvider, useI18n } from './context/I18nContext';
import { ThemeProvider } from './context/ThemeContext';
import { VaultProvider, useVault } from './context/VaultContext';
import {
  isApiCredentialItem,
  isBookmarkItem,
  isBrowserLoginItem,
  isGroupDirectoryItem,
  isSecureNoteItem,
  SYSTEM_CLASSIFIER_TAGS,
} from './lib/classifier';
import {
  findBearerToken,
  formatTimestamp,
  getDaysUntilExpiry,
  parseUtcTimestamp,
  toEnvFormat,
} from './lib/formatter';
import type {
  CredentialFormInput,
  DecryptedCredential,
  EntryType,
  ImportSourceFormat,
  SmartFilter,
  SortOption,
  ViewMode,
} from './types';

const SORT_STORAGE_KEY = 'klive-vault-sort';

function makeId(): string {
  return Math.random().toString(36).slice(2, 10);
}

const VaultWorkspace: React.FC = () => {
  const { t } = useI18n();
  const {
    phase,
    vaultTitle,
    credentials,
    remainingSeconds,
    autoClearClipboard,
    copyToClipboard,
    lockVault,
    saveCredential,
    deleteCredential,
    toggleFavorite,
    toggleChecklistItem,
    bulkImportCredentials,
  } = useVault();

  const [activePage, setActivePage] = useState<'vault' | 'settings'>(() =>
    typeof window !== 'undefined' && window.location.hash === '#settings' ? 'settings' : 'vault'
  );
  const [modalImportFormat, setModalImportFormat] = useState<ImportSourceFormat>('markdown');
  const [query, setQuery] = useState('');
  const [smartFilter, setSmartFilter] = useState<SmartFilter>('home');
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('grouped');
  const [sortBy, setSortBy] = useState<SortOption>(() => {
    try {
      const saved = window.localStorage.getItem(SORT_STORAGE_KEY);
      if (
        saved === 'default' ||
        saved === 'updated_desc' ||
        saved === 'created_desc' ||
        saved === 'name_asc' ||
        saved === 'expires_asc'
      ) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'default';
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<ModalTab>('credential');
  const [modalInitialData, setModalInitialData] = useState<CredentialFormInput | null>(null);
  const [modalMetaTimestamps, setModalMetaTimestamps] = useState<{
    created_at: string;
    updated_at: string;
  } | null>(null);

  const [detailItemId, setDetailItemId] = useState<string | null>(null);
  const [extraFieldsRowId, setExtraFieldsRowId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DecryptedCredential | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [compactCopied, setCompactCopied] = useState<string | null>(null);

  // Quick Note Capture state
  const [quickNoteExpanded, setQuickNoteExpanded] = useState(false);
  const [quickNoteTitle, setQuickNoteTitle] = useState('');
  const [quickNoteBody, setQuickNoteBody] = useState('');
  const [quickNoteSecret, setQuickNoteSecret] = useState(false);
  const [quickNoteSaving, setQuickNoteSaving] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(SORT_STORAGE_KEY, sortBy);
    } catch {
      // ignore storage errors
    }
  }, [sortBy]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const searchTerms = useMemo(
    () =>
      query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean),
    [query]
  );

  const credentialCount = useMemo(
    () => credentials.filter(isApiCredentialItem).length,
    [credentials]
  );

  const browserLoginCount = useMemo(
    () => credentials.filter(isBrowserLoginItem).length,
    [credentials]
  );

  const noteCount = useMemo(
    () => credentials.filter(isSecureNoteItem).length,
    [credentials]
  );

  const bookmarkCount = useMemo(
    () => credentials.filter(isBookmarkItem).length,
    [credentials]
  );

  const expiringCount = useMemo(
    () =>
      credentials.filter((c) => {
        const d = getDaysUntilExpiry(c.expires_at);
        return d !== null && d <= 30;
      }).length,
    [credentials]
  );

  const favoriteCount = useMemo(
    () => credentials.filter((c) => c.is_favorite).length,
    [credentials]
  );

  const groupsList = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of credentials) {
      if (!isGroupDirectoryItem(item)) continue;
      map.set(item.service_name, (map.get(item.service_name) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));
  }, [credentials]);

  const tagsList = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of credentials) {
      for (const tag of item.payload.tags ?? []) {
        if (SYSTEM_CLASSIFIER_TAGS.has(tag.toLowerCase())) continue;
        map.set(tag, (map.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));
  }, [credentials]);

  const filteredAndSortedCredentials = useMemo(() => {
    const filtered = credentials.filter((item) => {
      if (smartFilter === 'credentials' && !isApiCredentialItem(item)) return false;
      if (smartFilter === 'logins' && !isBrowserLoginItem(item)) return false;
      if (smartFilter === 'notes' && !isSecureNoteItem(item)) return false;
      if (smartFilter === 'bookmarks' && !isBookmarkItem(item)) return false;
      if (smartFilter === 'favorites' && !item.is_favorite) return false;
      if (smartFilter === 'expiring') {
        const days = getDaysUntilExpiry(item.expires_at);
        if (days === null || days > 30) return false;
      }
      if (selectedGroup && item.service_name !== selectedGroup) return false;
      if (selectedTag && !(item.payload.tags ?? []).includes(selectedTag)) return false;

      if (searchTerms.length > 0) {
        const haystack = [
          item.service_name,
          item.service_url ?? '',
          item.account_label === 'default' ? '' : item.account_label,
          item.title,
          item.expires_at ?? '',
          ...(item.payload.tags ?? []),
          item.payload.snippet,
          item.payload.memo,
          ...(item.payload.checklists ?? []).map((c) => c.text),
          ...(item.payload.links ?? []).flatMap((l) => [l.label, l.url]),
          ...item.payload.fields.flatMap((f) => [f.label, f.value]),
        ]
          .join('\n')
          .toLowerCase();

        for (const term of searchTerms) {
          if (!haystack.includes(term)) return false;
        }
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'updated_desc') {
        return parseUtcTimestamp(b.updated_at) - parseUtcTimestamp(a.updated_at);
      }
      if (sortBy === 'created_desc') {
        return parseUtcTimestamp(b.created_at) - parseUtcTimestamp(a.created_at);
      }
      if (sortBy === 'name_asc') {
        const svcCmp = a.service_name.localeCompare(b.service_name);
        return svcCmp !== 0 ? svcCmp : a.title.localeCompare(b.title);
      }
      if (sortBy === 'expires_asc') {
        const da = getDaysUntilExpiry(a.expires_at);
        const db = getDaysUntilExpiry(b.expires_at);
        if (da === null && db === null) return a.title.localeCompare(b.title);
        if (da === null) return 1;
        if (db === null) return -1;
        return da - db;
      }
      if (a.is_favorite !== b.is_favorite) return a.is_favorite ? -1 : 1;
      const svcCmp = a.service_name.localeCompare(b.service_name);
      if (svcCmp !== 0) return svcCmp;
      return parseUtcTimestamp(b.updated_at) - parseUtcTimestamp(a.updated_at);
    });
  }, [credentials, searchTerms, selectedGroup, selectedTag, smartFilter, sortBy]);

  const groupedServices = useMemo(() => {
    const map = new Map<string, DecryptedCredential[]>();
    for (const item of filteredAndSortedCredentials) {
      if (!map.has(item.service_name)) map.set(item.service_name, []);
      map.get(item.service_name)!.push(item);
    }
    return Array.from(map.entries());
  }, [filteredAndSortedCredentials]);

  const detailItem = useMemo(
    () => (detailItemId ? credentials.find((c) => c.id === detailItemId) ?? null : null),
    [credentials, detailItemId]
  );

  if (phase === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-vault-bg text-vault-secondary">
        <div className="flex items-center gap-2 text-sm">
          <Lock className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
          <span>{vaultTitle}</span>
        </div>
      </div>
    );
  }

  if (phase === 'setup' || phase === 'locked') {
    return <LockScreen />;
  }

  const goHome = () => {
    setActivePage('vault');
    setSmartFilter('home');
    setSelectedGroup(null);
    setSelectedTag(null);
    setQuery('');
    setMobileSidebarOpen(false);
  };

  const openUnifiedModal = (
    tab: ModalTab = 'credential',
    groupName = '',
    serviceUrl: string | null = null,
    importFmt: ImportSourceFormat = 'markdown'
  ) => {
    const entryType: EntryType = tab === 'note' ? 'note' : 'credential';
    setModalImportFormat(importFmt);
    setModalTab(tab);
    setModalMetaTimestamps(null);
    setModalInitialData({
      service_name: groupName || (entryType === 'note' ? t('navNotes') : ''),
      service_url: serviceUrl ?? '',
      account_label: '',
      title: '',
      expires_at: '',
      is_favorite: false,
      payload: {
        entryType,
        tags: selectedTag ? [selectedTag] : [],
        fields:
          entryType === 'credential'
            ? [{ id: makeId(), label: 'API Key', value: '', isSecret: true, isMultiline: false }]
            : [],
        checklists: [],
        links: [],
        snippet: '',
        snippetIsSecret: true,
        memo: '',
        memoIsSecret: false,
      },
    });
    setModalOpen(true);
  };

  const openEditModal = (item: DecryptedCredential) => {
    const entryType = item.payload.entryType ?? 'credential';
    setModalTab(entryType);
    setModalMetaTimestamps({ created_at: item.created_at, updated_at: item.updated_at });
    setModalInitialData({
      id: item.id,
      service_name: item.service_name,
      service_url: item.service_url ?? '',
      account_label: item.account_label,
      title: item.title,
      expires_at: item.expires_at ?? '',
      is_favorite: item.is_favorite,
      payload: {
        ...item.payload,
        entryType,
        tags: [...(item.payload.tags ?? [])],
        checklists: (item.payload.checklists ?? []).map((c) => ({ ...c })),
        links: (item.payload.links ?? []).map((l) => ({ ...l })),
        snippetIsSecret: item.payload.snippetIsSecret ?? true,
        memoIsSecret: item.payload.memoIsSecret ?? false,
      },
    });
    setModalOpen(true);
  };

  const openDuplicateModal = (item: DecryptedCredential) => {
    const entryType = item.payload.entryType ?? 'credential';
    setModalTab(entryType);
    setModalMetaTimestamps(null);
    setModalInitialData({
      service_name: item.service_name,
      service_url: item.service_url ?? '',
      account_label: item.account_label,
      title: `${item.title} (Copy)`,
      expires_at: item.expires_at ?? '',
      is_favorite: false,
      payload: {
        entryType,
        tags: [...(item.payload.tags ?? [])],
        fields: item.payload.fields.map((f) => ({ ...f, id: makeId() })),
        checklists: (item.payload.checklists ?? []).map((c) => ({ ...c, id: makeId() })),
        links: (item.payload.links ?? []).map((l) => ({ ...l, id: makeId() })),
        snippet: item.payload.snippet,
        snippetIsSecret: item.payload.snippetIsSecret ?? true,
        memo: item.payload.memo,
        memoIsSecret: item.payload.memoIsSecret ?? false,
      },
    });
    setModalOpen(true);
  };

  const handleQuickNoteSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickNoteTitle.trim() && !quickNoteBody.trim()) return;
    try {
      setQuickNoteSaving(true);
      await saveCredential({
        service_name: selectedGroup || t('navNotes'),
        service_url: '',
        account_label: 'default',
        title: quickNoteTitle.trim() || quickNoteBody.trim().split('\n')[0].slice(0, 40),
        expires_at: '',
        is_favorite: false,
        payload: {
          entryType: 'note',
          tags: selectedTag ? [selectedTag] : [],
          fields: [],
          checklists: [],
          links: [],
          snippet: '',
          snippetIsSecret: true,
          memo: quickNoteBody.trim(),
          memoIsSecret: quickNoteSecret,
        },
      });
      setQuickNoteTitle('');
      setQuickNoteBody('');
      setQuickNoteSecret(false);
      setQuickNoteExpanded(false);
      showToast(t('toastNoteSaved'));
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('errSaveFailed'));
    } finally {
      setQuickNoteSaving(false);
    }
  };

  const handleCompactCopy = async (id: string, text: string, isSensitive = true) => {
    await copyToClipboard(text, isSensitive);
    setCompactCopied(id);
    window.setTimeout(() => {
      setCompactCopied((prev) => (prev === id ? null : prev));
    }, 1500);
  };

  const sidebarProps = {
    vaultTitle,
    activePage,
    totalCount: credentials.length,
    credentialCount,
    browserLoginCount,
    noteCount,
    bookmarkCount,
    favoriteCount,
    expiringCount,
    groups: groupsList,
    tags: tagsList,
    smartFilter,
    selectedGroup,
    selectedTag,
    remainingSeconds,
    autoClearClipboard,
    onGoHome: goHome,
    onSelectSmartFilter: (f: SmartFilter) => {
      setSmartFilter(f);
      setActivePage('vault');
      setMobileSidebarOpen(false);
    },
    onSelectGroup: (g: string | null) => {
      setSelectedGroup(g);
      setActivePage('vault');
      setMobileSidebarOpen(false);
    },
    onSelectTag: (tg: string | null) => {
      setSelectedTag(tg);
      setActivePage('vault');
      setMobileSidebarOpen(false);
    },
    onOpenSettings: () => {
      setActivePage('settings');
      setMobileSidebarOpen(false);
    },
    onLock: () => void lockVault(),
  };

  const filterLabelMap: Record<SmartFilter, string> = {
    home: t('navHome'),
    all: t('navAll'),
    credentials: t('navCredentials'),
    logins: t('navBrowserLogins'),
    notes: t('navNotes'),
    bookmarks: t('navBookmarks'),
    favorites: t('navFavorites'),
    expiring: t('navExpiring'),
  };

  const isHomeMode =
    smartFilter === 'home' && !selectedGroup && !selectedTag && !query.trim();

  const renderQuickCopyChips = (item: DecryptedCredential) => {
    const isNote = item.payload.entryType === 'note';
    const fields = item.payload.fields;
    const bearer = findBearerToken(fields);
    const isSnippetSecret = item.payload.snippetIsSecret !== false;
    const visibleFields = fields.length <= 3 ? fields : fields.slice(0, 2);
    const hiddenFields = fields.length <= 3 ? [] : fields.slice(2);
    const extraOpen = extraFieldsRowId === item.id;

    return (
      <div className="flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
        {visibleFields.map((field) => {
          const cid = `f-${item.id}-${field.id}`;
          return (
            <button
              key={field.id}
              type="button"
              onClick={() => void handleCompactCopy(cid, field.value, field.isSecret)}
              className={`inline-flex h-7 items-center gap-1.5 rounded border px-2 font-mono text-xs transition-colors duration-150 ease-vault ${
                compactCopied === cid
                  ? 'border-vault-positive/40 bg-vault-positive/15 text-vault-positive'
                  : 'border-vault-hairline bg-vault-bg text-vault-text hover:bg-vault-raised'
              }`}
            >
              {compactCopied === cid ? (
                <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
              ) : (
                <Copy className="h-3.5 w-3.5 text-vault-muted" strokeWidth={1.5} />
              )}
              <span className="max-w-[140px] truncate">
                {compactCopied === cid ? t('copied') : field.label}
              </span>
            </button>
          );
        })}

        {hiddenFields.length > 0 && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setExtraFieldsRowId(extraOpen ? null : item.id)}
              className="inline-flex h-7 items-center gap-1 rounded border border-vault-hairline bg-vault-raised px-2 font-mono text-xs text-vault-text hover:bg-vault-raised-hover"
            >
              <span>+{hiddenFields.length}</span>
              <ChevronDown className="h-3.5 w-3.5 text-vault-muted" strokeWidth={1.5} />
            </button>
            {extraOpen && (
              <div className="absolute left-0 top-8 z-30 w-52 rounded-lg border border-vault-hairline bg-vault-card p-1 shadow-vault-float">
                {hiddenFields.map((hf) => {
                  const cid = `hf-${item.id}-${hf.id}`;
                  return (
                    <button
                      key={hf.id}
                      type="button"
                      onClick={() => {
                        void handleCompactCopy(cid, hf.value, hf.isSecret);
                        setExtraFieldsRowId(null);
                      }}
                      className="flex h-8 w-full items-center justify-between gap-2 rounded px-2 text-left font-mono text-xs text-vault-text hover:bg-vault-raised"
                    >
                      <span className="truncate">{hf.label}</span>
                      <Copy className="h-3.5 w-3.5 shrink-0 text-vault-muted" strokeWidth={1.5} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {isNote && item.payload.memo.trim() && (
          <button
            type="button"
            onClick={() =>
              void handleCompactCopy(
                `m-${item.id}`,
                item.payload.memo,
                Boolean(item.payload.memoIsSecret)
              )
            }
            className={`inline-flex h-7 items-center gap-1.5 rounded border px-2 font-mono text-xs transition-colors duration-150 ease-vault ${
              compactCopied === `m-${item.id}`
                ? 'border-vault-positive/40 bg-vault-positive/15 text-vault-positive'
                : 'border-vault-hairline bg-vault-bg text-vault-text hover:bg-vault-raised'
            }`}
          >
            {compactCopied === `m-${item.id}` ? (
              <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
            ) : (
              <Copy className="h-3.5 w-3.5 text-vault-muted" strokeWidth={1.5} />
            )}
            <span>{compactCopied === `m-${item.id}` ? t('copied') : t('copyNote')}</span>
          </button>
        )}

        {fields.length > 1 && (
          <button
            type="button"
            onClick={() => void handleCompactCopy(`env-${item.id}`, toEnvFormat(fields), true)}
            className={`inline-flex h-7 items-center rounded border px-2 font-mono text-xs transition-colors duration-150 ease-vault ${
              compactCopied === `env-${item.id}`
                ? 'border-vault-positive/40 bg-vault-positive/15 text-vault-positive'
                : 'border-vault-hairline bg-vault-bg text-vault-secondary hover:bg-vault-raised hover:text-vault-text'
            }`}
          >
            {compactCopied === `env-${item.id}` ? t('copied') : '.env'}
          </button>
        )}

        {bearer && (
          <button
            type="button"
            onClick={() => void handleCompactCopy(`b-${item.id}`, bearer, true)}
            className={`inline-flex h-7 items-center rounded border px-2 font-mono text-xs transition-colors duration-150 ease-vault ${
              compactCopied === `b-${item.id}`
                ? 'border-vault-positive/40 bg-vault-positive/15 text-vault-positive'
                : 'border-vault-hairline bg-vault-bg text-vault-secondary hover:bg-vault-raised hover:text-vault-text'
            }`}
          >
            {compactCopied === `b-${item.id}` ? t('copied') : 'Bearer'}
          </button>
        )}

        {item.payload.snippet && (
          <button
            type="button"
            onClick={() =>
              void handleCompactCopy(`s-${item.id}`, item.payload.snippet, isSnippetSecret)
            }
            className={`inline-flex h-7 items-center rounded border px-2 font-mono text-xs transition-colors duration-150 ease-vault ${
              compactCopied === `s-${item.id}`
                ? 'border-vault-positive/40 bg-vault-positive/15 text-vault-positive'
                : 'border-vault-hairline bg-vault-bg text-vault-secondary hover:bg-vault-raised hover:text-vault-text'
            }`}
          >
            {compactCopied === `s-${item.id}`
              ? t('copied')
              : isNote
                ? t('codeBlockLabel')
                : t('snippetLabel')}
          </button>
        )}
      </div>
    );
  };

  return (
    <div
      className="flex h-screen overflow-hidden bg-vault-bg text-vault-text"
      onClick={() => {
        if (extraFieldsRowId) setExtraFieldsRowId(null);
      }}
    >
      {/* Desktop Sidebar */}
      <div className="hidden lg:block">
        <Sidebar {...sidebarProps} />
      </div>

      {/* Mobile Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative z-10 h-full">
            <Sidebar {...sidebarProps} />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <SearchBar
          query={query}
          onQueryChange={(val) => {
            setQuery(val);
            if (activePage !== 'vault') setActivePage('vault');
          }}
          sortBy={sortBy}
          onSortChange={setSortBy}
          viewMode={viewMode}
          onViewModeChange={(mode) => {
            setViewMode(mode);
            if (activePage !== 'vault') setActivePage('vault');
            if (smartFilter === 'home') setSmartFilter('all');
          }}
          onAddNew={() =>
            openUnifiedModal(
              smartFilter === 'notes' ? 'note' : 'credential',
              selectedGroup ?? '',
              null
            )
          }
          onAddNoteShortcut={() =>
            openUnifiedModal('note', selectedGroup ?? t('navNotes'), null)
          }
          matchedCount={filteredAndSortedCredentials.length}
          totalCount={credentials.length}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
        />

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[1440px] p-4 sm:p-6">
            {activePage === 'settings' ? (
              <SettingsView
                onBack={() => {
                  setActivePage('vault');
                  if (window.location.hash === '#settings') {
                    window.history.replaceState(null, '', window.location.pathname + window.location.search);
                  }
                }}
                onOpenMdImport={(fmt = 'markdown') => openUnifiedModal('markdown', '', null, fmt)}
                onToast={showToast}
              />
            ) : (
              <>
                {/* Active Filter Strip */}
                {(smartFilter !== 'home' && smartFilter !== 'all') ||
                selectedGroup ||
                selectedTag ? (
                  <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-vault-muted">{t('filterPrefix')}</span>
                    {smartFilter !== 'home' && smartFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setSmartFilter('home')}
                        className="inline-flex h-7 items-center gap-1.5 rounded border border-vault-hairline bg-vault-card px-2.5 text-vault-text shadow-vault-card"
                      >
                        <span>{filterLabelMap[smartFilter]}</span>
                        <X className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
                      </button>
                    )}
                    {selectedGroup && (
                      <button
                        type="button"
                        onClick={() => setSelectedGroup(null)}
                        className="inline-flex h-7 items-center gap-1.5 rounded border border-vault-hairline bg-vault-card px-2.5 text-vault-text shadow-vault-card"
                      >
                        <span>
                          {t('filterGroup')} {selectedGroup}
                        </span>
                        <X className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
                      </button>
                    )}
                    {selectedTag && (
                      <button
                        type="button"
                        onClick={() => setSelectedTag(null)}
                        className="inline-flex h-7 items-center gap-1.5 rounded border border-vault-hairline bg-vault-card px-2.5 font-mono text-vault-text shadow-vault-card"
                      >
                        <span>#{selectedTag}</span>
                        <X className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
                      </button>
                    )}
                  </div>
                ) : null}

                {/* Quick Note Capture Bar when viewing Notes */}
                {smartFilter === 'notes' && (
                  <form
                    onSubmit={handleQuickNoteSave}
                    className="mb-5 rounded-xl border border-vault-hairline bg-vault-card p-4 shadow-vault-card"
                  >
                    {!quickNoteExpanded ? (
                      <button
                        type="button"
                        onClick={() => setQuickNoteExpanded(true)}
                        className="flex w-full items-center gap-2.5 text-left text-[13px] text-vault-muted hover:text-vault-text"
                      >
                        <StickyNote className="h-4 w-4" strokeWidth={1.5} />
                        <span>{t('quickNoteTrigger')}</span>
                      </button>
                    ) : (
                      <div className="space-y-3">
                        <input
                          type="text"
                          value={quickNoteTitle}
                          onChange={(e) => setQuickNoteTitle(e.target.value)}
                          autoFocus
                          placeholder={t('quickNoteTitlePh')}
                          className="h-9 w-full rounded-lg border border-vault-hairline bg-vault-bg px-3 text-sm font-medium text-vault-text placeholder-vault-muted outline-none focus:border-vault-accent"
                        />
                        <textarea
                          rows={3}
                          value={quickNoteBody}
                          onChange={(e) => setQuickNoteBody(e.target.value)}
                          placeholder={t('quickNoteBodyPh')}
                          className="w-full rounded-lg border border-vault-hairline bg-vault-bg p-3 text-[13px] leading-relaxed text-vault-text placeholder-vault-muted outline-none focus:border-vault-accent"
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="flex cursor-pointer items-center gap-2 text-xs text-vault-secondary">
                            <input
                              type="checkbox"
                              checked={quickNoteSecret}
                              onChange={(e) => setQuickNoteSecret(e.target.checked)}
                              className="accent-vault-accent"
                            />
                            <span>{t('quickNoteMask')}</span>
                          </label>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setQuickNoteExpanded(false);
                                setQuickNoteTitle('');
                                setQuickNoteBody('');
                              }}
                              className="h-8 rounded-lg border border-vault-hairline bg-vault-raised px-3 text-xs text-vault-text hover:bg-vault-raised-hover"
                            >
                              {t('close')}
                            </button>
                            <button
                              type="submit"
                              disabled={
                                quickNoteSaving || (!quickNoteTitle.trim() && !quickNoteBody.trim())
                              }
                              className="h-8 rounded-lg bg-vault-btn-bg px-3 text-xs font-medium text-vault-btn-text hover:bg-vault-btn-hover disabled:opacity-50"
                            >
                              {quickNoteSaving ? t('saving') : t('saveNote')}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </form>
                )}

                {filteredAndSortedCredentials.length === 0 ? (
                  <div className="animate-vault-enter flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-vault-hairline bg-vault-card/60 p-8 text-center shadow-vault-card">
                    <ShieldCheck className="mb-3 h-8 w-8 text-vault-muted" strokeWidth={1.5} />
                    <p className="text-sm font-medium text-vault-text">
                      {credentials.length === 0 ? t('emptyVaultTitle') : t('emptyFilteredTitle')}
                    </p>
                    <p className="mt-1 text-[13px] text-vault-muted">{t('emptyDesc')}</p>
                    <div className="mt-5 flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => openUnifiedModal('credential')}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-vault-btn-bg px-4 text-xs font-medium text-vault-btn-text transition-[background-color,transform] duration-150 ease-vault hover:bg-vault-btn-hover active:scale-[0.98]"
                      >
                        <Plus className="h-4 w-4" strokeWidth={1.5} />
                        <span>{t('newItem')}</span>
                      </button>
                    </div>
                  </div>
                ) : isHomeMode ? (
                  <HomeOverview
                    credentials={credentials}
                    totalCount={credentials.length}
                    credentialCount={credentialCount}
                    browserLoginCount={browserLoginCount}
                    noteCount={noteCount}
                    bookmarkCount={bookmarkCount}
                    favoriteCount={favoriteCount}
                    expiringCount={expiringCount}
                    onSelectSmartFilter={(f) => setSmartFilter(f)}
                    onSelectGroup={(g) => setSelectedGroup(g)}
                    onAddToGroup={(g, u) => openUnifiedModal('credential', g, u)}
                    onQuickNew={(tab) => openUnifiedModal(tab)}
                    onEdit={openEditModal}
                    onDuplicate={openDuplicateModal}
                    onDelete={(item) => setDeleteTarget(item)}
                    onToggleFavorite={(id) => void toggleFavorite(id)}
                    onToggleChecklist={(credId, chkId) => void toggleChecklistItem(credId, chkId)}
                  />
                ) : viewMode === 'grouped' &&
                  (smartFilter === 'logins' || smartFilter === 'bookmarks') ? (
                  <div className="animate-vault-enter grid grid-cols-1 gap-4 xl:grid-cols-2">
                    {filteredAndSortedCredentials.map((item) => (
                      <CredentialCard
                        key={item.id}
                        item={item}
                        searchTerms={searchTerms}
                        onEdit={openEditModal}
                        onDuplicate={openDuplicateModal}
                        onDelete={(target) => setDeleteTarget(target)}
                        onToggleFavorite={(id) => void toggleFavorite(id)}
                        onToggleChecklist={(credId, chkId) => void toggleChecklistItem(credId, chkId)}
                      />
                    ))}
                  </div>
                ) : viewMode === 'grouped' ? (
                  <div className="animate-vault-enter space-y-6">
                    {groupedServices.map(([svcName, items]) => (
                      <ServiceGroup
                        key={svcName}
                        serviceName={svcName}
                        items={items}
                        searchTerms={searchTerms}
                        onAddToGroup={(s, u) =>
                          openUnifiedModal(smartFilter === 'notes' ? 'note' : 'credential', s, u)
                        }
                        onEdit={openEditModal}
                        onDuplicate={openDuplicateModal}
                        onDelete={(item) => setDeleteTarget(item)}
                        onToggleFavorite={(id) => void toggleFavorite(id)}
                        onToggleChecklist={(credId, chkId) =>
                          void toggleChecklistItem(credId, chkId)
                        }
                      />
                    ))}
                  </div>
                ) : (
                  <div className="animate-vault-enter">
                    <div className="hidden max-h-[calc(100vh-152px)] overflow-auto rounded-2xl border border-vault-hairline bg-vault-card shadow-vault-card md:block">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead className="sticky top-0 z-10 border-b border-vault-hairline bg-vault-sidebar">
                          <tr className="text-xs font-medium text-vault-muted">
                            <th className="whitespace-nowrap px-4 py-3 font-medium">
                              {t('colGroup')}
                            </th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">
                              {t('colTitle')}
                            </th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">
                              {t('colQuickCopy')}
                            </th>
                            <th className="whitespace-nowrap px-4 py-3 font-medium">
                              {t('colTimestamps')}
                            </th>
                            <th className="whitespace-nowrap px-4 py-3 text-right font-medium">
                              {t('colActions')}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-vault-hairline">
                          {filteredAndSortedCredentials.map((item) => {
                            const isNote = item.payload.entryType === 'note';
                            const daysLeft = getDaysUntilExpiry(item.expires_at);
                            const hasSubLabel =
                              item.account_label && item.account_label !== 'default';
                            return (
                              <tr
                                key={item.id}
                                tabIndex={0}
                                onClick={() => setDetailItemId(item.id)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') setDetailItemId(item.id);
                                }}
                                className="cursor-pointer transition-colors duration-150 ease-vault hover:bg-vault-raised/60 focus-visible:bg-vault-raised focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-vault-accent"
                              >
                                <td className="px-4 py-3 align-middle">
                                  <div className="flex items-center gap-2 text-[13px] font-medium text-vault-text">
                                    <HighlightText text={item.service_name} terms={searchTerms} />
                                    {item.service_url && (
                                      <a
                                        href={item.service_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={(e) => e.stopPropagation()}
                                        className="text-vault-muted hover:text-vault-text"
                                      >
                                        <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                                      </a>
                                    )}
                                  </div>
                                  {hasSubLabel && (
                                    <div className="mt-0.5 font-mono text-xs text-vault-muted">
                                      <HighlightText
                                        text={item.account_label}
                                        terms={searchTerms}
                                      />
                                    </div>
                                  )}
                                </td>

                                <td className="px-4 py-3 align-middle">
                                  <div className="text-sm font-medium text-vault-text">
                                    <HighlightText text={item.title} terms={searchTerms} />
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                    <span className="rounded border border-vault-hairline bg-vault-bg px-1.5 py-0.5 text-xs text-vault-secondary">
                                      {isNote ? t('noteBadge') : t('credBadge')}
                                    </span>
                                    {(item.payload.tags ?? []).map((tg) => (
                                      <span key={tg} className="font-mono text-xs text-vault-muted">
                                        #{tg}
                                      </span>
                                    ))}
                                    {daysLeft !== null && (
                                      <span
                                        className={`font-mono text-xs tabular-nums ${
                                          daysLeft <= 30
                                            ? 'text-vault-negative'
                                            : 'text-vault-muted'
                                        }`}
                                      >
                                        {daysLeft < 0 ? t('expiredShort') : `D-${daysLeft}`}
                                      </span>
                                    )}
                                  </div>
                                </td>

                                <td className="px-4 py-3 align-middle">
                                  {renderQuickCopyChips(item)}
                                </td>

                                <td className="whitespace-nowrap px-4 py-3 align-middle font-mono text-xs tabular-nums text-vault-muted">
                                  <div>
                                    {t('createdLabel')} {formatTimestamp(item.created_at, true)}
                                  </div>
                                  <div>
                                    {t('updatedLabel')} {formatTimestamp(item.updated_at, true)}
                                  </div>
                                </td>

                                <td
                                  className="whitespace-nowrap px-4 py-3 text-right align-middle"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => void toggleFavorite(item.id)}
                                      className={`flex h-7 w-7 items-center justify-center rounded transition-colors duration-150 ease-vault hover:bg-vault-raised ${
                                        item.is_favorite
                                          ? 'text-vault-accent'
                                          : 'text-vault-muted hover:text-vault-text'
                                      }`}
                                      title={t('favoriteTooltip')}
                                    >
                                      <Star
                                        className={`h-4 w-4 ${
                                          item.is_favorite ? 'fill-vault-accent' : ''
                                        }`}
                                        strokeWidth={1.5}
                                      />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openDuplicateModal(item)}
                                      className="flex h-7 w-7 items-center justify-center rounded text-vault-muted transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text"
                                      title={t('duplicateTooltip')}
                                    >
                                      <CopyPlus className="h-4 w-4" strokeWidth={1.5} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(item)}
                                      className="flex h-7 w-7 items-center justify-center rounded text-vault-muted transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text"
                                      title={t('editTooltip')}
                                    >
                                      <Edit3 className="h-4 w-4" strokeWidth={1.5} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteTarget(item)}
                                      className="flex h-7 w-7 items-center justify-center rounded text-vault-muted transition-colors duration-150 ease-vault hover:bg-vault-negative/10 hover:text-vault-negative"
                                      title={t('deleteTooltip')}
                                    >
                                      <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile Compact List Cards */}
                    <div className="space-y-2 md:hidden">
                      {filteredAndSortedCredentials.map((item) => {
                        const isNote = item.payload.entryType === 'note';
                        const hasSubLabel = item.account_label && item.account_label !== 'default';
                        return (
                          <div
                            key={item.id}
                            onClick={() => setDetailItemId(item.id)}
                            className="cursor-pointer rounded-xl border border-vault-hairline bg-vault-card p-3.5 shadow-vault-card active:bg-vault-raised/40"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 text-xs text-vault-muted">
                                  <span className="truncate font-medium text-vault-secondary">
                                    {item.service_name}
                                  </span>
                                  {hasSubLabel && (
                                    <>
                                      <span>/</span>
                                      <span className="truncate font-mono">
                                        {item.account_label}
                                      </span>
                                    </>
                                  )}
                                </div>
                                <div className="mt-0.5 flex items-center gap-2">
                                  <span className="truncate text-sm font-medium text-vault-text">
                                    <HighlightText text={item.title} terms={searchTerms} />
                                  </span>
                                  <span className="shrink-0 rounded border border-vault-hairline bg-vault-bg px-1.5 py-0.5 text-xs text-vault-secondary">
                                    {isNote ? t('noteBadge') : t('credBadge')}
                                  </span>
                                </div>
                              </div>

                              <div
                                className="flex shrink-0 items-center gap-1"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => void toggleFavorite(item.id)}
                                  className={`flex h-8 w-8 items-center justify-center rounded ${
                                    item.is_favorite ? 'text-vault-accent' : 'text-vault-muted'
                                  }`}
                                >
                                  <Star
                                    className={`h-4 w-4 ${
                                      item.is_favorite ? 'fill-vault-accent' : ''
                                    }`}
                                    strokeWidth={1.5}
                                  />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(item)}
                                  className="flex h-8 w-8 items-center justify-center rounded text-vault-muted"
                                >
                                  <Edit3 className="h-4 w-4" strokeWidth={1.5} />
                                </button>
                              </div>
                            </div>

                            <div className="mt-2.5">{renderQuickCopyChips(item)}</div>

                            <div className="mt-2.5 flex items-center justify-between font-mono text-xs tabular-nums text-vault-muted">
                              <span>
                                {t('createdLabel')} {formatTimestamp(item.created_at, true)}
                              </span>
                              <span>
                                {t('updatedLabel')} {formatTimestamp(item.updated_at, true)}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Unified Add / Edit / Markdown Modal */}
      <CredentialModal
        isOpen={modalOpen}
        initialTab={modalTab}
        initialImportFormat={modalImportFormat}
        initialData={modalInitialData}
        metaTimestamps={modalMetaTimestamps}
        existingGroups={groupsList.map((g) => g.name)}
        onClose={() => setModalOpen(false)}
        onSave={async (input) => {
          await saveCredential(input);
          showToast(input.id ? t('toastUpdated') : t('toastSaved'));
        }}
        onBulkImport={async (items) => {
          const count = await bulkImportCredentials(items);
          showToast(`${count} ${t('savedItemsCount')}`);
          return count;
        }}
      />

      {/* Row Click Detail View Modal */}
      <ItemDetailModal
        item={detailItem}
        searchTerms={searchTerms}
        onClose={() => setDetailItemId(null)}
        onEdit={openEditModal}
        onDuplicate={openDuplicateModal}
        onDelete={(target) => setDeleteTarget(target)}
        onToggleFavorite={(id) => void toggleFavorite(id)}
        onToggleChecklist={(credId, chkId) => void toggleChecklistItem(credId, chkId)}
      />

      {/* Delete Confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="animate-vault-enter w-full max-w-sm rounded-2xl border border-vault-hairline bg-vault-card p-5 shadow-vault-float">
            <h4 className="text-sm font-medium text-vault-text">{t('deleteConfirmTitle')}</h4>
            <p className="mt-2 text-[13px] leading-relaxed text-vault-secondary">
              <strong className="font-medium text-vault-text">
                [{deleteTarget.service_name}] {deleteTarget.title}
              </strong>{' '}
              — {t('deleteConfirmDesc')}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-8 rounded-lg border border-vault-hairline bg-vault-raised px-3 text-xs font-medium text-vault-text hover:bg-vault-raised-hover"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = deleteTarget.id;
                  setDeleteTarget(null);
                  void deleteCredential(id).then(() => showToast(t('toastDeleted')));
                }}
                className="h-8 rounded-lg bg-vault-negative px-3 text-xs font-medium text-white hover:opacity-90"
              >
                {t('deleteBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="animate-vault-enter fixed bottom-6 right-6 z-50 rounded-lg border border-vault-hairline bg-vault-card px-4 py-2.5 text-xs font-medium text-vault-text shadow-vault-float">
          {toast}
        </div>
      )}
    </div>
  );
};

export function App() {
  return (
    <I18nProvider>
      <ThemeProvider>
        <VaultProvider>
          <VaultWorkspace />
        </VaultProvider>
      </ThemeProvider>
    </I18nProvider>
  );
}

export default App;
