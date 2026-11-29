export const CANARY_PLAINTEXT = 'KLIVE_VAULT_CANARY_V1';
const PBKDF2_ITERATIONS = 100_000;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function fromBase64(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateSaltBase64(): string {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  return toBase64(salt);
}

export interface DerivedKeys {
  authKey: string;
  encryptionKey: CryptoKey;
}

/**
 * Derives two independent keys (AuthKey for server auth, EncryptionKey for local AES-256-GCM)
 * from a master password and 16-byte salt using PBKDF2 (100,000 iterations) + HKDF.
 */
export async function deriveVaultKeys(password: string, saltBase64: string): Promise<DerivedKeys> {
  const saltBytes = fromBase64(saltBase64);

  const passwordKey = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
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
      info: textEncoder.encode('klive-vault-auth-v1'),
    },
    hkdfKey,
    256
  );

  const encryptionKey = await crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: saltBytes,
      info: textEncoder.encode('klive-vault-enc-v1'),
    },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  return {
    authKey: toBase64(new Uint8Array(authBits)),
    encryptionKey,
  };
}

export async function encryptText(
  key: CryptoKey,
  plaintext: string
): Promise<{ cipher: string; iv: string }> {
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);

  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    textEncoder.encode(plaintext)
  );

  return {
    cipher: toBase64(new Uint8Array(encryptedBuffer)),
    iv: toBase64(iv),
  };
}

export async function decryptText(
  key: CryptoKey,
  cipherBase64: string,
  ivBase64: string
): Promise<string> {
  const cipherBytes = fromBase64(cipherBase64);
  const ivBytes = fromBase64(ivBase64);

  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivBytes },
    key,
    cipherBytes
  );

  return textDecoder.decode(decryptedBuffer);
}

export async function encryptPayload<T>(
  key: CryptoKey,
  payload: T
): Promise<{ encrypted_payload: string; iv: string }> {
  const { cipher, iv } = await encryptText(key, JSON.stringify(payload));
  return { encrypted_payload: cipher, iv };
}

export async function decryptPayload<T>(
  key: CryptoKey,
  encryptedPayload: string,
  iv: string
): Promise<T> {
  const json = await decryptText(key, encryptedPayload, iv);
  return JSON.parse(json) as T;
}

export async function verifyCanary(
  key: CryptoKey,
  canaryCipher: string,
  canaryIv: string
): Promise<boolean> {
  try {
    const plain = await decryptText(key, canaryCipher, canaryIv);
    return plain === CANARY_PLAINTEXT;
  } catch {
    return false;
  }
}
