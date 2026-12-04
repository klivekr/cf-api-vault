import type { CredentialField, CredentialFormInput, DecryptedCredential, NoteLink } from '../types';
import { formatDateStamp } from './formatter';
import { downloadTextFile } from './formatter';

function makeId(): string {
  return Math.random().toString(36).slice(2, 10);
}

/**
 * RFC-4180 compliant CSV parser supporting quoted commas, escaped quotes (""),
 * embedded newlines inside quotes, and UTF-8 BOM stripping.
 */
function parseCsvRows(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(cell);
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    if (row.some((c) => c.trim().length > 0)) rows.push(row);
  }
  return rows;
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function safeHostname(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`);
    return parsed.hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

function normalizeHttpUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(trimmed)) return `https://${trimmed}`;
  return '';
}

/**
 * Parses Chrome, Edge, Brave, Firefox, and Bitwarden-style exported password CSV files.
 */
export function parseBrowserPasswordsCsv(csvText: string): CredentialFormInput[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const colIdx = (candidates: string[]) => {
    for (const candidate of candidates) {
      const idx = headers.indexOf(candidate);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const nameIdx = colIdx(['name', 'title', 'service']);
  const urlIdx = colIdx(['url', 'login_uri', 'uri', 'origin', 'website']);
  const userIdx = colIdx(['username', 'login_username', 'user', 'email', 'account']);
  const passIdx = colIdx(['password', 'login_password', 'pass']);
  const noteIdx = colIdx(['note', 'notes', 'memo', 'comment']);
  const realmIdx = colIdx(['httprealm']);

  if (urlIdx === -1 && userIdx === -1 && passIdx === -1) return [];

  const items: CredentialFormInput[] = [];
  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const get = (idx: number) => (idx >= 0 && idx < cols.length ? cols[idx].trim() : '');

    const rawName = get(nameIdx);
    const rawUrl = get(urlIdx);
    const username = get(userIdx);
    const password = get(passIdx);
    const rawNote = get(noteIdx);
    const realm = get(realmIdx);

    if (!rawName && !rawUrl && !username && !password) continue;

    const host = safeHostname(rawUrl);
    const serviceUrl = normalizeHttpUrl(rawUrl);
    const siteLabel = rawName || host || 'Website';
    const itemTitle = username ? `${siteLabel} (${username})` : siteLabel;

    const fields: CredentialField[] = [];
    if (username) {
      fields.push({
        id: makeId(),
        label: 'Username',
        value: username,
        isSecret: false,
        isMultiline: false,
      });
    }
    if (password) {
      fields.push({
        id: makeId(),
        label: 'Password',
        value: password,
        isSecret: true,
        isMultiline: false,
      });
    }

    const memoParts = [rawNote, realm ? `HTTP Realm: ${realm}` : ''].filter(Boolean);

    items.push({
      service_name: 'Browser Logins',
      service_url: serviceUrl,
      category: 'Browser',
      account_label: host || siteLabel,
      title: itemTitle,
      expires_at: '',
      is_favorite: false,
      payload: {
        entryType: 'credential',
        tags: ['browser-login'],
        fields,
        checklists: [],
        links: [],
        snippet: '',
        snippetIsSecret: true,
        memo: memoParts.join('\n'),
        memoIsSecret: false,
      },
    });
  }

  return items;
}

function findFieldValue(fields: CredentialField[], pattern: RegExp): string {
  const found = fields.find((f) => pattern.test(f.label) && f.value.trim().length > 0);
  return found ? found.value.trim() : '';
}

/**
 * Exports browser login credentials in Chromium-compatible CSV (name,url,username,password,note)
 * importable by Chrome, Edge, Brave, and Firefox.
 */
export function exportBrowserPasswordsCsv(credentials: DecryptedCredential[]): number {
  const loginRows: string[][] = [['name', 'url', 'username', 'password', 'note']];

  for (const item of credentials) {
    if (item.payload.entryType === 'note') continue;

    const tags = (item.payload.tags ?? []).map((t) => t.toLowerCase());
    const fields = item.payload.fields;
    const username = findFieldValue(fields, /^(username|user|email|id|account|login)$/i) ||
      findFieldValue(fields, /(username|email|login)/i);
    const password = findFieldValue(fields, /^(password|pass|pw|secret)$/i) ||
      findFieldValue(fields, /(password|passphrase)/i);
    const url =
      item.service_url?.trim() ||
      findFieldValue(fields, /^(url|uri|website|origin|login url)$/i);

    const isBrowserLogin =
      tags.includes('browser-login') ||
      (Boolean(url) && (Boolean(username) || Boolean(password))) ||
      (Boolean(username) && Boolean(password));

    if (!isBrowserLogin || (!username && !password)) continue;

    const exportName =
      item.account_label && item.account_label !== 'default'
        ? item.account_label
        : item.service_name === 'Browser Logins'
          ? item.title
          : item.service_name || item.title;

    loginRows.push([
      exportName,
      url,
      username,
      password,
      item.payload.memo.trim(),
    ]);
  }

  const exportedCount = loginRows.length - 1;
  if (exportedCount === 0) return 0;

  const csvBody = loginRows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
  downloadTextFile(
    `vault-browser-passwords-${formatDateStamp()}.csv`,
    csvBody,
    'text/csv;charset=utf-8'
  );
  return exportedCount;
}

/**
 * Parses Netscape Bookmark HTML files exported by Chrome, Edge, Brave, Firefox, and Safari,
 * grouping bookmarks per folder into encrypted Secure Notes with interactive link lists.
 */
export function parseBrowserBookmarksHtml(htmlText: string): CredentialFormInput[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlText, 'text/html');
  const rootDl = doc.querySelector('dl');
  if (!rootDl) return [];

  const mergedFolders = new Map<string, NoteLink[]>();

  const walkDl = (dlEl: Element, pathParts: string[]) => {
    const directLinks: NoteLink[] = [];

    for (const child of Array.from(dlEl.children)) {
      const tag = child.tagName.toUpperCase();
      if (tag === 'DT') {
        const heading = child.querySelector(':scope > h3');
        const subDl = child.querySelector(':scope > dl');
        if (heading && subDl) {
          const folderName = heading.textContent?.trim() || 'Bookmarks';
          walkDl(subDl, [...pathParts, folderName]);
          continue;
        }

        const anchor = child.querySelector(':scope > a');
        if (anchor) {
          const href = anchor.getAttribute('href')?.trim() || '';
          if (/^(https?|ftp):\/\//i.test(href)) {
            directLinks.push({
              id: makeId(),
              label: anchor.textContent?.trim() || safeHostname(href) || href,
              url: href,
            });
          }
        }

        if (subDl && !heading) {
          walkDl(subDl, pathParts);
        }
      } else if (tag === 'DL') {
        walkDl(child, pathParts);
      }
    }

    if (directLinks.length > 0) {
      // Collapse folders deeper than 2 levels into their top section to prevent clutter
      const collapsedPath =
        pathParts.length > 0 ? pathParts.slice(0, 2).join(' / ') : 'Bookmarks Bar';
      const existing = mergedFolders.get(collapsedPath) ?? [];
      mergedFolders.set(collapsedPath, [...existing, ...directLinks]);
    }
  };

  walkDl(rootDl, []);

  return Array.from(mergedFolders.entries()).map(([folderPath, links]) => ({
    service_name: 'Bookmarks',
    service_url: links[0]?.url ?? '',
    category: 'Bookmarks',
    account_label: 'default',
    title: folderPath,
    expires_at: '',
    is_favorite: false,
    payload: {
      entryType: 'note',
      tags: ['bookmark'],
      fields: [],
      checklists: [],
      links,
      snippet: '',
      snippetIsSecret: false,
      memo: `${links.length} bookmarks imported`,
      memoIsSecret: false,
    },
  }));
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Exports all items containing bookmark links into standard Netscape Bookmark HTML
 * compatible with Chrome, Edge, Brave, Firefox, and Safari.
 */
export function exportBrowserBookmarksHtml(
  credentials: DecryptedCredential[],
  vaultTitle = 'Vault Bookmarks'
): number {
  const folders: Array<{ name: string; links: NoteLink[] }> = [];

  for (const item of credentials) {
    const links = (item.payload.links ?? []).filter((l) => l.url.trim().length > 0);
    if (links.length === 0) continue;
    folders.push({
      name: item.title || item.service_name || 'Bookmarks',
      links,
    });
  }

  const totalLinks = folders.reduce((acc, f) => acc + f.links.length, 0);
  if (totalLinks === 0) return 0;

  const nowUnix = Math.floor(Date.now() / 1000);
  const out: string[] = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    `<TITLE>${escapeHtml(vaultTitle)} Bookmarks</TITLE>`,
    `<H1>${escapeHtml(vaultTitle)} Bookmarks</H1>`,
    '<DL><p>',
  ];

  for (const folder of folders) {
    out.push(`    <DT><H3 ADD_DATE="${nowUnix}">${escapeHtml(folder.name)}</H3>`);
    out.push('    <DL><p>');
    for (const lnk of folder.links) {
      out.push(
        `        <DT><A HREF="${escapeHtml(lnk.url.trim())}" ADD_DATE="${nowUnix}">${escapeHtml(
          lnk.label.trim() || lnk.url.trim()
        )}</A>`
      );
    }
    out.push('    </DL><p>');
  }

  out.push('</DL><p>');

  downloadTextFile(
    `vault-bookmarks-${formatDateStamp()}.html`,
    out.join('\n'),
    'text/html;charset=utf-8'
  );
  return totalLinks;
}
