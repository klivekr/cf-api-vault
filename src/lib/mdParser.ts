import type {
  ChecklistItem,
  CredentialField,
  CredentialFormInput,
  EntryType,
  NoteLink,
} from '../types';

function makeFieldId(): string {
  return Math.random().toString(36).slice(2, 10);
}

function isLikelySecret(label: string, value: string): boolean {
  const l = label.toLowerCase();
  if (/(public|url|endpoint|host|port|user|email|account|id$)/.test(l) && !/(key_id|access_key_id|secret)/.test(l)) {
    if (!/(secret|token|password|private|api.?key)/.test(l)) {
      return false;
    }
  }
  if (/(key|secret|token|password|passphrase|private|auth|bearer|pat|pin)/.test(l)) {
    return true;
  }
  if (/^(sk-|ghp_|xoxb-|AIza|AKIA|-----BEGIN .*PRIVATE KEY)/.test(value.trim())) {
    return true;
  }
  return false;
}

function stripWrappingBackticks(val: string): string {
  const trimmed = val.trim();
  if (trimmed.startsWith('`') && trimmed.endsWith('`') && trimmed.length >= 2) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function isSnippetCode(lang: string, code: string, hintLabel: string): boolean {
  const l = lang.toLowerCase();
  const h = hintLabel.toLowerCase();
  if (h.includes('snippet') || h.includes('명령') || h.includes('command')) return true;
  if (/(bash|sh|zsh|shell)/.test(l)) {
    if (!code.includes('BEGIN ') && /^\s*(ssh|curl|scp|export|docker|wrangler|npx|python)/m.test(code)) {
      return true;
    }
  }
  if (/^\s*(ssh\s+-|curl\s+-|curl\s+http)/m.test(code)) {
    return true;
  }
  return false;
}

export function parseMarkdownToCredentials(markdown: string): CredentialFormInput[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');

  let currentService = 'Imported Group';
  let currentServiceUrl = '';
  let currentAccount = 'default';
  let currentTitle = '';

  const results: CredentialFormInput[] = [];

  let fields: CredentialField[] = [];
  let checklists: ChecklistItem[] = [];
  let links: NoteLink[] = [];
  let tags: string[] = [];
  let snippetParts: string[] = [];
  let memoParts: string[] = [];
  let expiresAt = '';
  let explicitType: EntryType | '' = '';

  let inCodeBlock = false;
  let codeLang = '';
  let codeLines: string[] = [];
  let lastBulletLabel = '';

  const flushEntry = () => {
    if (
      fields.length === 0 &&
      checklists.length === 0 &&
      links.length === 0 &&
      snippetParts.length === 0 &&
      memoParts.length === 0
    ) {
      return;
    }
    const title =
      currentTitle ||
      (fields[0]?.label ? `${currentService} - ${fields[0].label}` : `${currentService} 항목`);
    const snippet = snippetParts.join('\n\n').trim();
    const snippetHasSecret =
      snippet.length > 0 &&
      /(token|key|secret|password|passphrase|authorization|bearer|sk-|ghp_|xoxb-|AIza|AKIA|-p\s+\S)/i.test(
        snippet
      );

    const inferredType: EntryType =
      explicitType ||
      (fields.length === 0 &&
      snippet.length === 0 &&
      (memoParts.length > 0 || checklists.length > 0 || links.length > 0)
        ? 'note'
        : 'credential');

    results.push({
      service_name: currentService,
      service_url: currentServiceUrl,
      account_label: currentAccount,
      title,
      expires_at: expiresAt,
      is_favorite: false,
      payload: {
        entryType: inferredType,
        tags,
        fields,
        checklists,
        links,
        snippet,
        snippetIsSecret: snippetHasSecret,
        memo: memoParts.join('\n').trim(),
        memoIsSecret: false,
      },
    });

    fields = [];
    checklists = [];
    links = [];
    tags = [];
    snippetParts = [];
    memoParts = [];
    expiresAt = '';
    explicitType = '';
    lastBulletLabel = '';
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.trim().startsWith('```')) {
      if (!inCodeBlock) {
        inCodeBlock = true;
        codeLang = line.trim().slice(3).trim();
        codeLines = [];
      } else {
        inCodeBlock = false;
        const code = codeLines.join('\n');
        if (code.trim().length > 0) {
          if (/^memo/i.test(lastBulletLabel)) {
            memoParts.push(code.trim());
          } else if (isSnippetCode(codeLang, code, lastBulletLabel)) {
            snippetParts.push(code.trim());
          } else {
            const label =
              lastBulletLabel ||
              (code.includes('PRIVATE KEY')
                ? 'Private Key'
                : code.includes('CERTIFICATE')
                  ? 'Certificate'
                  : code.startsWith('ssh-')
                    ? 'Public Key'
                    : codeLang
                      ? `Block (${codeLang})`
                      : 'Multiline Value');
            fields.push({
              id: makeFieldId(),
              label,
              value: code,
              isSecret: isLikelySecret(label, code),
              isMultiline: true,
            });
          }
        }
        codeLang = '';
        codeLines = [];
        lastBulletLabel = '';
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    const h2 = line.match(/^##\s+(.+)$/);
    if (h2) {
      flushEntry();
      const raw = h2[1].trim();
      const urlMatch = raw.match(/\((https?:\/\/[^\s)]+)\)/);
      currentServiceUrl = urlMatch ? urlMatch[1] : '';
      currentService = raw.replace(/\((https?:\/\/[^\s)]+)\)/, '').trim();
      currentAccount = 'default';
      currentTitle = '';
      continue;
    }

    const h3 = line.match(/^###\s+(.+)$/);
    if (h3) {
      flushEntry();
      currentAccount = h3[1].trim();
      currentTitle = '';
      continue;
    }

    const h4 = line.match(/^####\s+(.+)$/);
    if (h4) {
      flushEntry();
      currentTitle = h4[1].trim();
      continue;
    }

    const chkMatch = line.match(/^\s*[-*+]\s+\[([ xX])\]\s+(.+)$/);
    if (chkMatch) {
      checklists.push({
        id: makeFieldId(),
        done: chkMatch[1].toLowerCase() === 'x',
        text: chkMatch[2].trim(),
      });
      continue;
    }

    const mdLinkMatch = line.match(/^\s*[-*+]\s+\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)\s*$/);
    if (mdLinkMatch) {
      links.push({
        id: makeFieldId(),
        label: mdLinkMatch[1].trim(),
        url: mdLinkMatch[2].trim(),
      });
      continue;
    }

    const bulletKv = line.match(/^\s*[-*+]\s+\*{0,2}([^:*]+?)\*{0,2}\s*:\s*(.*)$/);
    if (bulletKv) {
      const label = bulletKv[1].trim();
      const rawValue = stripWrappingBackticks(bulletKv[2]);

      if (/^(url|service_url|콘솔)$/i.test(label) && /^https?:\/\//i.test(rawValue)) {
        currentServiceUrl = rawValue;
        lastBulletLabel = '';
        continue;
      }
      if (/^(expires|expires_at|만료일)$/i.test(label) && /^\d{4}-\d{2}-\d{2}/.test(rawValue)) {
        expiresAt = rawValue.slice(0, 10);
        lastBulletLabel = '';
        continue;
      }
      if (/^(type|유형)$/i.test(label)) {
        if (/note|메모/i.test(rawValue)) explicitType = 'note';
        else if (/cred|자격/i.test(rawValue)) explicitType = 'credential';
        lastBulletLabel = '';
        continue;
      }
      if (/^(tags|태그)$/i.test(label)) {
        tags = rawValue
          .split(',')
          .map((t) => t.trim().replace(/^#/, ''))
          .filter(Boolean);
        lastBulletLabel = '';
        continue;
      }
      if (/^(category|카테고리|created|updated)$/i.test(label)) {
        if (/^(category|카테고리)$/i.test(label) && rawValue && rawValue !== 'Etc') {
          tags = Array.from(new Set([...tags, rawValue]));
        }
        lastBulletLabel = '';
        continue;
      }
      if (/^(memo|메모|note)$/i.test(label)) {
        if (rawValue) {
          memoParts.push(rawValue);
          lastBulletLabel = '';
        } else {
          lastBulletLabel = 'Memo';
        }
        continue;
      }
      if (/^(checklist|체크리스트)$/i.test(label) && !rawValue) {
        lastBulletLabel = '';
        continue;
      }

      if (!rawValue) {
        lastBulletLabel = label;
      } else {
        fields.push({
          id: makeFieldId(),
          label,
          value: rawValue,
          isSecret: isLikelySecret(label, rawValue),
          isMultiline: false,
        });
        lastBulletLabel = '';
      }
      continue;
    }

    const bulletPlain = line.match(/^\s*[-*+]\s+(.+)$/);
    if (bulletPlain) {
      const text = bulletPlain[1].trim();
      const nextLine = lines[i + 1]?.trim() ?? '';
      if (nextLine.startsWith('```')) {
        lastBulletLabel = text;
      } else if (text) {
        memoParts.push(text);
      }
      continue;
    }

    const plainKv = line.match(/^([A-Za-z0-9 _.-]{2,40}):\s+(.+)$/);
    if (plainKv && !line.startsWith('http')) {
      const label = plainKv[1].trim();
      const value = stripWrappingBackticks(plainKv[2]);
      fields.push({
        id: makeFieldId(),
        label,
        value,
        isSecret: isLikelySecret(label, value),
        isMultiline: false,
      });
    }
  }

  flushEntry();
  return results;
}
