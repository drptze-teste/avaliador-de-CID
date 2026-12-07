import React, { useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import { fmtDate, get, patch, post, ROLE_LABEL, type Role, type User } from '../api';
import { Button, Empty, ErrorBox, Field, inputCls, Panel, Tag, useAction, useLoad } from '../ui';

export function Instruments({ user }: { user: User }) {
  const list = useLoad(() => get<any[]>('/api/instruments'), []);
  const [view, setView] = useState<any>(null);
  const [json, setJson] = useState('');
  const act = useAction();
  const canEdit = user.role !== 'consultant';

  const open = async (i: any) => setView(await act.run(() => get(`/api/instruments/${i.id}/${i.version}`)));
  const validate = async (i: any) => {
    if (!confirm(`Validar "${i.name}" v${i.version}? Você atesta que o instrumento foi revisado e é adequado para uso em laudos.`)) return;
    if (await act.run(() => post(`/api/instruments/${i.id}/${i.version}/validate`))) { list.reload(); setView(null); }
  };
  const importJson = async () => {
    let parsed: unknown;
    try { parsed = JSON.parse(json); } catch { act.setError('JSON inválido.'); return; }
    if (await act.run(() => post('/api/instruments', parsed))) { setJson(''); list.reload(); }
  };
  const template = async () => { const d = await get('/api/instruments/benesse-psicossocial/0.1.0'); setJson(JSON.stringify({ ...d, version: '0.2.0', status: 'draft', validatedBy: undefined }, null, 2)); };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-800">Instrumentos de avaliação</h1>
      <p className="text-sm text-slate-500 max-w-3xl">O sistema é independente do questionário: dimensões, itens, polaridade e pontos de corte vêm de uma definição versionada. Cada avaliação congela a versão usada. A validação é feita pelo(a) psicólogo(a) responsável.</p>
      <ErrorBox error={act.error} />
      <Panel title="Instrumentos cadastrados">
        {!list.data?.length ? <Empty>Nenhum.</Empty> : (
          <table className="w-full text-sm"><thead><tr className="text-left text-slate-400 border-b"><th className="pb-2">Nome</th><th>Versão</th><th>Status</th><th /></tr></thead>
            <tbody className="divide-y divide-slate-50">{list.data.map((i) => (
              <tr key={`${i.id}@${i.version}`}><td className="py-2">{i.name}</td><td>{i.version}</td>
                <td>{i.status === 'validated' ? <Tag tone="green">Validado</Tag> : <Tag tone="amber">Rascunho</Tag>}</td>
                <td className="text-right space-x-2"><Button variant="ghost" onClick={() => open(i)}>Ver itens</Button>
                  {user.role === 'psychologist' && i.status !== 'validated' && <Button variant="outline" onClick={() => validate(i)}><BadgeCheck className="w-4 h-4 inline mr-1" />Validar</Button>}</td></tr>))}</tbody></table>
        )}
      </Panel>
      {view && (
        <Panel title={`${view.name} v${view.version}`} actions={<Button variant="ghost" onClick={() => setView(null)}>Fechar</Button>}>
          <p className="text-sm text-slate-600 mb-3">{view.description}{view.validatedBy ? ` Validado por ${view.validatedBy}.` : ''}</p>
          <p className="text-xs text-slate-500 mb-3">Escala: {view.scaleLabels.join(' · ')}. Cortes: moderado ≥ {view.cutoffs.moderate}, alto ≥ {view.cutoffs.high}, crítico ≥ {view.cutoffs.critical}, exposto ≥ {view.cutoffs.exposed}.</p>
          {view.dimensions.map((d: any) => (
            <div key={d.id} className="mb-4"><div className="font-semibold text-slate-800 text-sm">{d.name} <span className="text-xs text-slate-400 font-normal">(severidade padrão {d.defaultSeverity})</span></div>
              <ul className="text-sm text-slate-600 list-disc pl-5">{view.items.filter((it: any) => it.dimension === d.id).map((it: any) => <li key={it.id}>{it.text} <span className="text-xs text-slate-400">[{it.polarity === 'risk' ? 'concordar = mais risco' : 'concordar = menos risco'}]</span></li>)}</ul></div>))}
        </Panel>
      )}
      {canEdit && (
        <Panel title="Cadastrar nova versão / novo instrumento (JSON)" info="Use o modelo como ponto de partida. Toda nova versão entra como rascunho até a validação do(a) psicólogo(a).">
          <div className="space-y-3">
            <Button variant="outline" onClick={template}>Carregar modelo atual</Button>
            <textarea className={`${inputCls} font-mono text-xs`} rows={10} value={json} onChange={(e) => setJson(e.target.value)} placeholder='{ "id": "...", "name": "...", "version": "...", "dimensions": [...], "items": [...] }' />
            <Button onClick={importJson} disabled={act.busy || !json.trim()}>Cadastrar</Button>
          </div>
        </Panel>
      )}
    </div>
  );
}

export function UsersAdmin({ me }: { me: User }) {
  const list = useLoad(() => get<any[]>('/api/users'), []);
  const [f, setF] = useState({ name: '', email: '', role: 'consultant' as Role, registry: '', password: '' });
  const act = useAction();
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await act.run(() => post('/api/users', { ...f, registry: f.registry || undefined }))) { setF({ name: '', email: '', role: 'consultant', registry: '', password: '' }); list.reload(); }
  };
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-800">Usuários</h1>
      <Panel title="Novo usuário">
        <form onSubmit={add} className="grid md:grid-cols-3 gap-4">
          <Field label="Nome"><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
          <Field label="E-mail"><input className={inputCls} type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></Field>
          <Field label="Perfil"><select className={inputCls} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></Field>
          <Field label="Registro profissional (CRP)" hint={f.role === 'psychologist' ? 'Obrigatório para psicólogo(a).' : 'Opcional.'}><input className={inputCls} value={f.registry} onChange={(e) => setF({ ...f, registry: e.target.value })} placeholder="CRP 00/00000" /></Field>
          <Field label="Senha inicial (mín. 10 caracteres)"><input className={inputCls} type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required minLength={10} /></Field>
          <div className="flex items-end"><Button type="submit" disabled={act.busy}>Criar usuário</Button></div>
          <div className="md:col-span-3"><ErrorBox error={act.error} /></div>
        </form>
      </Panel>
      <Panel title="Usuários cadastrados">
        <table className="w-full text-sm"><thead><tr className="text-left text-slate-400 border-b"><th className="pb-2">Nome</th><th>E-mail</th><th>Perfil</th><th>Registro</th><th>Status</th><th /></tr></thead>
          <tbody className="divide-y divide-slate-50">{list.data?.map((u) => (
            <tr key={u.id}><td className="py-2">{u.name}</td><td>{u.email}</td><td>{ROLE_LABEL[u.role as Role]}</td><td>{u.registry || '—'}</td><td>{u.active ? <Tag tone="green">Ativo</Tag> : <Tag>Inativo</Tag>}</td>
              <td className="text-right">{u.id !== me.id && <Button variant="outline" onClick={async () => { await act.run(() => patch(`/api/users/${u.id}`, { active: !u.active })); list.reload(); }}>{u.active ? 'Desativar' : 'Reativar'}</Button>}</td></tr>))}</tbody></table>
      </Panel>
    </div>
  );
}

export function AuditLog() {
  const { data, error } = useLoad(() => get<any[]>('/api/audit'), []);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-800">Trilha de auditoria</h1>
      <ErrorBox error={error} />
      <Panel title="Últimos 300 eventos">
        <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="text-left text-slate-400 border-b"><th className="pb-2">Data</th><th>Usuário</th><th>Ação</th><th>Entidade</th><th>Detalhe</th></tr></thead>
          <tbody className="divide-y divide-slate-50">{data?.map((a) => <tr key={a.id}><td className="py-1.5 whitespace-nowrap">{fmtDate(a.at)} {String(a.at).slice(11, 16)}</td><td>{a.user ?? '—'}</td><td>{a.action}</td><td>{a.entity} {a.entityId}</td><td className="font-mono text-slate-500 break-all">{a.detail}</td></tr>)}</tbody></table></div>
      </Panel>
    </div>
  );
}

export function Account({ user }: { user: User }) {
  const [f, setF] = useState({ current: '', next: '' });
  const [ok, setOk] = useState(false);
  const act = useAction();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setOk(false);
    if (await act.run(() => post('/api/auth/password', f))) { setOk(true); setF({ current: '', next: '' }); }
  };
  return (
    <div className="max-w-md space-y-6">
      <h1 className="text-2xl font-bold text-slate-800">Minha conta</h1>
      <Panel><p className="text-sm text-slate-600">{user.name} · {user.email}<br />{ROLE_LABEL[user.role]}{user.registry ? ` · ${user.registry}` : ''}</p></Panel>
      <Panel title="Alterar senha">
        <form onSubmit={submit} className="space-y-4">
          <Field label="Senha atual"><input className={inputCls} type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} required /></Field>
          <Field label="Nova senha (mín. 10 caracteres)"><input className={inputCls} type="password" autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} required minLength={10} /></Field>
          <ErrorBox error={act.error} />{ok && <p className="text-sm text-emerald-700">Senha alterada.</p>}
          <Button type="submit" disabled={act.busy}>Alterar senha</Button>
        </form>
      </Panel>
    </div>
  );
}
