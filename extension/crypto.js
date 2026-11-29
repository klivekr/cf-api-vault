/**
 * Zero-dependency Web Crypto utilities matching cf-vault web application.
 * Uses PBKDF2 (SHA-256, 100,000 iterations) + HKDF + AES-256-GCM.
 */

export const CANARY_PLAINTEXT = 'KLIVE_VAULT_CANARY_V1';
const PBKDF2_ITERATIONS = 100_000;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function toBase64(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function fromBase64(base64) {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function deriveVaultKeys(password, saltBase64) {
  const saltBytes = fromBase64(saltBase64);

  const passwordKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const masterBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    passwordKey,
    256
  );

  const hkdfKey = await crypto.subtle.importKey('raw', masterBits, 'HKDF', false, [
    'deriveBits',
    'deriveKey',
  ]);

  const authBits = await crypto.subtle.deriveBits(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: saltBytes,
      info: encoder.encode('klive-vault-auth-v1'),
    },
    hkdfKey,
    256
  );

  const encryptionKey = await crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: saltBytes,
      info: encoder.encode('klive-vault-enc-v1'),
    },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );

  return {
    authKey: toBase64(new Uint8Array(authBits)),
    encryptionKey,
  };
}

export async function exportEncryptionKeyJwk(key) {
  return crypto.subtle.exportKey('jwk', key);
}

export async function importEncryptionKeyJwk(jwk) {
  return crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptText(key, plaintext) {
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(plaintext)
  );
  return {
    cipher: toBase64(new Uint8Array(encryptedBuffer)),
    iv: toBase64(iv),
  };
}

export async function encryptPayload(key, payload) {
  return encryptText(key, JSON.stringify(payload));
}

export async function decryptText(key, cipherBase64, ivBase64) {
  const cipherBytes = fromBase64(cipherBase64);
  const ivBytes = fromBase64(ivBase64);

  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivBytes },
    key,
    cipherBytes
  );

  return decoder.decode(decryptedBuffer);
}

export async function decryptPayload(key, encryptedPayload, iv) {
  const json = await decryptText(key, encryptedPayload, iv);
  return JSON.parse(json);
}
