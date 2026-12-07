export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

export async function api<T = any>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  let data: any = null;
  try { data = await res.json(); } catch { /* sem corpo */ }
  if (!res.ok) {
    if (res.status === 401 && !url.startsWith('/api/auth/login') && !url.startsWith('/api/public/')) onUnauthorized();
    throw new ApiError(res.status, data?.error ?? `Erro ${res.status}`);
  }
  return data as T;
}

export const get = <T = any>(url: string) => api<T>('GET', url);
export const post = <T = any>(url: string, body?: unknown) => api<T>('POST', url, body ?? {});
export const put = <T = any>(url: string, body: unknown) => api<T>('PUT', url, body);
export const patch = <T = any>(url: string, body: unknown) => api<T>('PATCH', url, body);
export const del = <T = any>(url: string) => api<T>('DELETE', url);

export type Role = 'admin' | 'psychologist' | 'consultant';
export interface User { id: number; email: string; name: string; role: Role; registry: string | null }

export const ROLE_LABEL: Record<Role, string> = { admin: 'Administrador', psychologist: 'Psicólogo(a) responsável', consultant: 'Consultor(a)' };
export const BAND_LABEL: Record<string, string> = { baixo: 'Baixo', moderado: 'Moderado', alto: 'Alto', critico: 'Crítico' };
export const BAND_COLOR: Record<string, string> = { baixo: '#8CC63F', moderado: '#F59E0B', alto: '#F97316', critico: '#DC2626' };
export const STATUS_LABEL: Record<string, string> = { draft: 'Rascunho', open: 'Coleta aberta', closed: 'Coleta encerrada' };
export const ACTION_STATUS: Record<string, string> = { planejada: 'Planejada', em_andamento: 'Em andamento', concluida: 'Concluída', cancelada: 'Cancelada' };

export const fmtDate = (s?: string | null) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '—');
