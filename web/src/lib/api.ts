import { useAuth } from '../store/auth';

// 生产构建 BASE_URL 为 /TargetSystem/ 时自动得到 /TargetSystem/api；
// 本地开发 BASE_URL 为 / 时得到 /api，配合 vite 代理使用。
const ENV_BASE = (import.meta as any).env?.VITE_API_BASE as string | undefined;
const VITE_BASE_URL: string = ((import.meta as any).env?.BASE_URL as string) || '/';
const DEFAULT_BASE = VITE_BASE_URL.replace(/\/$/, '') + '/api';
const BASE = (ENV_BASE && ENV_BASE.trim()) || DEFAULT_BASE;

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = useAuth.getState().token;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(BASE + path, { ...options, headers });
  if (res.status === 401) {
    useAuth.getState().logout();
    throw new Error('Unauthorized');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as any)?.error?.formErrors?.[0] || (data as any)?.error || 'Request failed');
  }
  return data as T;
}

async function requestBlob(path: string): Promise<Blob> {
  const token = useAuth.getState().token;
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(BASE + path, { headers });
  if (res.status === 401) {
    useAuth.getState().logout();
    throw new Error('Unauthorized');
  }
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return res.blob();
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: any) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) }),
  put: <T>(path: string, body?: any) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(body ?? {}) }),
  patch: <T>(path: string, body?: any) =>
    request<T>(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
  del: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
  download: (path: string) => requestBlob(path),
};
