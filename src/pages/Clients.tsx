import React, { useState } from 'react';
import { Building2, Plus } from 'lucide-react';
import { get, post } from '../api';
import { Button, Empty, ErrorBox, Field, inputCls, Panel, useAction, useLoad } from '../ui';

export default function Clients({ go }: { go: (h: string) => void }) {
  const { data, error, loading, reload } = useLoad(() => get<any[]>('/api/clients'), []);
  const [show, setShow] = useState(false);
  const [f, setF] = useState({ name: '', cnpj: '', segment: '', totalEmployees: 0 });
  const act = useAction();

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await act.run(() => post<{ id: number }>('/api/clients', f));
    if (r) { setShow(false); setF({ name: '', cnpj: '', segment: '', totalEmployees: 0 }); reload(); go(`#/clients/${r.id}`); }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <p className="text-sm text-slate-500">Empresas atendidas. Cada cliente tem suas unidades/setores, avaliações NR-1, plano de ação e indicadores.</p>
        <Button onClick={() => setShow((s) => !s)}><Plus className="w-4 h-4 inline mr-1" />Novo cliente</Button>
      </div>
      {show && (
        <Panel title="Novo cliente">
          <form onSubmit={create} className="grid md:grid-cols-4 gap-4 items-end">
            <Field label="Razão social / nome"><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required minLength={2} /></Field>
            <Field label="CNPJ"><input className={inputCls} value={f.cnpj} onChange={(e) => setF({ ...f, cnpj: e.target.value })} placeholder="00.000.000/0000-00" /></Field>
            <Field label="Segmento"><input className={inputCls} value={f.segment} onChange={(e) => setF({ ...f, segment: e.target.value })} placeholder="Ex.: Indústria" /></Field>
            <Field label="Nº de colaboradores"><input className={inputCls} type="number" min={0} value={f.totalEmployees} onChange={(e) => setF({ ...f, totalEmployees: Number(e.target.value) || 0 })} /></Field>
            <div className="md:col-span-4 flex gap-2 items-center">
              <Button type="submit" disabled={act.busy}>Criar</Button>
              <ErrorBox error={act.error} />
            </div>
          </form>
        </Panel>
      )}
      <ErrorBox error={error} />
      {loading ? <Empty>Carregando…</Empty> : !data?.length ? <Empty>Nenhum cliente cadastrado ainda.</Empty> : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.map((c) => (
            <button key={c.id} onClick={() => go(`#/clients/${c.id}`)} className="text-left bg-white p-5 rounded-2xl border border-slate-100 card-shadow hover:border-benesse-green transition-colors">
              <Building2 className="w-6 h-6 text-benesse-green mb-3" />
              <div className="font-bold text-slate-800">{c.name}</div>
              <div className="text-xs text-slate-500 mt-1">{c.segment || 'Segmento não informado'} · {c.totalEmployees} colaboradores</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
