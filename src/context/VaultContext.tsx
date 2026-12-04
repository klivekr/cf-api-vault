import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  CANARY_PLAINTEXT,
  decryptPayload,
  deriveVaultKeys,
  encryptPayload,
  encryptText,
  generateSaltBase64,
  verifyCanary,
} from '../lib/crypto';
import type {
  CredentialFormInput,
  CredentialPayload,
  DecryptedCredential,
  EncryptedCredentialRecord,
  VaultStatusResponse,
} from '../types';

const AUTO_LOCK_MS = 15 * 60 * 1000; // 15 minutes
const CLIPBOARD_CLEAR_MS = 30 * 1000; // 30 seconds
const AUTOCLEAR_STORAGE_KEY = 'klive-vault-autoclear-clipboard';
const DEFAULT_VAULT_TITLE = 'KLIVE Vault';

type VaultPhase = 'loading' | 'setup' | 'locked' | 'unlocked';

interface VaultContextValue {
  phase: VaultPhase;
  vaultTitle: string;
  vaultStatus: VaultStatusResponse | null;
  credentials: DecryptedCredential[];
  rawRecords: EncryptedCredentialRecord[];
  error: string | null;
  remainingSeconds: number;
  autoClearClipboard: boolean;
  setAutoClearClipboard: (enabled: boolean) => void;
  copyToClipboard: (text: string, isSensitive?: boolean) => Promise<void>;
  updateVaultTitle: (newTitle: string) => Promise<string>;
  setupVault: (password: string) => Promise<void>;
  unlockVault: (password: string) => Promise<void>;
  lockVault: () => Promise<void>;
  refreshCredentials: () => Promise<void>;
  saveCredential: (input: CredentialFormInput) => Promise<DecryptedCredential>;
  deleteCredential: (id: string) => Promise<void>;
  deleteCredentialsByIds: (ids: string[]) => Promise<number>;
  toggleFavorite: (id: string) => Promise<void>;
  toggleChecklistItem: (credentialId: string, checklistId: string) => Promise<void>;
  bulkImportCredentials: (items: CredentialFormInput[]) => Promise<number>;
  restoreEncryptedBackup: (records: EncryptedCredentialRecord[]) => Promise<number>;
  rotateMasterPassword: (currentPassword: string, newPassword: string) => Promise<number>;
}

const VaultContext = createContext<VaultContextValue | null>(null);

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data;
}

function normalizePayload(raw: Partial<CredentialPayload>): CredentialPayload {
  return {
    entryType: raw.entryType === 'note' ? 'note' : 'credential',
    tags: Array.isArray(raw.tags)
      ? raw.tags.map((t) => String(t).trim()).filter(Boolean)
      : [],
    fields: Array.isArray(raw.fields) ? raw.fields : [],
    snippet: typeof raw.snippet === 'string' ? raw.snippet : '',
    snippetIsSecret: typeof raw.snippetIsSecret === 'boolean' ? raw.snippetIsSecret : true,
    memo: typeof raw.memo === 'string' ? raw.memo : '',
    memoIsSecret: typeof raw.memoIsSecret === 'boolean' ? raw.memoIsSecret : false,
    checklists: Array.isArray(raw.checklists) ? raw.checklists : [],
    links: Array.isArray(raw.links) ? raw.links : [],
  };
}

export const VaultProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [phase, setPhase] = useState<VaultPhase>('loading');
  const [vaultTitle, setVaultTitle] = useState<string>(DEFAULT_VAULT_TITLE);
  const [vaultStatus, setVaultStatus] = useState<VaultStatusResponse | null>(null);
  const [encryptionKey, setEncryptionKey] = useState<CryptoKey | null>(null);
  const [credentials, setCredentials] = useState<DecryptedCredential[]>([]);
  const [rawRecords, setRawRecords] = useState<EncryptedCredentialRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(AUTO_LOCK_MS / 1000);
  const [autoClearClipboard, setAutoClearState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(AUTOCLEAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const lastActivityRef = useRef<number>(Date.now());
  const encryptionKeyRef = useRef<CryptoKey | null>(null);
  encryptionKeyRef.current = encryptionKey;
  const clipboardTimerRef = useRef<number | null>(null);

  useEffect(() => {
    document.title = vaultTitle || DEFAULT_VAULT_TITLE;
  }, [vaultTitle]);

  const setAutoClearClipboard = useCallback((enabled: boolean) => {
    setAutoClearState(enabled);
    try {
      window.localStorage.setItem(AUTOCLEAR_STORAGE_KEY, String(enabled));
    } catch {
      // ignore storage errors
    }
    if (!enabled && clipboardTimerRef.current !== null) {
      window.clearTimeout(clipboardTimerRef.current);
      clipboardTimerRef.current = null;
    }
  }, []);

  const copyToClipboard = useCallback(
    async (text: string, isSensitive = true) => {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const el = document.createElement('textarea');
        el.value = text;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }

      if (clipboardTimerRef.current !== null) {
        window.clearTimeout(clipboardTimerRef.current);
        clipboardTimerRef.current = null;
      }

      if (autoClearClipboard && isSensitive) {
        clipboardTimerRef.current = window.setTimeout(() => {
          void navigator.clipboard?.writeText('').catch(() => {});
          clipboardTimerRef.current = null;
        }, CLIPBOARD_CLEAR_MS);
      }
    },
    [autoClearClipboard]
  );

  const clearMemory = useCallback((nextPhase: VaultPhase) => {
    setEncryptionKey(null);
    encryptionKeyRef.current = null;
    setCredentials([]);
    setRawRecords([]);
    setPhase(nextPhase);
  }, []);

  const loadVaultStatus = useCallback(async () => {
    try {
      setError(null);
      const status = await apiJson<VaultStatusResponse>('/api/vault/status', { method: 'GET' });
      setVaultStatus(status);
      if (status.vault_title) {
        setVaultTitle(status.vault_title);
      }
      setPhase(status.initialized ? 'locked' : 'setup');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load vault status');
      setPhase('locked');
    }
  }, []);

  useEffect(() => {
    void loadVaultStatus();
  }, [loadVaultStatus]);

  const lockVault = useCallback(async () => {
    clearMemory(vaultStatus?.initialized === false ? 'setup' : 'locked');
    try {
      await fetch('/api/vault/lock', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // ignore network error on lock
    }
  }, [clearMemory, vaultStatus?.initialized]);

  const decryptAll = useCallback(
    async (records: EncryptedCredentialRecord[], key: CryptoKey): Promise<DecryptedCredential[]> => {
      const decrypted = await Promise.all(
        records.map(async (row) => {
          try {
            const payload = await decryptPayload<Partial<CredentialPayload>>(
              key,
              row.encrypted_payload,
              row.iv
            );
            return {
              id: row.id,
              service_name: row.service_name,
              service_url: row.service_url,
              category: row.category,
              account_label: row.account_label,
              title: row.title,
              payload: normalizePayload(payload),
              expires_at: row.expires_at,
              is_favorite: Boolean(row.is_favorite),
              sort_order: row.sort_order,
              created_at: row.created_at,
              updated_at: row.updated_at,
            } satisfies DecryptedCredential;
          } catch {
            return {
              id: row.id,
              service_name: row.service_name,
              service_url: row.service_url,
              category: row.category,
              account_label: row.account_label,
              title: `${row.title} (Decryption error)`,
              payload: normalizePayload({ memo: 'Failed to decrypt this entry' }),
              expires_at: row.expires_at,
              is_favorite: Boolean(row.is_favorite),
              sort_order: row.sort_order,
              created_at: row.created_at,
              updated_at: row.updated_at,
            } satisfies DecryptedCredential;
          }
        })
      );
      return decrypted;
    },
    []
  );

  const fetchAndDecryptCredentials = useCallback(
    async (key: CryptoKey) => {
      const { credentials: rows } = await apiJson<{ credentials: EncryptedCredentialRecord[] }>(
        '/api/credentials',
        { method: 'GET' }
      );
      setRawRecords(rows);
      const dec = await decryptAll(rows, key);
      setCredentials(dec);
    },
    [decryptAll]
  );

  const setupVault = useCallback(async (password: string) => {
    setError(null);
    const salt = generateSaltBase64();
    const { authKey, encryptionKey: encKey } = await deriveVaultKeys(password, salt);
    const canary = await encryptText(encKey, CANARY_PLAINTEXT);

    await apiJson('/api/vault/setup', {
      method: 'POST',
      body: JSON.stringify({
        salt,
        authKey,
        canaryCipher: canary.cipher,
        canaryIv: canary.iv,
      }),
    });

    setVaultStatus((prev) => ({
      initialized: true,
      vault_title: prev?.vault_title || DEFAULT_VAULT_TITLE,
      salt,
      canary_cipher: canary.cipher,
      canary_iv: canary.iv,
    }));
    setEncryptionKey(encKey);
    encryptionKeyRef.current = encKey;
    setRawRecords([]);
    setCredentials([]);
    lastActivityRef.current = Date.now();
    setRemainingSeconds(AUTO_LOCK_MS / 1000);
    setPhase('unlocked');
  }, []);

  const unlockVault = useCallback(
    async (password: string) => {
      setError(null);
      let status = vaultStatus;
      if (!status || !status.initialized || !status.salt) {
        status = await apiJson<VaultStatusResponse>('/api/vault/status', { method: 'GET' });
        setVaultStatus(status);
        if (status.vault_title) setVaultTitle(status.vault_title);
      }

      if (!status.initialized || !status.salt || !status.canary_cipher || !status.canary_iv) {
        setPhase('setup');
        throw new Error('Vault is not initialized');
      }

      const { authKey, encryptionKey: encKey } = await deriveVaultKeys(password, status.salt);

      const canaryOk = await verifyCanary(encKey, status.canary_cipher, status.canary_iv);
      if (!canaryOk) {
        throw new Error('Incorrect master password');
      }

      await apiJson('/api/vault/unlock', {
        method: 'POST',
        body: JSON.stringify({ authKey }),
      });

      setEncryptionKey(encKey);
      encryptionKeyRef.current = encKey;
      await fetchAndDecryptCredentials(encKey);
      lastActivityRef.current = Date.now();
      setRemainingSeconds(AUTO_LOCK_MS / 1000);
      setPhase('unlocked');
    },
    [fetchAndDecryptCredentials, vaultStatus]
  );

  const handleApiError = useCallback(
    (err: unknown) => {
      const status = (err as { status?: number })?.status;
      if (status === 401) {
        void lockVault();
      }
      throw err;
    },
    [lockVault]
  );

  const updateVaultTitle = useCallback(
    async (newTitle: string): Promise<string> => {
      try {
        const res = await apiJson<{ ok: boolean; vault_title: string }>('/api/vault/settings', {
          method: 'PUT',
          body: JSON.stringify({ vault_title: newTitle }),
        });
        setVaultTitle(res.vault_title);
        setVaultStatus((prev) => (prev ? { ...prev, vault_title: res.vault_title } : prev));
        return res.vault_title;
      } catch (err) {
        return handleApiError(err);
      }
    },
    [handleApiError]
  );

  const refreshCredentials = useCallback(async () => {
    const key = encryptionKeyRef.current;
    if (!key) return;
    try {
      await fetchAndDecryptCredentials(key);
    } catch (err) {
      handleApiError(err);
    }
  }, [fetchAndDecryptCredentials, handleApiError]);

  const saveCredential = useCallback(
    async (input: CredentialFormInput): Promise<DecryptedCredential> => {
      const key = encryptionKeyRef.current;
      if (!key) throw new Error('Vault is locked');

      const cleanPayload = normalizePayload(input.payload);
      const { encrypted_payload, iv } = await encryptPayload(key, cleanPayload);
      const body = {
        service_name: input.service_name.trim(),
        service_url: input.service_url.trim() || null,
        category: input.category?.trim() || (cleanPayload.entryType === 'note' ? 'Note' : 'Credential'),
        account_label: input.account_label.trim() || 'default',
        title: input.title.trim(),
        encrypted_payload,
        iv,
        expires_at: input.expires_at.trim() || null,
        is_favorite: input.is_favorite ? 1 : 0,
      };

      try {
        const res = input.id
          ? await apiJson<{ credential: EncryptedCredentialRecord }>(`/api/credentials/${input.id}`, {
              method: 'PUT',
              body: JSON.stringify(body),
            })
          : await apiJson<{ credential: EncryptedCredentialRecord }>('/api/credentials', {
              method: 'POST',
              body: JSON.stringify(body),
            });

        const row = res.credential;
        const decrypted: DecryptedCredential = {
          id: row.id,
          service_name: row.service_name,
          service_url: row.service_url,
          category: row.category,
          account_label: row.account_label,
          title: row.title,
          payload: cleanPayload,
          expires_at: row.expires_at,
          is_favorite: Boolean(row.is_favorite),
          sort_order: row.sort_order,
          created_at: row.created_at,
          updated_at: row.updated_at,
        };

        setRawRecords((prev) => {
          const exists = prev.some((r) => r.id === row.id);
          return exists ? prev.map((r) => (r.id === row.id ? row : r)) : [row, ...prev];
        });
        setCredentials((prev) => {
          const exists = prev.some((c) => c.id === decrypted.id);
          return exists
            ? prev.map((c) => (c.id === decrypted.id ? decrypted : c))
            : [decrypted, ...prev];
        });

        return decrypted;
      } catch (err) {
        return handleApiError(err);
      }
    },
    [handleApiError]
  );

  const deleteCredential = useCallback(
    async (id: string) => {
      try {
        await apiJson(`/api/credentials/${id}`, { method: 'DELETE' });
        setRawRecords((prev) => prev.filter((r) => r.id !== id));
        setCredentials((prev) => prev.filter((c) => c.id !== id));
      } catch (err) {
        handleApiError(err);
      }
    },
    [handleApiError]
  );

  const deleteCredentialsByIds = useCallback(
    async (ids: string[]): Promise<number> => {
      if (ids.length === 0) return 0;
      const idSet = new Set(ids);
      try {
        const res = await apiJson<{ ok: boolean; deleted: number }>('/api/credentials/bulk-delete', {
          method: 'POST',
          body: JSON.stringify({ ids }),
        });
        setRawRecords((prev) => prev.filter((r) => !idSet.has(r.id)));
        setCredentials((prev) => prev.filter((c) => !idSet.has(c.id)));
        return res.deleted;
      } catch (err) {
        return handleApiError(err);
      }
    },
    [handleApiError]
  );

  const toggleFavorite = useCallback(
    async (id: string) => {
      const target = credentials.find((c) => c.id === id);
      if (!target) return;
      const nextFav = !target.is_favorite;

      try {
        const res = await apiJson<{ credential: EncryptedCredentialRecord }>(
          `/api/credentials/${id}`,
          {
            method: 'PUT',
            body: JSON.stringify({ is_favorite: nextFav ? 1 : 0 }),
          }
        );
        setRawRecords((prev) => prev.map((r) => (r.id === id ? res.credential : r)));
        setCredentials((prev) =>
          prev.map((c) =>
            c.id === id ? { ...c, is_favorite: nextFav, updated_at: res.credential.updated_at } : c
          )
        );
      } catch (err) {
        handleApiError(err);
      }
    },
    [credentials, handleApiError]
  );

  const toggleChecklistItem = useCallback(
    async (credentialId: string, checklistId: string) => {
      const key = encryptionKeyRef.current;
      if (!key) throw new Error('Vault is locked');
      const target = credentials.find((c) => c.id === credentialId);
      if (!target) return;

      const updatedPayload: CredentialPayload = {
        ...target.payload,
        checklists: (target.payload.checklists ?? []).map((item) =>
          item.id === checklistId ? { ...item, done: !item.done } : item
        ),
      };

      const { encrypted_payload, iv } = await encryptPayload(key, updatedPayload);
      try {
        const res = await apiJson<{ credential: EncryptedCredentialRecord }>(
          `/api/credentials/${credentialId}`,
          {
            method: 'PUT',
            body: JSON.stringify({ encrypted_payload, iv }),
          }
        );
        setRawRecords((prev) => prev.map((r) => (r.id === credentialId ? res.credential : r)));
        setCredentials((prev) =>
          prev.map((c) =>
            c.id === credentialId
              ? { ...c, payload: updatedPayload, updated_at: res.credential.updated_at }
              : c
          )
        );
      } catch (err) {
        handleApiError(err);
      }
    },
    [credentials, handleApiError]
  );

  const bulkImportCredentials = useCallback(
    async (items: CredentialFormInput[]): Promise<number> => {
      const key = encryptionKeyRef.current;
      if (!key) throw new Error('Vault is locked');

      const encryptedItems = await Promise.all(
        items.map(async (item) => {
          const cleanPayload = normalizePayload(item.payload);
          const { encrypted_payload, iv } = await encryptPayload(key, cleanPayload);
          return {
            id: item.id,
            service_name: item.service_name.trim(),
            service_url: item.service_url.trim() || null,
            category: item.category?.trim() || (cleanPayload.entryType === 'note' ? 'Note' : 'Credential'),
            account_label: item.account_label.trim() || 'default',
            title: item.title.trim(),
            encrypted_payload,
            iv,
            expires_at: item.expires_at.trim() || null,
            is_favorite: item.is_favorite ? 1 : 0,
          };
        })
      );

      try {
        const res = await apiJson<{ ok: boolean; count: number }>('/api/credentials/bulk', {
          method: 'POST',
          body: JSON.stringify({ items: encryptedItems }),
        });
        await fetchAndDecryptCredentials(key);
        return res.count;
      } catch (err) {
        return handleApiError(err);
      }
    },
    [fetchAndDecryptCredentials, handleApiError]
  );

  const restoreEncryptedBackup = useCallback(
    async (records: EncryptedCredentialRecord[]): Promise<number> => {
      const key = encryptionKeyRef.current;
      if (!key) throw new Error('Vault is locked');

      try {
        const res = await apiJson<{ ok: boolean; count: number }>('/api/credentials/bulk', {
          method: 'POST',
          body: JSON.stringify({ items: records }),
        });
        await fetchAndDecryptCredentials(key);
        return res.count;
      } catch (err) {
        return handleApiError(err);
      }
    },
    [fetchAndDecryptCredentials, handleApiError]
  );

  const rotateMasterPassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<number> => {
      if (!vaultStatus?.salt || !vaultStatus.canary_cipher || !vaultStatus.canary_iv) {
        throw new Error('Vault security metadata is missing');
      }

      const { authKey: currentAuthKey, encryptionKey: currentEncKey } = await deriveVaultKeys(
        currentPassword,
        vaultStatus.salt
      );
      const validCanary = await verifyCanary(
        currentEncKey,
        vaultStatus.canary_cipher,
        vaultStatus.canary_iv
      );
      if (!validCanary) {
        throw new Error('Incorrect current master password');
      }

      const newSalt = generateSaltBase64();
      const { authKey: newAuthKey, encryptionKey: newEncKey } = await deriveVaultKeys(
        newPassword,
        newSalt
      );
      const newCanary = await encryptText(newEncKey, CANARY_PLAINTEXT);

      const reencryptedItems = await Promise.all(
        credentials.map(async (item) => {
          const { encrypted_payload, iv } = await encryptPayload(newEncKey, item.payload);
          return { id: item.id, encrypted_payload, iv };
        })
      );

      try {
        const res = await apiJson<{ ok: boolean; count: number }>('/api/vault/rotate', {
          method: 'POST',
          body: JSON.stringify({
            currentAuthKey,
            newSalt,
            newAuthKey,
            newCanaryCipher: newCanary.cipher,
            newCanaryIv: newCanary.iv,
            items: reencryptedItems,
          }),
        });

        setVaultStatus((prev) => ({
          initialized: true,
          vault_title: prev?.vault_title || vaultTitle,
          salt: newSalt,
          canary_cipher: newCanary.cipher,
          canary_iv: newCanary.iv,
        }));
        setEncryptionKey(newEncKey);
        encryptionKeyRef.current = newEncKey;
        await fetchAndDecryptCredentials(newEncKey);
        return res.count;
      } catch (err) {
        return handleApiError(err);
      }
    },
    [credentials, fetchAndDecryptCredentials, handleApiError, vaultStatus, vaultTitle]
  );

  // 15-minute idle auto-lock listener
  useEffect(() => {
    if (phase !== 'unlocked') return;

    const resetActivity = () => {
      lastActivityRef.current = Date.now();
    };

    const events: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
    ];
    events.forEach((evt) => window.addEventListener(evt, resetActivity, { passive: true }));

    const timer = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      const leftSec = Math.max(0, Math.ceil((AUTO_LOCK_MS - elapsed) / 1000));
      setRemainingSeconds(leftSec);
      if (elapsed >= AUTO_LOCK_MS) {
        void lockVault();
      }
    }, 1000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, resetActivity));
      window.clearInterval(timer);
    };
  }, [lockVault, phase]);

  return (
    <VaultContext.Provider
      value={{
        phase,
        vaultTitle,
        vaultStatus,
        credentials,
        rawRecords,
        error,
        remainingSeconds,
        autoClearClipboard,
        setAutoClearClipboard,
        copyToClipboard,
        updateVaultTitle,
        setupVault,
        unlockVault,
        lockVault,
        refreshCredentials,
        saveCredential,
        deleteCredential,
        deleteCredentialsByIds,
        toggleFavorite,
        toggleChecklistItem,
        bulkImportCredentials,
        restoreEncryptedBackup,
        rotateMasterPassword,
      }}
    >
      {children}
    </VaultContext.Provider>
  );
};

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault must be used within VaultProvider');
  return ctx;
}
