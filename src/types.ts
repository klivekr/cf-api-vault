export type EntryType = 'credential' | 'note';

export interface CredentialField {
  id: string;
  label: string;
  value: string;
  isSecret: boolean;
  isMultiline: boolean;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface NoteLink {
  id: string;
  label: string;
  url: string;
}

export interface CredentialPayload {
  entryType?: EntryType;
  tags?: string[];
  fields: CredentialField[];
  snippet: string;
  snippetIsSecret?: boolean;
  memo: string;
  memoIsSecret?: boolean;
  checklists?: ChecklistItem[];
  links?: NoteLink[];
}

export interface EncryptedCredentialRecord {
  id: string;
  service_name: string;
  service_url: string | null;
  category: string;
  account_label: string;
  title: string;
  encrypted_payload: string;
  iv: string;
  expires_at: string | null;
  is_favorite: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface DecryptedCredential {
  id: string;
  service_name: string;
  service_url: string | null;
  category: string;
  account_label: string;
  title: string;
  payload: CredentialPayload;
  expires_at: string | null;
  is_favorite: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface CredentialFormInput {
  id?: string;
  service_name: string;
  service_url: string;
  category?: string;
  account_label: string;
  title: string;
  expires_at: string;
  is_favorite: boolean;
  payload: CredentialPayload;
}

export type SmartFilter =
  | 'home'
  | 'all'
  | 'credentials'
  | 'logins'
  | 'notes'
  | 'bookmarks'
  | 'favorites'
  | 'expiring';
export type ViewMode = 'grouped' | 'compact';
export type SortOption = 'default' | 'updated_desc' | 'created_desc' | 'name_asc' | 'expires_asc';
export type MdImportMode = 'auto' | 'credential' | 'note';
export type ImportSourceFormat = 'markdown' | 'csv' | 'bookmarks';

export interface VaultStatusResponse {
  initialized: boolean;
  vault_title?: string;
  salt?: string;
  canary_cipher?: string;
  canary_iv?: string;
}
