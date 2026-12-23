const AUTH_TOKEN_KEY = 'aerox_auth_token';
const LAST_EMAIL_KEY = 'aerox_last_email';
const SAVED_ACCOUNTS_KEY = 'aerox_saved_accounts';

export interface SavedAccountRef {
  uid: string;
  publicId: string;
  name: string;
  email: string;
}

function readStorage(key: string): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (value) {
      window.localStorage.setItem(key, value);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore quota / private mode storage errors
  }
}

let memoryToken: string | null = readStorage(AUTH_TOKEN_KEY);
let memoryAdminToken: string | null = null;

export function setAuthToken(token: string | null, remember = true): void {
  memoryToken = token;
  writeStorage(AUTH_TOKEN_KEY, token && remember ? token : null);
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export function getLastEmail(): string {
  return readStorage(LAST_EMAIL_KEY) ?? '';
}

export function setLastEmail(email: string): void {
  const clean = email.trim().toLowerCase();
  if (clean && clean.includes('@')) {
    writeStorage(LAST_EMAIL_KEY, clean);
  }
}

export function getSavedAccounts(): SavedAccountRef[] {
  const raw = readStorage(SAVED_ACCOUNTS_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is SavedAccountRef =>
          Boolean(x) &&
          typeof x.uid === 'string' &&
          typeof x.publicId === 'string' &&
          typeof x.email === 'string'
      )
      .slice(0, 12);
  } catch {
    return [];
  }
}

export function saveAccountRef(ref: SavedAccountRef): void {
  const cleanEmail = ref.email.trim().toLowerCase();
  if (!cleanEmail || !ref.publicId) return;
  const current = getSavedAccounts().filter(
    (x) => x.uid !== ref.uid && x.email.toLowerCase() !== cleanEmail
  );
  const next: SavedAccountRef[] = [
    {
      uid: ref.uid,
      publicId: ref.publicId,
      name: (ref.name || cleanEmail.split('@')[0] || 'AeroX User').slice(0, 80),
      email: cleanEmail,
    },
    ...current,
  ].slice(0, 12);
  writeStorage(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
  setLastEmail(cleanEmail);
}

export function removeSavedAccount(uid: string): void {
  const next = getSavedAccounts().filter((x) => x.uid !== uid);
  writeStorage(SAVED_ACCOUNTS_KEY, next.length ? JSON.stringify(next) : null);
}

export function findEmailByIdentifier(input: string): string | null {
  const clean = input.trim();
  if (!clean) return null;
  if (clean.includes('@')) return clean.toLowerCase();
  const normalizedId = clean.replace(/^(AX-|#)/i, '').replace(/\s+/g, '');
  const found = getSavedAccounts().find(
    (acc) => acc.publicId.replace(/^(AX-|#)/i, '') === normalizedId
  );
  return found ? found.email.toLowerCase() : null;
}

export function setAdminToken(token: string | null): void {
  memoryAdminToken = token;
}

export function getAdminToken(): string | null {
  return memoryAdminToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (memoryToken) {
    headers['Authorization'] = `Bearer ${memoryToken}`;
  }
  if (memoryAdminToken && path.startsWith('/api/admin')) {
    headers['X-Admin-Token'] = memoryAdminToken;
  }

  const res = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `So‘rov xatoligi (${res.status})`;
    throw new ApiError(errMsg, res.status);
  }

  return data as T;
}
