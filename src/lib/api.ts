const AUTH_TOKEN_KEY = 'aerox_auth_token';
const LAST_EMAIL_KEY = 'aerox_last_email';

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
