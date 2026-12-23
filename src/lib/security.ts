/**
 * Client-side Web Crypto helpers for AeroX multi-layer vault encryption,
 * PBKDF2-SHA256 password/PIN hashing, and SHA-256 receipt integrity digests.
 * Plaintext passwords, PINs, full PANs, and CVVs are never persisted.
 */

const PBKDF2_ITERATIONS = 120_000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function generateRandomSaltBase64(byteLen = 16): string {
  const salt = new Uint8Array(byteLen);
  crypto.getRandomValues(salt);
  return bytesToBase64(salt);
}

export async function hashSecretPbkdf2(secret: string, saltBase64: string): Promise<string> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const saltBytes = base64ToBytes(saltBase64);
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    256
  );
  return bytesToHex(new Uint8Array(derived));
}

export async function verifySecretPbkdf2(
  secret: string,
  saltBase64: string,
  expectedHex: string
): Promise<boolean> {
  if (!secret || !saltBase64 || !expectedHex) return false;
  const actual = await hashSecretPbkdf2(secret, saltBase64);
  if (actual.length !== expectedHex.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) {
    diff |= actual.charCodeAt(i) ^ expectedHex.charCodeAt(i);
  }
  return diff === 0;
}

async function deriveAesKeyFromPassword(password: string, saltBase64: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  const saltBytes = base64ToBytes(saltBase64);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptJsonWithPassword(
  payload: unknown,
  masterPassword: string
): Promise<{ encryptedPayload: string; iv: string; salt: string }> {
  const salt = generateRandomSaltBase64(16);
  const ivBytes = new Uint8Array(12);
  crypto.getRandomValues(ivBytes);
  const key = await deriveAesKeyFromPassword(masterPassword, salt);
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: ivBytes.buffer as ArrayBuffer },
    key,
    encoded
  );
  return {
    encryptedPayload: bytesToBase64(new Uint8Array(cipher)),
    iv: bytesToBase64(ivBytes),
    salt,
  };
}

export async function decryptJsonWithPassword<T>(
  encryptedPayload: string,
  ivBase64: string,
  saltBase64: string,
  masterPassword: string
): Promise<T> {
  const key = await deriveAesKeyFromPassword(masterPassword, saltBase64);
  const ivBytes = base64ToBytes(ivBase64);
  const cipherBytes = base64ToBytes(encryptedPayload);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivBytes.buffer as ArrayBuffer },
    key,
    cipherBytes.buffer as ArrayBuffer
  );
  const json = new TextDecoder().decode(plainBuf);
  return JSON.parse(json) as T;
}

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return bytesToHex(new Uint8Array(buf));
}

export function generateReceiptNumber(): string {
  const year = new Date().getFullYear();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rand = new Uint8Array(6);
  crypto.getRandomValues(rand);
  let code = '';
  for (let i = 0; i < rand.length; i++) {
    code += alphabet[rand[i] % alphabet.length];
  }
  return `AX-${year}-${code}`;
}
