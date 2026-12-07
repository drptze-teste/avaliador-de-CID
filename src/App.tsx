import React, { useCallback, useEffect, useState } from 'react';
import { Building2, FileCheck2, History, KeyRound, LogOut, Menu, ShieldCheck, Users, X } from 'lucide-react';
import { get, post, ROLE_LABEL, setUnauthorizedHandler, type User } from './api';
import { cn } from './ui';
import Login from './pages/Login';
import Clients from './pages/Clients';
import ClientPage from './pages/Client';
import CampaignPage from './pages/Campaign';
import { Account, AuditLog, UsersAdmin } from './pages/Admin';
import Instruments from './pages/Instruments';

function useHash() {
  const [h, setH] = useState(window.location.hash || '#/clients');
  useEffect(() => {
    const f = () => setH(window.location.hash || '#/clients');
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return [h, (n: string) => { window.location.hash = n; }] as const;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(true);
  const [hash, go] = useHash();

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    get<User>('/api/auth/me').then(setUser).catch(() => setUser(null)).finally(() => setReady(true));
  }, []);

  const logout = useCallback(async () => { await post('/api/auth/logout'); setUser(null); }, []);

  if (!ready) return null;
  if (!user) return <Login onLogin={setUser} />;

  const parts = hash.replace(/^#\//, '').split('/');
  const nav = [
    { id: 'clients', label: 'Clientes', icon: Building2, show: true },
    { id: 'instruments', label: 'Instrumentos', icon: FileCheck2, show: true },
    { id: 'users', label: 'Usuários', icon: Users, show: user.role === 'admin' },
    { id: 'audit', label: 'Auditoria', icon: History, show: user.role === 'admin' },
    { id: 'account', label: 'Minha conta', icon: KeyRound, show: true },
  ].filter((n) => n.show);
  const section = parts[0] || 'clients';

  let page: React.ReactNode;
  if (section === 'clients' && parts[1] && parts[2] === 'campaigns' && parts[3]) {
    page = <CampaignPage key={parts[3]} clientId={Number(parts[1])} campaignId={Number(parts[3])} user={user} go={go} />;
  } else if (section === 'clients' && parts[1]) {
    page = <ClientPage key={parts[1]} clientId={Number(parts[1])} user={user} go={go} />;
  } else if (section === 'instruments') page = <Instruments user={user} />;
  else if (section === 'users' && user.role === 'admin') page = <UsersAdmin me={user} />;
  else if (section === 'audit' && user.role === 'admin') page = <AuditLog />;
  else if (section === 'account') page = <Account user={user} />;
  else page = <Clients go={go} />;

  return (
    <div className="min-h-screen flex bg-slate-50">
      <aside className={cn('bg-white border-r border-slate-200 transition-all duration-300 flex flex-col no-print', open ? 'w-60' : 'w-16')}>
        <div className="p-5 flex items-center gap-3">
          <div className="w-8 h-8 bg-benesse-green rounded-lg flex items-center justify-center shrink-0"><ShieldCheck className="w-5 h-5 text-white" /></div>
          {open && <span className="font-bold text-benesse-blue truncate">Benesse NR-1</span>}
        </div>
        <nav className="flex-1 px-3 space-y-1" aria-label="Principal">
          {nav.map((n) => (
            <button key={n.id} onClick={() => go(`#/${n.id}`)} title={n.label}
              className={cn('w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium',
                section === n.id ? 'bg-emerald-50 text-benesse-green' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900')}>
              <n.icon className="w-5 h-5 shrink-0" />{open && n.label}
            </button>
          ))}
        </nav>
        <div className="p-3 border-t border-slate-100 space-y-1">
          {open && <div className="px-2 pb-2"><p className="text-xs font-bold text-slate-800 truncate">{user.name}</p><p className="text-[11px] text-slate-500">{ROLE_LABEL[user.role]}</p></div>}
          <button onClick={logout} className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-slate-500 hover:bg-slate-50"><LogOut className="w-4 h-4" />{open && 'Sair'}</button>
          <button onClick={() => setOpen(!open)} aria-label="Recolher menu" className="w-full flex justify-center p-2 hover:bg-slate-50 rounded-lg">{open ? <X className="w-4 h-4 text-slate-400" /> : <Menu className="w-4 h-4 text-slate-400" />}</button>
        </div>
      </aside>
      <main className="flex-1 min-w-0 scroll-area overflow-y-auto h-screen">
        <div className="p-8 max-w-7xl mx-auto">{page}</div>
      </main>
    </div>
  );
}
