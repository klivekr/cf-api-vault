/**
 * Zero-dependency RFC 6238 TOTP generator using Web Crypto HMAC.
 * Supports Base32 shared secrets and standard otpauth://totp/... URIs.
 */

export interface TotpConfig {
  secret: string;
  digits: number;
  period: number;
  algorithm: 'SHA-1' | 'SHA-256' | 'SHA-512';
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function decodeBase32(input: string): Uint8Array<ArrayBuffer> {
  const clean = input.toUpperCase().replace(/[\s\-=]+/g, '');
  if (!clean) throw new Error('Empty Base32 secret');

  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) throw new Error('Invalid Base32 character');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  const out = new Uint8Array(new ArrayBuffer(bytes.length));
  out.set(bytes);
  return out;
}

export function parseTotpInput(raw: string): TotpConfig | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^otpauth:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.hostname.toLowerCase() !== 'totp') return null;
      const secret = (parsed.searchParams.get('secret') || '').trim();
      if (!secret) return null;
      const digitsRaw = parseInt(parsed.searchParams.get('digits') || '6', 10);
      const periodRaw = parseInt(parsed.searchParams.get('period') || '30', 10);
      const algRaw = (parsed.searchParams.get('algorithm') || 'SHA1').toUpperCase();
      const algorithm: TotpConfig['algorithm'] =
        algRaw === 'SHA256' ? 'SHA-256' : algRaw === 'SHA512' ? 'SHA-512' : 'SHA-1';
      return {
        secret,
        digits: digitsRaw === 8 ? 8 : 6,
        period: periodRaw > 0 && periodRaw <= 300 ? periodRaw : 30,
        algorithm,
      };
    } catch {
      return null;
    }
  }

  const clean = trimmed.toUpperCase().replace(/[\s\-=]+/g, '');
  if (clean.length < 8 || !/^[A-Z2-7]+$/.test(clean)) return null;

  return {
    secret: clean,
    digits: 6,
    period: 30,
    algorithm: 'SHA-1',
  };
}

export function isTotpFieldLike(label: string, value: string): boolean {
  const trimmedVal = value.trim();
  if (!trimmedVal) return false;
  if (/^otpauth:\/\/totp\//i.test(trimmedVal)) return Boolean(parseTotpInput(trimmedVal));
  if (/^(totp|otp|2fa|mfa|authenticator|otp\s*secret|2fa\s*secret)$/i.test(label.trim())) {
    return Boolean(parseTotpInput(trimmedVal));
  }
  return false;
}

export async function generateTotpCode(
  rawSecretOrUri: string,
  nowMs = Date.now()
): Promise<{ code: string; remainingSeconds: number; period: number } | null> {
  const config = parseTotpInput(rawSecretOrUri);
  if (!config) return null;

  let keyBytes: Uint8Array<ArrayBuffer>;
  try {
    keyBytes = decodeBase32(config.secret);
  } catch {
    return null;
  }
  if (keyBytes.length === 0) return null;

  const epochSec = Math.floor(nowMs / 1000);
  const counter = Math.floor(epochSec / config.period);
  const remainingSeconds = config.period - (epochSec % config.period);

  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: config.algorithm },
    false,
    ['sign']
  );

  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, counterBuf));
  const offset = sig[sig.length - 1] & 0x0f;
  const binary =
    ((sig[offset] & 0x7f) << 24) |
    ((sig[offset + 1] & 0xff) << 16) |
    ((sig[offset + 2] & 0xff) << 8) |
    (sig[offset + 3] & 0xff);

  const mod = 10 ** config.digits;
  const code = String(binary % mod).padStart(config.digits, '0');
  return { code, remainingSeconds, period: config.period };
}
