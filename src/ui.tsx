import React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Info } from 'lucide-react';
import { BAND_COLOR, BAND_LABEL } from './api';

export const cn = (...i: ClassValue[]) => twMerge(clsx(i));

export const InfoIcon = ({ text }: { text: string }) => (
  <span className="group relative inline-block ml-1 align-middle">
    <Info className="w-4 h-4 text-slate-400 cursor-help hover:text-benesse-green" aria-label={text} />
    <span role="tooltip" className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-56 p-2 bg-slate-800 text-white text-xs rounded shadow-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-50">
      {text}
    </span>
  </span>
);

export const Panel = ({ title, info, actions, children, className }: { title?: React.ReactNode; info?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string }) => (
  <section className={cn('bg-white p-6 rounded-2xl border border-slate-100 card-shadow', className)}>
    {(title || actions) && (
      <div className="flex justify-between items-center mb-4 gap-3 flex-wrap">
        <h3 className="font-bold text-slate-800">{title}{info && <InfoIcon text={info} />}</h3>
        <div className="flex gap-2 no-print">{actions}</div>
      </div>
    )}
    {children}
  </section>
);

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' | 'outline' };
export const Button = ({ variant = 'primary', className, ...p }: BtnProps) => (
  <button
    {...p}
    className={cn(
      'px-4 py-2 rounded-lg text-sm font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed',
      variant === 'primary' && 'bg-benesse-green text-white hover:brightness-95',
      variant === 'outline' && 'border border-slate-200 text-slate-700 hover:bg-slate-50',
      variant === 'ghost' && 'text-benesse-blue hover:bg-slate-50',
      variant === 'danger' && 'text-red-600 hover:bg-red-50',
      className,
    )}
  />
);

export const inputCls = 'w-full px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-benesse-green/30 focus:border-benesse-green bg-white';

export const Field = ({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) => (
  <label className="block space-y-1">
    <span className="text-xs font-semibold text-slate-600">{label}</span>
    {children}
    {hint && <span className="block text-[11px] text-slate-400">{hint}</span>}
  </label>
);

export const Badge = ({ band, children }: { band: string; children?: React.ReactNode }) => (
  <span className="inline-block px-2 py-0.5 rounded-full text-xs font-bold text-white" style={{ background: BAND_COLOR[band] ?? '#64748B' }}>
    {children ?? BAND_LABEL[band] ?? band}
  </span>
);

export const Tag = ({ children, tone = 'slate' }: { children: React.ReactNode; tone?: 'slate' | 'green' | 'amber' | 'red' | 'blue' }) => (
  <span className={cn('inline-block px-2 py-0.5 rounded-full text-xs font-medium',
    tone === 'slate' && 'bg-slate-100 text-slate-600', tone === 'green' && 'bg-emerald-50 text-emerald-700',
    tone === 'amber' && 'bg-amber-50 text-amber-700', tone === 'red' && 'bg-red-50 text-red-700', tone === 'blue' && 'bg-indigo-50 text-benesse-blue')}>
    {children}
  </span>
);

export const ErrorBox = ({ error }: { error?: string | null }) =>
  error ? <div role="alert" className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div> : null;

export const Empty = ({ children }: { children: React.ReactNode }) => (
  <div className="py-10 text-center text-sm text-slate-400">{children}</div>
);

export const Tabs = ({ tabs, active, onChange }: { tabs: { id: string; label: string }[]; active: string; onChange: (id: string) => void }) => (
  <div className="flex gap-1 border-b border-slate-200 mb-6 overflow-x-auto no-print" role="tablist">
    {tabs.map((t) => (
      <button key={t.id} role="tab" aria-selected={active === t.id} onClick={() => onChange(t.id)}
        className={cn('px-4 py-2 text-sm font-medium whitespace-nowrap border-b-2 -mb-px',
          active === t.id ? 'border-benesse-green text-benesse-green' : 'border-transparent text-slate-500 hover:text-slate-800')}>
        {t.label}
      </button>
    ))}
  </div>
);

/** Carrega dados com estado de loading/erro e função de recarregar. */
export function useLoad<T>(fn: () => Promise<T>, deps: React.DependencyList) {
  const [data, setData] = React.useState<T | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [tick, setTick] = React.useState(0);
  React.useEffect(() => {
    let alive = true;
    setLoading(true);
    fn().then((d) => { if (alive) { setData(d); setError(null); } })
      .catch((e) => { if (alive) setError(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { data, error, loading, reload: () => setTick((t) => t + 1), setData };
}

export function useAction() {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const run = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true); setError(null);
    try { return await fn(); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  return { busy, error, run, setError };
}
