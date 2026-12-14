const TOKEN_STORAGE_KEY = 'fulbaria_token';

type UnauthorizedListener = () => void;
let unauthorizedListener: UnauthorizedListener | null = null;
let lastUnauthorizedAt = 0;

export function setUnauthorizedListener(listener: UnauthorizedListener | null): void {
  unauthorizedListener = listener;
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function clearAuthToken(): void {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const token = getAuthToken();
  const headers = new Headers(init?.headers);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await window.fetch(input, {
    ...init,
    credentials: init?.credentials ?? 'include',
    headers,
  });

  if (res.status === 401 && unauthorizedListener) {
    const reqUrl = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
    const isAuthAttempt = reqUrl.includes('/api/auth/login') || reqUrl.includes('/api/auth/register');
    if (!isAuthAttempt) {
      const now = Date.now();
      if (now - lastUnauthorizedAt > 2000) {
        lastUnauthorizedAt = now;
        unauthorizedListener();
      }
    }
  }

  return res;
}
