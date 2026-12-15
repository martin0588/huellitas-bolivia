const TOKEN_KEY = 'token';

export const SESSION_EXPIRED = 'session-expired';

export const hasSession = () =>
  Boolean(sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY));

/** Con `remember` la sesión sobrevive al cierre del navegador. */
export function saveToken(token: string, remember: boolean) {
  clearToken();
  (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
}

export function clearToken() {
  sessionStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(TOKEN_KEY);
}

/** fetch con JSON y el token de la sesión; avisa si la sesión ya no es válida. */
export async function apiFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const token = sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);
  if (import.meta.env.VITE_DEMO) {
    const { demoFetch } = await import('./demo/api');
    return demoFetch(url, options, token);
  }
  const headers = new Headers(options.headers);
  if (options.body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(url, { ...options, headers });
  if (res.status === 401 && token) {
    clearToken();
    window.dispatchEvent(new Event(SESSION_EXPIRED));
  }
  return res;
}
