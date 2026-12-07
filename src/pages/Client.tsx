import React, { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowLeft, FileUp, Plus, Trash2 } from 'lucide-react';
import { ACTION_STATUS, del, fmtDate, get, patch, post, STATUS_LABEL, type User } from '../api';
import { Badge, Button, Empty, ErrorBox, Field, inputCls, Panel, Tabs, Tag, useAction, useLoad } from '../ui';

const tip = { contentStyle: { borderRadius: 12, border: 'none', boxShadow: '0 10px 15px -3px rgba(0,0,0,.1)' } };

export default function ClientPage({ clientId, user, go }: { clientId: number; user: User; go: (h: string) => void }) {
  const client = useLoad(() => get<any>(`/api/clients/${clientId}`), [clientId]);
  const [tab, setTab] = useState('campaigns');
  const tabs = [
    { id: 'campaigns', label: 'Avaliações NR-1' }, { id: 'groups', label: 'Unidades e setores' },
    { id: 'abs', label: 'Absenteísmo / CID (apoio)' }, { id: 'actions', label: 'Plano de ação' },
    { id: 'interventions', label: 'Ações realizadas' }, { id: 'alerts', label: 'Alertas' },
  ];
  return (
    <div className="space-y-4">
      <button onClick={() => go('#/clients')} className="text-sm text-slate-500 hover:text-slate-800 flex items-center gap-1"><ArrowLeft className="w-4 h-4" />Clientes</button>
      <div>
        <h1 className="text-2xl font-bold text-slate-800">{client.data?.name ?? '…'}</h1>
        <p className="text-sm text-slate-500">{client.data?.segment || 'Segmento não informado'} · CNPJ {client.data?.cnpj || '—'} · {client.data?.totalEmployees} colaboradores</p>
      </div>
      <ErrorBox error={client.error} />
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      {tab === 'campaigns' && <Campaigns clientId={clientId} go={go} user={user} />}
      {tab === 'groups' && <Groups clientId={clientId} />}
      {tab === 'abs' && <Absenteeism clientId={clientId} user={user} />}
      {tab === 'actions' && <Actions clientId={clientId} />}
      {tab === 'interventions' && <Interventions clientId={clientId} />}
      {tab === 'alerts' && <Alerts clientId={clientId} />}
    </div>
  );
}

function Campaigns({ clientId, go, user }: { clientId: number; go: (h: string) => void; user: User }) {
  const list = useLoad(() => get<any[]>(`/api/clients/${clientId}/campaigns`), [clientId]);
  const instruments = useLoad(() => get<any[]>('/api/instruments'), []);
  const groups = useLoad(() => get<any[]>(`/api/clients/${clientId}/groups`), [clientId]);
  const [name, setName] = useState('');
  const [inst, setInst] = useState('');
  const [min, setMin] = useState(5);
  const act = useAction();
  const client = useLoad(() => get<any>(`/api/clients/${clientId}`), [clientId]);
  const preferred: string = client.data?.defaultInstrument ?? '';
  const selected = inst || preferred || (instruments.data?.[0] ? `${instruments.data[0].id}@${instruments.data[0].version}` : '');
  const canDecide = user.role !== 'consultant';
  const setPreferred = async (value: string) => { await act.run(() => patch(`/api/clients/${clientId}/default-instrument`, { instrument: value || null })); client.reload(); };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const [instrumentId, instrumentVersion] = selected.split('@');
    const r = await act.run(() => post<{ id: number }>(`/api/clients/${clientId}/campaigns`, { name, instrumentId, instrumentVersion, minGroupSize: min }));
    if (r) go(`#/clients/${clientId}/campaigns/${r.id}`);
  };

  return (
    <div className="space-y-6">
      {canDecide && (
        <Panel title="Instrumento preferencial deste cliente" info="Definido pelo responsável técnico. Vem pré-selecionado ao criar uma nova avaliação; ainda é possível escolher outro a cada avaliação.">
          <div className="flex gap-3 items-end flex-wrap">
            <Field label="Questionário">
              <select className={inputCls} value={preferred} onChange={(e) => setPreferred(e.target.value)}>
                <option value="">(nenhum — escolher a cada avaliação)</option>
                {instruments.data?.map((i) => <option key={`${i.id}@${i.version}`} value={`${i.id}@${i.version}`}>{i.name} v{i.version} ({i.status === 'validated' ? 'validado' : 'rascunho'})</option>)}
              </select>
            </Field>
            <a className="text-sm text-benesse-blue underline pb-2" href="#/instruments">Gerenciar instrumentos</a>
          </div>
        </Panel>
      )}
      <Panel title="Nova avaliação" info="Cada avaliação congela o instrumento, os grupos e o número de colaboradores usados, para que o relatório seja reproduzível.">
        {!groups.data?.length ? <p className="text-sm text-amber-700">Cadastre ao menos uma unidade/setor na aba "Unidades e setores" antes de criar uma avaliação.</p> : (
          <form onSubmit={create} className="grid md:grid-cols-4 gap-4 items-end">
            <Field label="Nome"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Avaliação psicossocial 2026" required minLength={2} /></Field>
            <Field label="Instrumento">
              <select className={inputCls} value={selected} onChange={(e) => setInst(e.target.value)}>
                {instruments.data?.map((i) => <option key={`${i.id}@${i.version}`} value={`${i.id}@${i.version}`}>{i.name} v{i.version} ({i.status === 'validated' ? 'validado' : 'rascunho'})</option>)}
              </select>
            </Field>
            <Field label="Mínimo de respondentes por grupo" hint="Grupos abaixo deste número não aparecem nos resultados (anonimato).">
              <input className={inputCls} type="number" min={3} value={min} onChange={(e) => setMin(Number(e.target.value))} />
            </Field>
            <div><Button type="submit" disabled={act.busy}>Criar avaliação</Button></div>
            <div className="md:col-span-4"><ErrorBox error={act.error} /></div>
          </form>
        )}
      </Panel>
      <Panel title="Avaliações">
        {!list.data?.length ? <Empty>Nenhuma avaliação criada.</Empty> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-400 border-b"><th className="pb-2">Nome</th><th>Status</th><th>Respostas</th><th>Laudo</th><th /></tr></thead>
            <tbody className="divide-y divide-slate-50">
              {list.data.map((c) => (
                <tr key={c.id}>
                  <td className="py-3 font-medium text-slate-800">{c.name}</td>
                  <td><Tag tone={c.status === 'open' ? 'green' : c.status === 'closed' ? 'blue' : 'slate'}>{STATUS_LABEL[c.status]}</Tag></td>
                  <td>{c.responses}</td>
                  <td>{c.signed ? <Tag tone="green">Assinado por {c.signedName}</Tag> : <Tag tone="amber">Não assinado</Tag>}</td>
                  <td className="text-right"><Button variant="ghost" onClick={() => go(`#/clients/${clientId}/campaigns/${c.id}`)}>Abrir</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}

function Groups({ clientId }: { clientId: number }) {
  const list = useLoad(() => get<any[]>(`/api/clients/${clientId}/groups`), [clientId]);
  const [f, setF] = useState({ unit: '', sector: '', headcount: 0 });
  const act = useAction();
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await act.run(() => post(`/api/clients/${clientId}/groups`, f))) { setF({ ...f, sector: '', headcount: 0 }); list.reload(); }
  };
  const total = list.data?.reduce((a, g) => a + g.headcount, 0) ?? 0;
  return (
    <div className="space-y-6">
      <Panel title="Adicionar unidade / setor" info="Os grupos definem a granularidade dos resultados. Evite grupos muito pequenos: abaixo do mínimo de respondentes eles ficam ocultos.">
        <form onSubmit={add} className="grid md:grid-cols-4 gap-4 items-end">
          <Field label="Unidade / filial"><input className={inputCls} value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} required /></Field>
          <Field label="Setor"><input className={inputCls} value={f.sector} onChange={(e) => setF({ ...f, sector: e.target.value })} required /></Field>
          <Field label="Colaboradores"><input className={inputCls} type="number" min={0} value={f.headcount} onChange={(e) => setF({ ...f, headcount: Number(e.target.value) || 0 })} /></Field>
          <div><Button type="submit" disabled={act.busy}><Plus className="w-4 h-4 inline mr-1" />Adicionar</Button></div>
          <div className="md:col-span-4"><ErrorBox error={act.error} /></div>
        </form>
      </Panel>
      <Panel title={`Grupos cadastrados (${total} colaboradores)`}>
        {!list.data?.length ? <Empty>Nenhum grupo.</Empty> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-400 border-b"><th className="pb-2">Unidade</th><th>Setor</th><th>Colaboradores</th><th /></tr></thead>
            <tbody className="divide-y divide-slate-50">
              {list.data.map((g) => (
                <tr key={g.id}>
                  <td className="py-2">{g.unit}</td><td>{g.sector}</td>
                  <td><input className="w-24 px-2 py-1 rounded border border-slate-200" type="number" min={0} defaultValue={g.headcount}
                    onBlur={async (e) => { const v = Number(e.target.value); if (v !== g.headcount) { await act.run(() => patch(`/api/groups/${g.id}`, { unit: g.unit, sector: g.sector, headcount: v })); list.reload(); } }} /></td>
                  <td className="text-right"><Button variant="danger" aria-label="Remover grupo" onClick={async () => { if (confirm('Remover este grupo?') && await act.run(() => del(`/api/groups/${g.id}`))) list.reload(); }}><Trash2 className="w-4 h-4" /></Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}

function Absenteeism({ clientId, user }: { clientId: number; user: User }) {
  const [unit, setUnit] = useState('');
  const [sector, setSector] = useState('');
  const groups = useLoad(() => get<any[]>(`/api/clients/${clientId}/groups`), [clientId]);
  const q = new URLSearchParams({ ...(unit && sector ? { unit, sector } : {}) }).toString();
  const abs = useLoad(() => get<any>(`/api/clients/${clientId}/absenteeism?${q}`), [clientId, q]);
  const batches = useLoad(() => get<any[]>(`/api/clients/${clientId}/import-batches`), [clientId]);
  const [csv, setCsv] = useState<{ name: string; text: string } | null>(null);
  const [preview, setPreview] = useState<any>(null);
  const act = useAction();

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) { act.setError('Use um arquivo .csv (no Excel: Salvar como → CSV).'); return; }
    const text = await file.text();
    setCsv({ name: file.name, text });
    const r = await act.run(() => post(`/api/clients/${clientId}/attestations/import`, { csv: text, filename: file.name, dryRun: true }));
    setPreview(r);
  };
  const commit = async () => {
    if (!csv) return;
    const r = await act.run(() => post(`/api/clients/${clientId}/attestations/import`, { csv: csv.text, filename: csv.name, dryRun: false }));
    if (r?.committed) { setCsv(null); setPreview(null); abs.reload(); batches.reload(); }
  };
  const pairs = groups.data?.map((g) => `${g.unit}|||${g.sector}`) ?? [];
  const s = abs.data?.summary;

  return (
    <div className="space-y-6">
      <Panel title="Importar atestados (CSV)" info="Indicador de apoio à avaliação. Colunas: ID Colaborador, Código CID, Data Início, Data Fim, Unidade, Setor. Não envie nomes nem CPF: arquivos com essas colunas são recusados.">
        <div className="space-y-3">
          <label className="flex items-center gap-3 p-4 border-2 border-dashed border-slate-200 rounded-xl cursor-pointer hover:border-benesse-green">
            <FileUp className="w-6 h-6 text-benesse-green" />
            <span className="text-sm text-slate-600">{csv ? csv.name : 'Selecionar arquivo .csv'}</span>
            <input type="file" accept=".csv,text/csv" className="sr-only" onChange={pick} />
          </label>
          <p className="text-xs text-slate-500">Os IDs são pseudonimizados no servidor (hash com segredo próprio) antes de salvar. CID é dado de saúde (LGPD, art. 11): importe apenas com base legal e finalidade definidas com o cliente.</p>
          <ErrorBox error={act.error} />
          {preview && (
            <div className="p-3 rounded-lg bg-slate-50 text-sm space-y-2">
              <p><strong>{preview.valid}</strong> de {preview.totalLines} linhas válidas{preview.errorCount ? <>, <strong className="text-red-600">{preview.errorCount}</strong> com erro</> : ''}.</p>
              {preview.errors.slice(0, 8).map((e: any, i: number) => <p key={i} className="text-red-600 text-xs">Linha {e.line}: {e.message}</p>)}
              {preview.warnings.slice(0, 5).map((w: string, i: number) => <p key={i} className="text-amber-700 text-xs">{w}</p>)}
              <Button onClick={commit} disabled={act.busy || preview.errorCount > 0 || !preview.valid}>Confirmar importação de {preview.valid} registros</Button>
              {preview.errorCount > 0 && <p className="text-xs text-slate-500">Corrija os erros no arquivo e selecione-o novamente.</p>}
            </div>
          )}
          {!!batches.data?.length && (
            <div className="text-xs text-slate-500 space-y-1">
              {batches.data.map((b) => (
                <div key={b.id} className="flex items-center gap-2">
                  <span>{fmtDate(b.createdAt)} — {b.filename} ({b.rows} registros)</span>
                  {user.role !== 'consultant' && <Button variant="danger" className="!py-0.5 !px-2 text-xs" onClick={async () => { if (confirm('Remover esta importação e seus registros?') && await act.run(() => del(`/api/clients/${clientId}/import-batches/${b.id}`))) { abs.reload(); batches.reload(); } }}>remover</Button>}
                </div>
              ))}
            </div>
          )}
        </div>
      </Panel>

      <div className="flex gap-3 items-end flex-wrap">
        <Field label="Filtrar por grupo">
          <select className={inputCls} value={unit && sector ? `${unit}|||${sector}` : ''} onChange={(e) => { const [u, s2] = e.target.value.split('|||'); setUnit(u ?? ''); setSector(s2 ?? ''); }}>
            <option value="">Toda a empresa</option>
            {pairs.map((p) => <option key={p} value={p}>{p.replace('|||', ' / ')}</option>)}
          </select>
        </Field>
      </div>
      <ErrorBox error={abs.error} />
      {abs.data?.suppressed && <Panel><Empty>Grupo com menos de {abs.data.minPeople} colaboradores afastados: dados ocultos para preservar a privacidade.</Empty></Panel>}
      {s && s.totalAttestations === 0 && <Panel><Empty>Nenhum atestado importado.</Empty></Panel>}
      {s && s.totalAttestations > 0 && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              ['Atestados', s.totalAttestations], ['Dias perdidos', s.daysLost],
              ['Taxa de absenteísmo', s.absenteeismRate != null ? `${s.absenteeismRate}%` : '—'], ['Saúde mental (CID F) entre os médicos', `${s.mentalHealthSharePct}%`],
            ].map(([t, v]) => <div key={t as string} className="bg-white p-5 rounded-2xl border border-slate-100 card-shadow"><p className="text-xs text-slate-500">{t}</p><p className="text-2xl font-bold text-slate-900 mt-1">{v}</p></div>)}
          </div>
          <div className="grid lg:grid-cols-2 gap-6">
            <Panel title="Evolução mensal">
              <div className="h-64"><ResponsiveContainer><LineChart data={s.byMonth}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" /><XAxis dataKey="month" /><YAxis allowDecimals={false} /><Tooltip {...tip} /><Legend />
                <Line isAnimationActive={false} name="Atestados" dataKey="attestations" stroke="#8CC63F" strokeWidth={3} /><Line isAnimationActive={false} name="Dias perdidos" dataKey="daysLost" stroke="#2E3192" strokeWidth={3} /></LineChart></ResponsiveContainer></div>
            </Panel>
            <Panel title="Atestados por CID" info="CIDs com menos de 3 ocorrências são agrupados em 'Outros' para não expor casos individuais.">
              <div className="h-64"><ResponsiveContainer><BarChart data={s.byCid} layout="vertical"><CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" /><XAxis type="number" allowDecimals={false} /><YAxis type="category" dataKey="cid" width={150} tick={{ fontSize: 12 }} /><Tooltip {...tip} /><Bar isAnimationActive={false} dataKey="attestations" name="Atestados" fill="#8CC63F" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></div>
            </Panel>
          </div>
          <Panel title="Por unidade / setor" info="Setores com menos de 5 colaboradores afastados são ocultados.">
            <table className="w-full text-sm"><thead><tr className="text-left text-slate-400 border-b"><th className="pb-2">Unidade / setor</th><th>Colaboradores</th><th>Atestados</th><th>Dias perdidos</th></tr></thead>
              <tbody className="divide-y divide-slate-50">{abs.data.bySector.map((r: any, i: number) => (
                <tr key={i}><td className="py-2">{r.unit} / {r.sector}</td>{r.suppressed ? <td colSpan={3} className="text-slate-400 italic">oculto (menos de 5 pessoas)</td> : <><td>{r.people}</td><td>{r.attestations}</td><td>{r.daysLost}</td></>}</tr>))}</tbody></table>
          </Panel>
          <Panel title="Recorrência" info="Colaboradores com 2+ afastamentos pelo mesmo CID em 180 dias. Casos individuais não são exibidos.">
            <p className="text-sm text-slate-600">{abs.data.recurrence.employeesWithRecurrence} colaborador(es) com recorrência. {abs.data.recurrence.byCid.length ? 'Por CID: ' + abs.data.recurrence.byCid.map((r: any) => `${r.cid} (${r.employees})`).join(', ') : 'Nenhum CID com 3 ou mais colaboradores em recorrência.'}</p>
          </Panel>
        </>
      )}
    </div>
  );
}

function Actions({ clientId }: { clientId: number }) {
  const list = useLoad(() => get<any[]>(`/api/clients/${clientId}/actions`), [clientId]);
  const [f, setF] = useState({ what: '', why: '', who: '', whereText: '', dueOn: '', how: '', howMuch: '', indicator: '' });
  const act = useAction();
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await act.run(() => post(`/api/clients/${clientId}/actions`, { ...f, dueOn: f.dueOn || null }))) { setF({ what: '', why: '', who: '', whereText: '', dueOn: '', how: '', howMuch: '', indicator: '' }); list.reload(); }
  };
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="space-y-6">
      <Panel title="Nova ação (5W2H)" info="Plano de ação do PGR: O quê, Por quê, Quem, Onde, Quando, Como, Quanto. Inclua um indicador para medir a efetividade.">
        <form onSubmit={add} className="grid md:grid-cols-3 gap-4">
          <div className="md:col-span-3"><Field label="O quê (ação)"><input className={inputCls} value={f.what} onChange={set('what')} required minLength={2} /></Field></div>
          <Field label="Por quê (risco/justificativa)"><input className={inputCls} value={f.why} onChange={set('why')} /></Field>
          <Field label="Quem (responsável)"><input className={inputCls} value={f.who} onChange={set('who')} /></Field>
          <Field label="Onde"><input className={inputCls} value={f.whereText} onChange={set('whereText')} /></Field>
          <Field label="Quando (prazo)"><input className={inputCls} type="date" value={f.dueOn} onChange={set('dueOn')} /></Field>
          <Field label="Como"><input className={inputCls} value={f.how} onChange={set('how')} /></Field>
          <Field label="Quanto (custo)"><input className={inputCls} value={f.howMuch} onChange={set('howMuch')} /></Field>
          <div className="md:col-span-2"><Field label="Indicador de efetividade"><input className={inputCls} value={f.indicator} onChange={set('indicator')} placeholder="Ex.: reduzir % de expostos em Demandas de 45% para 30%" /></Field></div>
          <div className="flex items-end"><Button type="submit" disabled={act.busy}>Adicionar ação</Button></div>
          <div className="md:col-span-3"><ErrorBox error={act.error} /></div>
        </form>
      </Panel>
      <Panel title="Plano de ação">
        {!list.data?.length ? <Empty>Nenhuma ação.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-left text-slate-400 border-b"><th className="pb-2">Ação</th><th>Responsável</th><th>Prazo</th><th>Indicador</th><th>Status</th><th /></tr></thead>
            <tbody className="divide-y divide-slate-50">{list.data.map((a) => (
              <tr key={a.id}>
                <td className="py-2 pr-3"><div className="font-medium text-slate-800">{a.what}</div><div className="text-xs text-slate-500">{a.why}</div></td>
                <td>{a.who || '—'}</td><td>{fmtDate(a.dueOn)}</td><td className="text-xs text-slate-500 max-w-xs">{a.indicator || '—'}</td>
                <td><select className="px-2 py-1 rounded border border-slate-200 text-xs" value={a.status} onChange={async (e) => { await act.run(() => patch(`/api/actions/${a.id}`, { status: e.target.value })); list.reload(); }}>
                  {Object.entries(ACTION_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
                <td className="text-right"><Button variant="danger" aria-label="Excluir ação" onClick={async () => { if (confirm('Excluir esta ação?')) { await act.run(() => del(`/api/actions/${a.id}`)); list.reload(); } }}><Trash2 className="w-4 h-4" /></Button></td>
              </tr>))}</tbody></table></div>
        )}
      </Panel>
    </div>
  );
}

function Interventions({ clientId }: { clientId: number }) {
  const list = useLoad(() => get<any[]>(`/api/clients/${clientId}/interventions`), [clientId]);
  const groups = useLoad(() => get<any[]>(`/api/clients/${clientId}/groups`), [clientId]);
  const [f, setF] = useState({ group: '', type: 'Ginástica laboral', heldOn: new Date().toISOString().slice(0, 10), participants: 0, modality: 'Presencial' });
  const act = useAction();
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const [unit, sector] = (f.group || `${groups.data?.[0]?.unit}|||${groups.data?.[0]?.sector}`).split('|||');
    if (await act.run(() => post(`/api/clients/${clientId}/interventions`, { unit, sector, type: f.type, heldOn: f.heldOn, participants: f.participants, modality: f.modality }))) list.reload();
  };
  return (
    <div className="space-y-6">
      <Panel title="Registrar ação realizada" info="Ginástica laboral, quick massage, rodas de conversa etc. Alimenta o alerta de baixa adesão e o relatório de efetividade.">
        <form onSubmit={add} className="grid md:grid-cols-5 gap-4 items-end">
          <Field label="Grupo"><select className={inputCls} value={f.group} onChange={(e) => setF({ ...f, group: e.target.value })}>{groups.data?.map((g) => <option key={g.id} value={`${g.unit}|||${g.sector}`}>{g.unit} / {g.sector}</option>)}</select></Field>
          <Field label="Tipo"><input className={inputCls} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} required /></Field>
          <Field label="Data"><input className={inputCls} type="date" value={f.heldOn} onChange={(e) => setF({ ...f, heldOn: e.target.value })} required /></Field>
          <Field label="Participantes"><input className={inputCls} type="number" min={0} value={f.participants} onChange={(e) => setF({ ...f, participants: Number(e.target.value) || 0 })} /></Field>
          <div><Button type="submit" disabled={act.busy || !groups.data?.length}>Registrar</Button></div>
          <div className="md:col-span-5"><ErrorBox error={act.error} /></div>
        </form>
      </Panel>
      <Panel title="Ações realizadas">
        {!list.data?.length ? <Empty>Nenhuma ação registrada.</Empty> : (
          <table className="w-full text-sm"><thead><tr className="text-left text-slate-400 border-b"><th className="pb-2">Data</th><th>Tipo</th><th>Grupo</th><th>Participantes</th><th>Modalidade</th><th /></tr></thead>
            <tbody className="divide-y divide-slate-50">{list.data.map((i) => (
              <tr key={i.id}><td className="py-2">{fmtDate(i.heldOn)}</td><td>{i.type}</td><td>{i.unit} / {i.sector}</td><td>{i.participants}</td><td>{i.modality}</td>
                <td className="text-right"><Button variant="danger" aria-label="Excluir" onClick={async () => { if (confirm('Excluir?')) { await act.run(() => del(`/api/interventions/${i.id}`)); list.reload(); } }}><Trash2 className="w-4 h-4" /></Button></td></tr>))}</tbody></table>
        )}
      </Panel>
    </div>
  );
}

function Alerts({ clientId }: { clientId: number }) {
  const { data, loading, error } = useLoad(() => get<any[]>(`/api/clients/${clientId}/alerts`), [clientId]);
  return (
    <Panel title="Alertas" info="Calculados a partir dos atestados e ações registrados (nada é fixo): aumento de incidência por CID (90 dias vs. 90 anteriores), recorrência e baixa adesão.">
      <ErrorBox error={error} />
      {loading ? <Empty>Carregando…</Empty> : !data?.length ? <Empty>Nenhum alerta ativo.</Empty> : (
        <ul className="space-y-2">{data.map((a, i) => (
          <li key={i} className="flex items-center gap-3 p-3 rounded-lg bg-slate-50 text-sm">
            <Badge band={a.priority === 'alta' ? 'critico' : a.priority === 'media' ? 'moderado' : 'baixo'}>{a.priority}</Badge><span>{a.message}</span>
          </li>))}</ul>
      )}
    </Panel>
  );
}
