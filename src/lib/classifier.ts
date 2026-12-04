import type { DecryptedCredential } from '../types';

export const SYSTEM_CLASSIFIER_TAGS = new Set(['browser-login', 'bookmark']);

export function isBookmarkItem(item: DecryptedCredential): boolean {
  const tags = (item.payload.tags ?? []).map((t) => t.toLowerCase());
  return tags.includes('bookmark') || item.category.toLowerCase() === 'bookmarks';
}

export function isBrowserLoginItem(item: DecryptedCredential): boolean {
  if (item.payload.entryType === 'note' || isBookmarkItem(item)) return false;
  const tags = (item.payload.tags ?? []).map((t) => t.toLowerCase());
  return tags.includes('browser-login') || item.category.toLowerCase() === 'browser';
}

export function isApiCredentialItem(item: DecryptedCredential): boolean {
  return (item.payload.entryType ?? 'credential') === 'credential' && !isBrowserLoginItem(item);
}

export function isSecureNoteItem(item: DecryptedCredential): boolean {
  return item.payload.entryType === 'note' && !isBookmarkItem(item);
}

/**
 * Browser Logins and Bookmarks live in their own dedicated Views and Favorites
 * rather than polluting the user's curated Service Groups sidebar/directory.
 */
export function isGroupDirectoryItem(item: DecryptedCredential): boolean {
  return !isBrowserLoginItem(item) && !isBookmarkItem(item);
}
