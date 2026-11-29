import React, { useEffect, useMemo, useState } from 'react';
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  CheckSquare,
  Dices,
  Eye,
  EyeOff,
  FileUp,
  GripVertical,
  KeyRound,
  Link2,
  Lock,
  Plus,
  Save,
  Square,
  StickyNote,
  Terminal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import {
  parseBrowserBookmarksHtml,
  parseBrowserPasswordsCsv,
} from '../lib/browserBackup';
import { formatTimestamp, generateSecretToken } from '../lib/formatter';
import { parseMarkdownToCredentials } from '../lib/mdParser';
import type {
  ChecklistItem,
  CredentialField,
  CredentialFormInput,
  EntryType,
  ImportSourceFormat,
  MdImportMode,
  NoteLink,
} from '../types';

export type ModalTab = 'credential' | 'note' | 'markdown';

interface CredentialModalProps {
  isOpen: boolean;
  initialTab?: ModalTab;
  initialImportFormat?: ImportSourceFormat;
  initialData: CredentialFormInput | null;
  metaTimestamps?: { created_at: string; updated_at: string } | null;
  existingGroups: string[];
  onClose: () => void;
  onSave: (input: CredentialFormInput) => Promise<void>;
  onBulkImport: (items: CredentialFormInput[]) => Promise<number>;
}

const SAMPLE_MD = `## Cloudflare (https://dash.cloudflare.com)
### klivekr@gmail.com
#### R2 (movstudio-r2)
- Tags: cloud, r2
- Token Value: cf_token_example_xxx
- Access Key ID: access_key_example
- Secret Access Key: secret_key_example
- S3 Endpoint: https://accountid.r2.cloudflarestorage.com

## Personal Notes
### default
#### Server Checklist
- Type: note
- Tags: ops, server
- [x] Verify firewall ports
- [ ] Test SSL auto-renewal
- Memo: Monthly check on the 1st`;

function makeId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function createEmptyForm(entryType: EntryType = 'credential', defaultNoteGroup = 'Personal Notes'): CredentialFormInput {
  return {
    service_name: entryType === 'note' ? defaultNoteGroup : '',
    service_url: '',
    account_label: '',
    title: '',
    expires_at: '',
    is_favorite: false,
    payload: {
      entryType,
      tags: [],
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
  };
}

export const CredentialModal: React.FC<CredentialModalProps> = ({
  isOpen,
  initialTab = 'credential',
  initialImportFormat = 'markdown',
  initialData,
  metaTimestamps,
  existingGroups,
  onClose,
  onSave,
  onBulkImport,
}) => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<ModalTab>(initialTab);
  const [form, setForm] = useState<CredentialFormInput>(() => createEmptyForm('credential'));
  const [tagDraft, setTagDraft] = useState('');
  const [showNoteSnippet, setShowNoteSnippet] = useState(false);
  const [showNoteFields, setShowNoteFields] = useState(false);
  const [showNoteChecklist, setShowNoteChecklist] = useState(false);
  const [showNoteLinks, setShowNoteLinks] = useState(false);
  const [generatorOpenId, setGeneratorOpenId] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [markdownText, setMarkdownText] = useState('');
  const [importFormat, setImportFormat] = useState<ImportSourceFormat>('markdown');
  const [mdMode, setMdMode] = useState<MdImportMode>('auto');
  const [mdTypeOverrides, setMdTypeOverrides] = useState<Record<number, EntryType>>({});
  const [mdExcludedIdx, setMdExcludedIdx] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setTagDraft('');
    setGeneratorOpenId(null);
    setMarkdownText('');
    setImportFormat(initialImportFormat || 'markdown');
    setMdMode('auto');
    setMdTypeOverrides({});
    setMdExcludedIdx({});

    if (initialData) {
      const entryType = initialData.payload.entryType ?? 'credential';
      const fields = initialData.payload.fields.map((f) => ({ ...f }));
      const checklists = (initialData.payload.checklists ?? []).map((c) => ({ ...c }));
      const links = (initialData.payload.links ?? []).map((l) => ({ ...l }));
      const hasSnippet = Boolean(initialData.payload.snippet.trim());

      setActiveTab(initialTab === 'markdown' ? 'markdown' : entryType);
      setForm({
        ...initialData,
        account_label: initialData.account_label === 'default' ? '' : initialData.account_label,
        payload: {
          entryType,
          tags: [...(initialData.payload.tags ?? [])],
          fields,
          checklists,
          links,
          snippet: initialData.payload.snippet,
          snippetIsSecret: initialData.payload.snippetIsSecret ?? true,
          memo: initialData.payload.memo,
          memoIsSecret: initialData.payload.memoIsSecret ?? false,
        },
      });
      setShowNoteFields(fields.length > 0);
      setShowNoteChecklist(checklists.length > 0);
      setShowNoteLinks(links.length > 0);
      setShowNoteSnippet(hasSnippet);
    } else {
      const baseType: EntryType = initialTab === 'note' ? 'note' : 'credential';
      setActiveTab(initialTab);
      setForm(createEmptyForm(baseType, t('navNotes')));
      setShowNoteFields(false);
      setShowNoteChecklist(false);
      setShowNoteLinks(false);
      setShowNoteSnippet(false);
    }
  }, [initialData, initialTab, initialImportFormat, isOpen, t]);

  const parsedMdItems = useMemo(() => {
    let base: CredentialFormInput[] = [];
    if (importFormat === 'csv') {
      base = parseBrowserPasswordsCsv(markdownText);
    } else if (importFormat === 'bookmarks') {
      base = parseBrowserBookmarksHtml(markdownText);
    } else {
      base = parseMarkdownToCredentials(markdownText);
    }
    return base.map((item, idx) => {
      const overridden = mdTypeOverrides[idx];
      const defaultType = item.payload.entryType ?? 'credential';
      const finalType: EntryType =
        overridden ??
        (importFormat !== 'markdown' || mdMode === 'auto' ? defaultType : mdMode);
      return {
        ...item,
        payload: {
          ...item.payload,
          entryType: finalType,
        },
      };
    });
  }, [importFormat, markdownText, mdMode, mdTypeOverrides]);

  if (!isOpen) return null;

  const isEditing = Boolean(form.id);
  const entryType: EntryType = activeTab === 'note' ? 'note' : 'credential';
  const isNote = entryType === 'note';
  const tags = form.payload.tags ?? [];
  const checklists = form.payload.checklists ?? [];
  const links = form.payload.links ?? [];

  const switchTab = (tab: ModalTab) => {
    setError(null);
    setActiveTab(tab);
    if (tab === 'markdown') return;

    setForm((prev) => {
      const nextFields =
        tab === 'credential' && prev.payload.fields.length === 0
          ? [{ id: makeId(), label: 'API Key', value: '', isSecret: true, isMultiline: false }]
          : prev.payload.fields;
      const defaultNoteGroup = t('navNotes');
      const nextGroup =
        tab === 'note' && !prev.service_name.trim()
          ? defaultNoteGroup
          : tab === 'credential' && prev.service_name === defaultNoteGroup
            ? ''
            : prev.service_name;
      return {
        ...prev,
        service_name: nextGroup,
        payload: {
          ...prev.payload,
          entryType: tab,
          fields: nextFields,
        },
      };
    });
  };

  const addTag = (raw: string) => {
    const parts = raw
      .split(',')
      .map((s) => s.trim().replace(/^#/, ''))
      .filter(Boolean);
    if (parts.length === 0) return;
    setForm((prev) => ({
      ...prev,
      payload: {
        ...prev.payload,
        tags: Array.from(new Set([...(prev.payload.tags ?? []), ...parts])),
      },
    }));
    setTagDraft('');
  };

  const removeTag = (tagToRemove: string) => {
    setForm((prev) => ({
      ...prev,
      payload: {
        ...prev.payload,
        tags: (prev.payload.tags ?? []).filter((tg) => tg !== tagToRemove),
      },
    }));
  };

  const addField = () => {
    setShowNoteFields(true);
    setForm((prev) => ({
      ...prev,
      payload: {
        ...prev.payload,
        fields: [
          ...prev.payload.fields,
          { id: makeId(), label: '', value: '', isSecret: !isNote, isMultiline: false },
        ],
      },
    }));
  };

  const addTotpField = () => {
    setShowNoteFields(true);
    setForm((prev) => ({
      ...prev,
      payload: {
        ...prev.payload,
        fields: [
          ...prev.payload.fields,
          { id: makeId(), label: 'TOTP', value: '', isSecret: true, isMultiline: false },
        ],
      },
    }));
  };

  const updateField = (id: string, patch: Partial<CredentialField>) => {
    setForm((prev) => ({
      ...prev,
      payload: {
        ...prev.payload,
        fields: prev.payload.fields.map((f) => (f.id === id ? { ...f, ...patch } : f)),
      },
    }));
  };

  const removeField = (id: string) => {
    setForm((prev) => ({
      ...prev,
      payload: {
        ...prev.payload,
        fields: prev.payload.fields.filter((f) => f.id !== id),
      },
    }));
  };

  const moveField = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= form.payload.fields.length || fromIndex === toIndex) return;
    setForm((prev) => {
      const next = [...prev.payload.fields];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return {
        ...prev,
        payload: { ...prev.payload, fields: next },
      };
    });
  };

  const addChecklist = () => {
    setShowNoteChecklist(true);
    setForm((prev) => ({
      ...prev,
      payload: {
        ...prev.payload,
        checklists: [...(prev.payload.checklists ?? []), { id: makeId(), text: '', done: false }],
      },
    }));
  };

  const updateChecklist = (id: string, patch: Partial<ChecklistItem>) => {
    setForm((prev) => ({
      ...prev,
      payload: {
        ...prev.payload,
        checklists: (prev.payload.checklists ?? []).map((c) =>
          c.id === id ? { ...c, ...patch } : c
        ),
      },
    }));
  };

  const removeChecklist = (id: string) => {
    setForm((prev) => ({
      ...prev,
      payload: {
        ...prev.payload,
        checklists: (prev.payload.checklists ?? []).filter((c) => c.id !== id),
      },
    }));
  };

  const addLink = () => {
    setShowNoteLinks(true);
    setForm((prev) => ({
      ...prev,
      payload: {
        ...prev.payload,
        links: [...(prev.payload.links ?? []), { id: makeId(), label: '', url: '' }],
      },
    }));
  };

  const updateLink = (id: string, patch: Partial<NoteLink>) => {
    setForm((prev) => ({
      ...prev,
      payload: {
        ...prev.payload,
        links: (prev.payload.links ?? []).map((l) => (l.id === id ? { ...l, ...patch } : l)),
      },
    }));
  };

  const removeLink = (id: string) => {
    setForm((prev) => ({
      ...prev,
      payload: {
        ...prev.payload,
        links: (prev.payload.links ?? []).filter((l) => l.id !== id),
      },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const pendingTags = tagDraft.trim()
      ? Array.from(
          new Set([
            ...tags,
            ...tagDraft
              .split(',')
              .map((s) => s.trim().replace(/^#/, ''))
              .filter(Boolean),
          ])
        )
      : tags;

    if (!form.service_name.trim()) {
      setError(t('errGroupRequired'));
      return;
    }
    if (!form.title.trim()) {
      setError(t('errTitleRequired'));
      return;
    }

    const cleanedFields = form.payload.fields.filter((f) => f.label.trim() || f.value.trim());
    const cleanedChecklists = checklists.filter((c) => c.text.trim());
    const cleanedLinks = links.filter((l) => l.url.trim());

    try {
      setSaving(true);
      await onSave({
        ...form,
        service_name: form.service_name.trim(),
        service_url: form.service_url.trim(),
        account_label: form.account_label.trim() || 'default',
        title: form.title.trim(),
        payload: {
          entryType,
          tags: pendingTags,
          fields: cleanedFields.map((f) => ({
            ...f,
            label: f.label.trim() || 'Field',
          })),
          checklists: cleanedChecklists.map((c) => ({ ...c, text: c.text.trim() })),
          links: cleanedLinks.map((l) => ({
            ...l,
            label: l.label.trim() || l.url.trim(),
            url: l.url.trim(),
          })),
          snippet: form.payload.snippet,
          snippetIsSecret: form.payload.snippetIsSecret ?? true,
          memo: form.payload.memo,
          memoIsSecret: form.payload.memoIsSecret ?? false,
        },
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const selectedMdItems = parsedMdItems.filter((_, idx) => !mdExcludedIdx[idx]);

  const handleMdFileLoad = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith('.csv')) {
      setImportFormat('csv');
    } else if (lowerName.endsWith('.html') || lowerName.endsWith('.htm')) {
      setImportFormat('bookmarks');
    } else {
      setImportFormat('markdown');
    }
    setMarkdownText(text);
    setMdTypeOverrides({});
    setMdExcludedIdx({});
    e.target.value = '';
  };

  const handleMdImportSubmit = async () => {
    if (selectedMdItems.length === 0) return;
    setError(null);
    try {
      setSaving(true);
      await onBulkImport(selectedMdItems);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const snippetSecret = form.payload.snippetIsSecret !== false;
  const memoSecret = Boolean(form.payload.memoIsSecret);

  const renderFieldsSection = () => (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-vault-secondary">
          {isNote ? t('noteDetailsHeader') : t('credFieldsHeader')} ({form.payload.fields.length})
        </span>
        <div className="flex items-center gap-1.5">
          {!isNote && (
            <button
              type="button"
              onClick={addTotpField}
              className="inline-flex h-7 items-center gap-1 rounded border border-vault-hairline bg-vault-raised px-2.5 text-xs font-medium text-vault-accent transition-colors duration-150 ease-vault hover:bg-vault-raised-hover"
            >
              <span>{t('addTotpField')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={addField}
            className="inline-flex h-7 items-center gap-1.5 rounded border border-vault-hairline bg-vault-raised px-2.5 text-xs font-medium text-vault-text transition-colors duration-150 ease-vault hover:bg-vault-raised-hover"
          >
            <Plus className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
            <span>{t('addField')}</span>
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {form.payload.fields.map((field, index) => (
          <div
            key={field.id}
            draggable
            onDragStart={() => setDragIndex(index)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (dragIndex !== null) {
                moveField(dragIndex, index);
                setDragIndex(null);
              }
            }}
            onDragEnd={() => setDragIndex(null)}
            className={`rounded-xl border bg-vault-bg p-3 transition-colors duration-150 ease-vault ${
              dragIndex === index ? 'border-vault-accent/60 opacity-75' : 'border-vault-hairline'
            }`}
          >
            <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex flex-1 items-center gap-1.5">
                <span
                  className="flex h-8 w-6 shrink-0 cursor-grab items-center justify-center text-vault-muted active:cursor-grabbing"
                  title={t('dragOrder')}
                >
                  <GripVertical className="h-4 w-4" strokeWidth={1.5} />
                </span>
                <input
                  type="text"
                  value={field.label}
                  onChange={(e) => updateField(field.id, { label: e.target.value })}
                  placeholder={
                    isNote
                      ? `${t('fieldNotePh')} #${index + 1}`
                      : `${t('fieldCredPh')} #${index + 1}`
                  }
                  className="h-8 min-w-0 flex-1 rounded-lg border border-vault-hairline bg-vault-card px-3 text-xs font-medium text-vault-text placeholder-vault-muted outline-none focus:border-vault-accent"
                />
                <button
                  type="button"
                  onClick={() => removeField(field.id)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-vault-muted transition-colors duration-150 ease-vault hover:bg-vault-negative/10 hover:text-vault-negative sm:hidden"
                  title={t('deleteTooltip')}
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pl-7 sm:pl-0">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={() => moveField(index, index - 1)}
                  className="flex h-8 w-7 items-center justify-center rounded-lg border border-vault-hairline bg-vault-card text-vault-muted transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text disabled:opacity-30"
                  title={t('moveUp')}
                >
                  <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>

                <button
                  type="button"
                  disabled={index === form.payload.fields.length - 1}
                  onClick={() => moveField(index, index + 1)}
                  className="flex h-8 w-7 items-center justify-center rounded-lg border border-vault-hairline bg-vault-card text-vault-muted transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text disabled:opacity-30"
                  title={t('moveDown')}
                >
                  <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      setGeneratorOpenId((prev) => (prev === field.id ? null : field.id))
                    }
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-vault-hairline bg-vault-card px-2 text-xs text-vault-secondary transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text"
                    title={t('generate')}
                  >
                    <Dices className="h-3.5 w-3.5 text-vault-muted" strokeWidth={1.5} />
                    <span>{t('generate')}</span>
                  </button>
                  {generatorOpenId === field.id && (
                    <div className="absolute left-0 top-9 z-20 w-48 rounded-lg border border-vault-hairline bg-vault-card p-1 shadow-vault-float sm:left-auto sm:right-0">
                      <button
                        type="button"
                        onClick={() => {
                          updateField(field.id, {
                            value: generateSecretToken('password', 20, true),
                          });
                          setGeneratorOpenId(null);
                        }}
                        className="flex h-8 w-full items-center rounded px-2 text-left text-xs text-vault-text hover:bg-vault-raised"
                      >
                        {t('genPass20')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateField(field.id, {
                            value: generateSecretToken('password', 16, false),
                          });
                          setGeneratorOpenId(null);
                        }}
                        className="flex h-8 w-full items-center rounded px-2 text-left text-xs text-vault-text hover:bg-vault-raised"
                      >
                        {t('genAlpha16')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateField(field.id, { value: generateSecretToken('hex32') });
                          setGeneratorOpenId(null);
                        }}
                        className="flex h-8 w-full items-center rounded px-2 text-left text-xs text-vault-text hover:bg-vault-raised"
                      >
                        {t('genHex32')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateField(field.id, { value: generateSecretToken('uuid') });
                          setGeneratorOpenId(null);
                        }}
                        className="flex h-8 w-full items-center rounded px-2 text-left text-xs text-vault-text hover:bg-vault-raised"
                      >
                        {t('genUuid')}
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => updateField(field.id, { isSecret: !field.isSecret })}
                  className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs transition-colors duration-150 ease-vault ${
                    field.isSecret
                      ? 'border-vault-accent/40 bg-vault-raised text-vault-text'
                      : 'border-vault-hairline bg-vault-card text-vault-muted'
                  }`}
                >
                  {field.isSecret ? (
                    <EyeOff className="h-3.5 w-3.5" strokeWidth={1.5} />
                  ) : (
                    <Eye className="h-3.5 w-3.5" strokeWidth={1.5} />
                  )}
                  <span>{t('secretToggle')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => updateField(field.id, { isMultiline: !field.isMultiline })}
                  className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs transition-colors duration-150 ease-vault ${
                    field.isMultiline
                      ? 'border-vault-accent/40 bg-vault-raised text-vault-text'
                      : 'border-vault-hairline bg-vault-card text-vault-muted'
                  }`}
                >
                  <AlignLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>{t('multilineToggle')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => removeField(field.id)}
                  className="hidden h-8 w-8 items-center justify-center rounded-lg text-vault-muted transition-colors duration-150 ease-vault hover:bg-vault-negative/10 hover:text-vault-negative sm:flex"
                  title={t('deleteTooltip')}
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            {field.isMultiline ? (
              <textarea
                rows={5}
                value={field.value}
                onChange={(e) => updateField(field.id, { value: e.target.value })}
                placeholder={t('multilinePh')}
                className="w-full rounded-lg border border-vault-hairline bg-vault-code p-3 font-mono text-xs leading-relaxed text-vault-text placeholder-vault-muted outline-none focus:border-vault-accent"
              />
            ) : (
              <input
                type="text"
                value={field.value}
                onChange={(e) => updateField(field.id, { value: e.target.value })}
                placeholder={t('valuePh')}
                className="h-9 w-full rounded-lg border border-vault-hairline bg-vault-code px-3 font-mono text-xs text-vault-text placeholder-vault-muted outline-none focus:border-vault-accent"
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );

  const renderChecklistSection = () => (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-medium text-vault-secondary">
          {t('checklistLabel')} ({checklists.length})
        </span>
        <button
          type="button"
          onClick={addChecklist}
          className="inline-flex h-7 items-center gap-1.5 rounded border border-vault-hairline bg-vault-raised px-2.5 text-xs font-medium text-vault-text transition-colors duration-150 ease-vault hover:bg-vault-raised-hover"
        >
          <Plus className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
          <span>{t('addField')}</span>
        </button>
      </div>
      <div className="space-y-2">
        {checklists.map((chk) => (
          <div key={chk.id} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => updateChecklist(chk.id, { done: !chk.done })}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-vault-hairline bg-vault-bg text-vault-muted hover:text-vault-text"
            >
              {chk.done ? (
                <CheckSquare className="h-4 w-4 text-vault-positive" strokeWidth={1.5} />
              ) : (
                <Square className="h-4 w-4" strokeWidth={1.5} />
              )}
            </button>
            <input
              type="text"
              value={chk.text}
              onChange={(e) => updateChecklist(chk.id, { text: e.target.value })}
              placeholder={t('checklistPh')}
              className="h-8 flex-1 rounded-lg border border-vault-hairline bg-vault-bg px-3 text-[13px] text-vault-text placeholder-vault-muted outline-none focus:border-vault-accent"
            />
            <button
              type="button"
              onClick={() => removeChecklist(chk.id)}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-vault-muted hover:bg-vault-negative/10 hover:text-vault-negative"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  const renderLinksSection = () => (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-medium text-vault-secondary">
          {t('linksLabel')} ({links.length})
        </span>
        <button
          type="button"
          onClick={addLink}
          className="inline-flex h-7 items-center gap-1.5 rounded border border-vault-hairline bg-vault-raised px-2.5 text-xs font-medium text-vault-text transition-colors duration-150 ease-vault hover:bg-vault-raised-hover"
        >
          <Plus className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
          <span>{t('addLink')}</span>
        </button>
      </div>
      <div className="space-y-2">
        {links.map((lnk) => (
          <div key={lnk.id} className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              value={lnk.label}
              onChange={(e) => updateLink(lnk.id, { label: e.target.value })}
              placeholder={t('linkNamePh')}
              className="h-8 rounded-lg border border-vault-hairline bg-vault-bg px-3 text-xs text-vault-text placeholder-vault-muted outline-none focus:border-vault-accent sm:w-40"
            />
            <div className="flex flex-1 items-center gap-2">
              <input
                type="url"
                value={lnk.url}
                onChange={(e) => updateLink(lnk.id, { url: e.target.value })}
                placeholder="https://..."
                className="h-8 flex-1 rounded-lg border border-vault-hairline bg-vault-bg px-3 font-mono text-xs text-vault-text placeholder-vault-muted outline-none focus:border-vault-accent"
              />
              <button
                type="button"
                onClick={() => removeLink(lnk.id)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-vault-muted hover:bg-vault-negative/10 hover:text-vault-negative"
              >
                <Trash2 className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const renderSnippetBlock = () => (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <label className="text-xs font-medium text-vault-secondary">
          {isNote ? t('codeBlockLabel') : t('snippetLabel')}
        </label>
        <button
          type="button"
          onClick={() =>
            setForm((p) => ({
              ...p,
              payload: { ...p.payload, snippetIsSecret: !snippetSecret },
            }))
          }
          className={`inline-flex h-6 items-center gap-1 rounded border px-2 text-xs transition-colors duration-150 ease-vault ${
            snippetSecret
              ? 'border-vault-accent/40 bg-vault-raised text-vault-text'
              : 'border-vault-hairline bg-vault-bg text-vault-muted'
          }`}
        >
          {snippetSecret ? (
            <EyeOff className="h-3.5 w-3.5" strokeWidth={1.5} />
          ) : (
            <Eye className="h-3.5 w-3.5" strokeWidth={1.5} />
          )}
          <span>{t('secretToggle')}</span>
        </button>
      </div>
      <textarea
        rows={3}
        value={form.payload.snippet}
        onChange={(e) =>
          setForm((p) => ({ ...p, payload: { ...p.payload, snippet: e.target.value } }))
        }
        placeholder={isNote ? t('codePh') : t('snippetPh')}
        className="w-full rounded-lg border border-vault-hairline bg-vault-bg p-3 font-mono text-xs text-vault-text placeholder-vault-muted outline-none focus:border-vault-accent"
      />
    </div>
  );

  const renderMemoBlock = (rows: number) => (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <label className="text-xs font-medium text-vault-secondary">
          {isNote ? t('memoBodyLabel') : t('memoLabel')}
        </label>
        <button
          type="button"
          onClick={() =>
            setForm((p) => ({
              ...p,
              payload: { ...p.payload, memoIsSecret: !memoSecret },
            }))
          }
          className={`inline-flex h-6 items-center gap-1 rounded border px-2 text-xs transition-colors duration-150 ease-vault ${
            memoSecret
              ? 'border-vault-accent/40 bg-vault-raised text-vault-text'
              : 'border-vault-hairline bg-vault-bg text-vault-muted'
          }`}
        >
          {memoSecret ? (
            <EyeOff className="h-3.5 w-3.5" strokeWidth={1.5} />
          ) : (
            <Eye className="h-3.5 w-3.5" strokeWidth={1.5} />
          )}
          <span>{t('secretToggle')}</span>
        </button>
      </div>
      <textarea
        rows={rows}
        value={form.payload.memo}
        onChange={(e) =>
          setForm((p) => ({ ...p, payload: { ...p.payload, memo: e.target.value } }))
        }
        placeholder={isNote ? t('memoNotePh') : t('memoCredPh')}
        className="w-full rounded-lg border border-vault-hairline bg-vault-bg p-3 text-[13px] leading-relaxed text-vault-text placeholder-vault-muted outline-none focus:border-vault-accent"
      />
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 sm:p-4">
      <div className="animate-vault-enter flex h-full w-full flex-col overflow-hidden border-vault-hairline bg-vault-card shadow-vault-float sm:h-auto sm:max-h-[92vh] sm:max-w-4xl sm:rounded-2xl sm:border">
        {/* Header + Unified 3-Way Tab Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-vault-hairline px-5 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-base font-medium text-vault-text">
              {isEditing ? t('modalEditTitle') : t('modalNewTitle')}
            </h3>
            <div className="flex h-8 items-center rounded-lg border border-vault-hairline bg-vault-raised p-0.5">
              <button
                type="button"
                onClick={() => switchTab('credential')}
                className={`inline-flex h-6 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors duration-150 ease-vault ${
                  activeTab === 'credential'
                    ? 'bg-vault-card text-vault-text shadow-vault-card'
                    : 'text-vault-muted hover:text-vault-secondary'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>{t('tabCredential')}</span>
              </button>
              <button
                type="button"
                onClick={() => switchTab('note')}
                className={`inline-flex h-6 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors duration-150 ease-vault ${
                  activeTab === 'note'
                    ? 'bg-vault-card text-vault-text shadow-vault-card'
                    : 'text-vault-muted hover:text-vault-secondary'
                }`}
              >
                <StickyNote className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>{t('tabNote')}</span>
              </button>
              {!isEditing && (
                <button
                  type="button"
                  onClick={() => switchTab('markdown')}
                  className={`inline-flex h-6 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors duration-150 ease-vault ${
                    activeTab === 'markdown'
                      ? 'bg-vault-card text-vault-text shadow-vault-card'
                      : 'text-vault-muted hover:text-vault-secondary'
                  }`}
                >
                  <FileUp className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>{t('importTabLabel')}</span>
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-vault-muted transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {activeTab === 'markdown' ? (
          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-vault-hairline bg-vault-bg/60 px-5 py-2.5">
              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-vault-hairline bg-vault-raised p-0.5 text-xs">
                {(
                  [
                    ['markdown', t('importFormatMd')],
                    ['csv', t('importFormatCsv')],
                    ['bookmarks', t('importFormatBookmarks')],
                  ] as const
                ).map(([fmt, label]) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => {
                      setImportFormat(fmt);
                      setMdTypeOverrides({});
                      setMdExcludedIdx({});
                    }}
                    className={`rounded px-2.5 py-1 transition-colors duration-150 ${
                      importFormat === fmt
                        ? 'bg-vault-card font-medium text-vault-text shadow-vault-card'
                        : 'text-vault-muted hover:text-vault-secondary'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="text-xs text-vault-muted">
                {importFormat === 'csv'
                  ? t('browserCsvHint')
                  : importFormat === 'bookmarks'
                    ? t('browserBookmarksHint')
                    : t('mdInputLabel')}
              </span>
            </div>

            <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 lg:grid-cols-2">
              <div className="flex flex-col">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-vault-secondary">
                    {importFormat === 'csv'
                      ? 'CSV'
                      : importFormat === 'bookmarks'
                        ? 'bookmarks.html'
                        : t('mdInputLabel')}
                  </span>
                  <div className="flex items-center gap-3">
                    {importFormat === 'markdown' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMarkdownText(SAMPLE_MD);
                          setMdTypeOverrides({});
                          setMdExcludedIdx({});
                        }}
                        className="text-xs text-vault-accent hover:underline"
                      >
                        {t('fillSample')}
                      </button>
                    )}
                    <label className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded border border-vault-hairline bg-vault-raised px-2.5 text-xs text-vault-text hover:bg-vault-raised-hover">
                      <Upload className="h-4 w-4 text-vault-muted" strokeWidth={1.5} />
                      <span>{t('openFile')}</span>
                      <input
                        type="file"
                        accept=".md,.txt,.csv,.html,.htm,text/markdown,text/plain,text/csv,text/html"
                        className="hidden"
                        onChange={handleMdFileLoad}
                      />
                    </label>
                  </div>
                </div>
                <textarea
                  value={markdownText}
                  onChange={(e) => {
                    setMarkdownText(e.target.value);
                    setMdTypeOverrides({});
                    setMdExcludedIdx({});
                  }}
                  rows={16}
                  placeholder={
                    importFormat === 'csv'
                      ? 'name,url,username,password,note\nGitHub,https://github.com,user@example.com,secret-pw,'
                      : importFormat === 'bookmarks'
                        ? '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<DL><p>\n  <DT><H3>Bookmarks</H3>\n  <DL><p><DT><A HREF="https://...">Title</A></DL><p>'
                        : t('mdPlaceholder')
                  }
                  className="min-h-[260px] flex-1 rounded-xl border border-vault-hairline bg-vault-bg p-3 font-mono text-xs leading-relaxed text-vault-text placeholder-vault-muted outline-none focus:border-vault-accent"
                />
              </div>

              <div className="flex flex-col">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium tabular-nums text-vault-secondary">
                    {t('previewLabel')} ({selectedMdItems.length}/{parsedMdItems.length})
                  </span>
                  {importFormat === 'markdown' && (
                    <div className="flex items-center gap-1 rounded-lg border border-vault-hairline bg-vault-raised p-0.5 text-xs">
                      {(
                        [
                          ['auto', t('mdModeAuto')],
                          ['credential', t('mdModeCred')],
                          ['note', t('mdModeNote')],
                        ] as const
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => {
                            setMdMode(mode);
                            setMdTypeOverrides({});
                          }}
                          className={`rounded px-2 py-0.5 transition-colors duration-150 ${
                            mdMode === mode
                              ? 'bg-vault-card font-medium text-vault-text shadow-vault-card'
                              : 'text-vault-muted hover:text-vault-secondary'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-2 overflow-y-auto rounded-xl border border-vault-hairline bg-vault-bg p-3">
                  {parsedMdItems.length === 0 ? (
                    <div className="flex h-full min-h-[220px] items-center justify-center text-center text-[13px] text-vault-muted">
                      {t('mdEmptyPreview')}
                    </div>
                  ) : (
                    parsedMdItems.map((item, idx) => {
                      const checked = !mdExcludedIdx[idx];
                      const itemType = item.payload.entryType ?? 'credential';
                      return (
                        <div
                          key={idx}
                          className={`rounded-lg border p-3 transition-colors duration-150 ease-vault ${
                            checked
                              ? 'border-vault-hairline-strong bg-vault-card shadow-vault-card'
                              : 'border-vault-hairline bg-vault-bg opacity-50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-xs text-vault-muted">
                                <span className="font-medium text-vault-text">
                                  {item.service_name}
                                </span>
                                {item.account_label && item.account_label !== 'default' && (
                                  <>
                                    <span>/</span>
                                    <span className="font-mono text-vault-secondary">
                                      {item.account_label}
                                    </span>
                                  </>
                                )}
                              </div>
                              <div className="mt-1 text-sm font-medium text-vault-text">
                                {item.title}
                              </div>
                            </div>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setMdExcludedIdx((prev) => ({ ...prev, [idx]: !prev[idx] }))
                              }
                              className="mt-1 accent-vault-accent"
                            />
                          </div>

                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setMdTypeOverrides((prev) => ({
                                  ...prev,
                                  [idx]: itemType === 'note' ? 'credential' : 'note',
                                }))
                              }
                              className="rounded border border-vault-hairline bg-vault-raised px-2 py-0.5 text-xs font-medium text-vault-text hover:bg-vault-raised-hover"
                            >
                              {itemType === 'note' ? `${t('noteBadge')} ⇄` : `${t('credBadge')} ⇄`}
                            </button>
                            <span className="font-mono text-xs tabular-nums text-vault-muted">
                              {item.payload.links && item.payload.links.length > 0
                                ? `${item.payload.links.length} links`
                                : item.payload.fields.length}
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {error && (
              <div className="mx-5 mb-3 rounded-lg border border-vault-negative/30 bg-vault-negative/10 px-3 py-2 text-xs text-vault-negative">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-vault-hairline px-5 py-4">
              <div className="flex items-center gap-2 text-xs text-vault-muted">
                <Lock className="h-4 w-4 text-vault-positive" strokeWidth={1.5} />
                <span>{t('mdEncryptNotice')}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 rounded-lg border border-vault-hairline bg-vault-raised px-4 text-xs font-medium text-vault-text hover:bg-vault-raised-hover"
                >
                  {t('cancel')}
                </button>
                <button
                  type="button"
                  disabled={saving || selectedMdItems.length === 0}
                  onClick={() => void handleMdImportSubmit()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-vault-btn-bg px-4 text-xs font-medium text-vault-btn-text transition-[background-color,transform] duration-150 ease-vault hover:bg-vault-btn-hover active:scale-[0.98] disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} />
                  <span className="tabular-nums">
                    {saving
                      ? t('savingEncrypted')
                      : `${t('saveBulkCount')} (${selectedMdItems.length})`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-xs font-medium text-vault-secondary">
                  {isNote ? t('groupFolderLabel') : t('groupServiceLabel')}
                </label>
                <input
                  type="text"
                  list="klive-groups-datalist"
                  value={form.service_name}
                  onChange={(e) => setForm((p) => ({ ...p, service_name: e.target.value }))}
                  placeholder={isNote ? t('groupNotePh') : t('groupCredPh')}
                  className="h-9 w-full rounded-lg border border-vault-hairline bg-vault-bg px-3 text-sm text-vault-text placeholder-vault-muted outline-none transition-colors duration-150 ease-vault focus:border-vault-accent"
                />
                <datalist id="klive-groups-datalist">
                  {existingGroups.map((grp) => (
                    <option key={grp} value={grp} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-vault-secondary">
                  {isNote ? t('subLabelNote') : t('subLabelCred')}
                </label>
                <input
                  type="text"
                  value={form.account_label}
                  onChange={(e) => setForm((p) => ({ ...p, account_label: e.target.value }))}
                  placeholder={isNote ? t('subLabelNotePh') : t('subLabelCredPh')}
                  className="h-9 w-full rounded-lg border border-vault-hairline bg-vault-bg px-3 font-mono text-sm text-vault-text placeholder-vault-muted outline-none transition-colors duration-150 ease-vault focus:border-vault-accent"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-vault-secondary">
                  {t('titleLabel')}
                </label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder={isNote ? t('titleNotePh') : t('titleCredPh')}
                  className="h-9 w-full rounded-lg border border-vault-hairline bg-vault-bg px-3 text-sm text-vault-text placeholder-vault-muted outline-none transition-colors duration-150 ease-vault focus:border-vault-accent"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-2 block text-xs font-medium text-vault-secondary">
                    {t('expiresOptional')}
                  </label>
                  <input
                    type="date"
                    value={form.expires_at}
                    onChange={(e) => setForm((p) => ({ ...p, expires_at: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-vault-hairline bg-vault-bg px-2.5 font-mono text-xs text-vault-text outline-none transition-colors duration-150 ease-vault focus:border-vault-accent"
                  />
                </div>
                <div className="flex items-end">
                  <label className="flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-vault-hairline bg-vault-bg px-3 text-xs text-vault-secondary">
                    <input
                      type="checkbox"
                      checked={form.is_favorite}
                      onChange={(e) => setForm((p) => ({ ...p, is_favorite: e.target.checked }))}
                      className="accent-vault-accent"
                    />
                    <span>{t('pinFavorite')}</span>
                  </label>
                </div>
              </div>

              {(!isNote || form.service_url) && (
                <div className="sm:col-span-2">
                  <label className="mb-2 block text-xs font-medium text-vault-secondary">
                    {t('consoleUrlOptional')}
                  </label>
                  <input
                    type="url"
                    value={form.service_url}
                    onChange={(e) => setForm((p) => ({ ...p, service_url: e.target.value }))}
                    placeholder="https://dash.cloudflare.com"
                    className="h-9 w-full rounded-lg border border-vault-hairline bg-vault-bg px-3 font-mono text-xs text-vault-text placeholder-vault-muted outline-none transition-colors duration-150 ease-vault focus:border-vault-accent"
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="mb-2 block text-xs font-medium text-vault-secondary">
                  {t('tagsOptional')}
                </label>
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-vault-hairline bg-vault-bg px-3 py-1.5 focus-within:border-vault-accent">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded border border-vault-hairline bg-vault-raised px-2 py-0.5 font-mono text-xs text-vault-text"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => removeTag(tag)}
                        className="text-vault-muted hover:text-vault-text"
                      >
                        <X className="h-3 w-3" strokeWidth={1.5} />
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addTag(tagDraft);
                      }
                    }}
                    onBlur={() => {
                      if (tagDraft.trim()) addTag(tagDraft);
                    }}
                    placeholder={tags.length === 0 ? t('tagsPh') : t('tagsMorePh')}
                    className="h-6 min-w-[120px] flex-1 bg-transparent font-mono text-xs text-vault-text placeholder-vault-muted outline-none"
                  />
                </div>
              </div>
            </div>

            {isNote ? (
              <div className="space-y-4">
                {renderMemoBlock(7)}

                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-vault-hairline bg-vault-bg p-3">
                  <span className="mr-1 text-xs text-vault-muted">{t('addBlockLabel')}</span>
                  <button
                    type="button"
                    onClick={addChecklist}
                    className="inline-flex h-7 items-center gap-1.5 rounded border border-vault-hairline bg-vault-card px-2.5 text-xs text-vault-secondary transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text"
                  >
                    <CheckSquare className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>{t('blockChecklist')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={addField}
                    className="inline-flex h-7 items-center gap-1.5 rounded border border-vault-hairline bg-vault-card px-2.5 text-xs text-vault-secondary transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text"
                  >
                    <KeyRound className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>{t('blockDetails')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={addLink}
                    className="inline-flex h-7 items-center gap-1.5 rounded border border-vault-hairline bg-vault-card px-2.5 text-xs text-vault-secondary transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text"
                  >
                    <Link2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>{t('blockLinks')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNoteSnippet(true)}
                    className="inline-flex h-7 items-center gap-1.5 rounded border border-vault-hairline bg-vault-card px-2.5 text-xs text-vault-secondary transition-colors duration-150 ease-vault hover:bg-vault-raised hover:text-vault-text"
                  >
                    <Terminal className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>{t('blockCode')}</span>
                  </button>
                </div>

                {(showNoteChecklist || checklists.length > 0) && renderChecklistSection()}
                {(showNoteFields || form.payload.fields.length > 0) && renderFieldsSection()}
                {(showNoteLinks || links.length > 0) && renderLinksSection()}
                {(showNoteSnippet || form.payload.snippet.trim().length > 0) && renderSnippetBlock()}
              </div>
            ) : (
              <div className="space-y-5">
                {renderFieldsSection()}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {renderSnippetBlock()}
                  {renderMemoBlock(3)}
                </div>
                {checklists.length > 0 && renderChecklistSection()}
                {links.length > 0 && renderLinksSection()}
                <div className="flex flex-wrap gap-2">
                  {checklists.length === 0 && (
                    <button
                      type="button"
                      onClick={addChecklist}
                      className="inline-flex h-7 items-center gap-1.5 rounded border border-vault-hairline bg-vault-bg px-2.5 text-xs text-vault-secondary hover:bg-vault-raised hover:text-vault-text"
                    >
                      <CheckSquare className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>+ {t('blockChecklist')}</span>
                    </button>
                  )}
                  {links.length === 0 && (
                    <button
                      type="button"
                      onClick={addLink}
                      className="inline-flex h-7 items-center gap-1.5 rounded border border-vault-hairline bg-vault-bg px-2.5 text-xs text-vault-secondary hover:bg-vault-raised hover:text-vault-text"
                    >
                      <Link2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>+ {t('blockLinks')}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-vault-negative/30 bg-vault-negative/10 px-3 py-2 text-xs text-vault-negative">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-vault-hairline pt-4">
              <div className="font-mono text-xs tabular-nums text-vault-muted">
                {metaTimestamps
                  ? `${t('createdLabel')} ${formatTimestamp(metaTimestamps.created_at, true)} · ${t('updatedLabel')} ${formatTimestamp(metaTimestamps.updated_at, true)}`
                  : t('browserEncNotice')}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 rounded-lg border border-vault-hairline bg-vault-raised px-4 text-xs font-medium text-vault-text transition-colors duration-150 ease-vault hover:bg-vault-raised-hover"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-vault-btn-bg px-4 text-xs font-medium text-vault-btn-text transition-[background-color,transform] duration-150 ease-vault hover:bg-vault-btn-hover active:scale-[0.98] disabled:opacity-50"
                >
                  <Save className="h-4 w-4" strokeWidth={1.5} />
                  <span>{saving ? t('savingEncrypted') : t('saveEncrypted')}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
