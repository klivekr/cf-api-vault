import type {
  CredentialField,
  DecryptedCredential,
  EncryptedCredentialRecord,
} from '../types';

export function toUpperSnakeCase(label: string): string {
  const cleaned = label
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
  return cleaned || 'KEY';
}

export function toEnvFormat(fields: CredentialField[]): string {
  const singleLine = fields.filter((f) => !f.isMultiline && f.value.length > 0);
  const target = singleLine.length > 0 ? singleLine : fields.filter((f) => f.value.length > 0);

  return target
    .map((f) => {
      const envKey = toUpperSnakeCase(f.label);
      const escaped = f.value
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/\r?\n/g, '\\n');
      return `${envKey}="${escaped}"`;
    })
    .join('\n');
}

export function findBearerToken(fields: CredentialField[]): string | null {
  const nonEmpty = fields.filter((f) => !f.isMultiline && f.value.trim().length > 0);
  if (nonEmpty.length === 0) return null;

  const preferred =
    nonEmpty.find((f) => /^(api[\s_-]?key|access[\s_-]?token|token|bearer)$/i.test(f.label.trim())) ??
    nonEmpty.find((f) => /(api[\s_-]?key|token|bearer|pat)/i.test(f.label));

  if (!preferred) return null;
  const raw = preferred.value.trim();
  return raw.toLowerCase().startsWith('bearer ') ? raw : `Bearer ${raw}`;
}

export function toJsonFormat(fields: CredentialField[]): string {
  const obj: Record<string, string> = {};
  for (const field of fields) {
    const key = field.label.trim() || 'field';
    obj[key] = field.value;
  }
  return JSON.stringify(obj, null, 2);
}

export function suggestKeyFilename(title: string, label: string, content: string): string {
  const baseRaw =
    `${title}-${label}`
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'credential-key';

  const combined = `${title} ${label}`.toLowerCase();
  const body = content.trim();

  let ext = '.pem';
  if (body.startsWith('ssh-') || body.startsWith('ecdsa-') || combined.includes('public')) {
    ext = '.pub';
  } else if (body.includes('BEGIN CERTIFICATE') || combined.includes('cert') || combined.includes('fullchain')) {
    ext = '.crt';
  } else if (combined.includes('private') || combined.includes('key') || body.includes('PRIVATE KEY')) {
    ext = combined.includes('ssh') || combined.includes('ed25519') || combined.includes('rsa') ? '.key' : '.pem';
  } else {
    ext = '.txt';
  }

  return `${baseRaw}${ext}`;
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function formatDateStamp(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

export function parseUtcTimestamp(raw: string | null | undefined): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  const iso = trimmed.includes('T')
    ? trimmed.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(trimmed)
      ? trimmed
      : `${trimmed}Z`
    : `${trimmed.replace(' ', 'T')}Z`;
  const ts = Date.parse(iso);
  return Number.isNaN(ts) ? 0 : ts;
}

export function formatTimestamp(raw: string | null | undefined, includeTime = true): string {
  const ts = parseUtcTimestamp(raw);
  if (!ts) return '-';
  const d = new Date(ts);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  if (!includeTime) return `${yyyy}-${mm}-${dd}`;
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
}

export function getDaysUntilExpiry(expiresAt: string | null): number | null {
  if (!expiresAt) return null;
  const match = expiresAt.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const target = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function generateSecretToken(
  mode: 'password' | 'hex32' | 'uuid',
  length = 20,
  includeSymbols = true
): string {
  if (mode === 'uuid') {
    return crypto.randomUUID();
  }
  if (mode === 'hex32') {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  const base = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const symbols = '!@#$%^&*_-+=';
  const charset = includeSymbols ? `${base}${symbols}` : base;
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += charset[bytes[i] % charset.length];
  }
  return out;
}

export function exportEncryptedBackup(
  records: EncryptedCredentialRecord[],
  vaultMeta?: { salt: string; canary_cipher: string; canary_iv: string } | null
): void {
  const payload = {
    app: 'KLIVE Vault',
    version: 1,
    exported_at: new Date().toISOString(),
    vault: vaultMeta ?? undefined,
    credentials: records,
  };
  downloadTextFile(
    `klive-vault-backup-${formatDateStamp()}.json`,
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8'
  );
}

export function exportVaultToMarkdown(
  credentials: DecryptedCredential[],
  vaultTitle = 'KLIVE Vault'
): void {
  const lines: string[] = [
    `# ${vaultTitle} Export`,
    `> Exported at ${new Date().toISOString()} (${credentials.length} items)`,
    '',
  ];

  const byService = new Map<string, Map<string, DecryptedCredential[]>>();
  for (const item of credentials) {
    if (!byService.has(item.service_name)) {
      byService.set(item.service_name, new Map());
    }
    const acctMap = byService.get(item.service_name)!;
    const acct = item.account_label || 'default';
    if (!acctMap.has(acct)) {
      acctMap.set(acct, []);
    }
    acctMap.get(acct)!.push(item);
  }

  for (const [serviceName, acctMap] of byService) {
    lines.push(`## ${serviceName}`);
    const firstItem = Array.from(acctMap.values())[0]?.[0];
    if (firstItem?.service_url) {
      lines.push(`- URL: ${firstItem.service_url}`);
    }
    lines.push('');

    for (const [accountLabel, items] of acctMap) {
      lines.push(`### ${accountLabel}`);
      lines.push('');
      for (const item of items) {
        const entryType = item.payload.entryType ?? 'credential';
        lines.push(`#### ${item.title}`);
        lines.push(`- Type: ${entryType}`);
        if (item.payload.tags && item.payload.tags.length > 0) {
          lines.push(`- Tags: ${item.payload.tags.join(', ')}`);
        }
        if (item.created_at) {
          lines.push(`- Created: ${formatTimestamp(item.created_at)}`);
        }
        if (item.updated_at) {
          lines.push(`- Updated: ${formatTimestamp(item.updated_at)}`);
        }
        if (item.expires_at) {
          lines.push(`- Expires: ${item.expires_at}`);
        }
        for (const field of item.payload.fields) {
          if (field.isMultiline || field.value.includes('\n')) {
            lines.push(`- ${field.label}:`);
            lines.push('```text');
            lines.push(field.value);
            lines.push('```');
          } else {
            lines.push(`- ${field.label}: \`${field.value}\``);
          }
        }
        if (item.payload.checklists && item.payload.checklists.length > 0) {
          lines.push('- Checklist:');
          for (const chk of item.payload.checklists) {
            lines.push(`  - [${chk.done ? 'x' : ' '}] ${chk.text}`);
          }
        }
        if (item.payload.links && item.payload.links.length > 0) {
          lines.push('- Links:');
          for (const lnk of item.payload.links) {
            lines.push(`  - [${lnk.label || lnk.url}](${lnk.url})`);
          }
        }
        if (item.payload.snippet.trim()) {
          lines.push('- Snippet:');
          lines.push('```bash');
          lines.push(item.payload.snippet.trim());
          lines.push('```');
        }
        if (item.payload.memo.trim()) {
          if (item.payload.memo.includes('\n')) {
            lines.push('- Memo:');
            lines.push('```markdown');
            lines.push(item.payload.memo.trim());
            lines.push('```');
          } else {
            lines.push(`- Memo: ${item.payload.memo.trim()}`);
          }
        }
        lines.push('');
      }
    }
  }

  downloadTextFile(
    `klive-vault-export-${formatDateStamp()}.md`,
    lines.join('\n'),
    'text/markdown;charset=utf-8'
  );
}
