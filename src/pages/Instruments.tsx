import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, BadgeCheck, Copy, Download, FileUp, Plus, Trash2 } from 'lucide-react';
import { del, get, post, put, type User } from '../api';
import { itemsFromCsvRows, slugify, validateInstrument, type Instrument } from '../../shared/instrument';
import { parseCsv } from '../../shared/csv';
import { ITEMS_CSV_TEMPLATE } from '../../shared/templates';
import { Button, Empty, ErrorBox, Field, inputCls, Panel, Tag, useAction, useLoad } from '../ui';

export default function Instruments({ user }: { user: User }) {
  const list = useLoad(() => get<any[]>('/api/instruments'), []);
  const lib = useLoad(() => get<{ templates: any[]; references: any[] }>('/api/instrument-templates'), []);
  const [editing, setEditing] = useState<{ id: string; version: string; editable: boolean } | null>(null);
  const [tpl, setTpl] = useState<{ templateId: string; id: string; name: string; version: string } | null>(null);
  const act = useAction();
  const canEdit = user.role !== 'consultant';

  if (editing) {
    return <Editor key={`${editing.id}@${editing.version}`} {...editing} canEdit={canEdit} user={user}
      onClose={() => { setEditing(null); list.reload(); }} onOpen={(id, version) => { list.reload(); setEditing({ id, version, editable: true }); }} />;
  }

  const validate = async (i: any) => {
    if (!confirm(`Validar "${i.name}" v${i.version}? Você atesta que o instrumento foi revisado e é adequado para uso em laudos.`)) return;
    if (await act.run(() => post(`/api/instruments/${i.id}/${i.version}/validate`))) list.reload();
  };
  const duplicate = async (i: any) => {
    const version = prompt('Versão da cópia (ex.: 1.1.0):', bump(i.version));
    if (!version) return;
    const r = await act.run(() => post<{ id: string; version: string }>(`/api/instruments/${i.id}/${i.version}/clone`, { version }));
    if (r) { list.reload(); setEditing({ id: r.id, version: r.version, editable: true }); }
  };
  const remove = async (i: any) => {
    if (confirm(`Excluir "${i.name}" v${i.version}?`) && await act.run(() => del(`/api/instruments/${i.id}/${i.version}`))) list.reload();
  };
  const createFromTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tpl) return;
    const r = await act.run(() => post<{ id: string; version: string }>('/api/instruments/from-template', tpl));
    if (r) { setTpl(null); list.reload(); setEditing({ id: r.id, version: r.version, editable: true }); }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-800">Instrumentos de avaliação</h1>
      <p className="text-sm text-slate-500 max-w-3xl">Escolha, adapte e valide o questionário de cada cliente. Instrumentos já usados em avaliação ficam congelados: para alterá-los, duplique como nova versão. Toda edição remove a validação anterior.</p>
      <ErrorBox error={act.error} />

      <Panel title="Instrumentos cadastrados">
        {!list.data?.length ? <Empty>Nenhum.</Empty> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-400 border-b"><th className="pb-2">Nome</th><th>Versão</th><th>Status</th><th>Usado em</th><th /></tr></thead>
            <tbody className="divide-y divide-slate-50">{list.data.map((i) => (
              <tr key={`${i.id}@${i.version}`}>
                <td className="py-2"><div>{i.name}</div><div className="text-[11px] text-slate-400 font-mono">{i.id}</div></td><td>{i.version}</td>
                <td>{i.status === 'validated' ? <Tag tone="green">Validado</Tag> : <Tag tone="amber">Rascunho</Tag>}</td>
                <td>{i.usedBy ? `${i.usedBy} avaliação(ões)` : '—'}</td>
                <td className="text-right whitespace-nowrap space-x-1">
                  <Button variant="ghost" onClick={() => setEditing({ id: i.id, version: i.version, editable: i.editable })}>{canEdit && i.editable ? 'Editar' : 'Ver'}</Button>
                  {canEdit && <Button variant="ghost" aria-label="Duplicar" onClick={() => duplicate(i)}><Copy className="w-4 h-4" /></Button>}
                  {user.role === 'psychologist' && i.status !== 'validated' && <Button variant="outline" onClick={() => validate(i)}><BadgeCheck className="w-4 h-4 inline mr-1" />Validar</Button>}
                  {canEdit && i.editable && <Button variant="danger" aria-label="Excluir" onClick={() => remove(i)}><Trash2 className="w-4 h-4" /></Button>}
                </td>
              </tr>))}</tbody>
          </table>
        )}
      </Panel>

      {canEdit && (
        <Panel title="Biblioteca de modelos" info="Cada modelo vira um rascunho próprio, totalmente editável. Nenhum modelo vem validado.">
          <div className="grid md:grid-cols-3 gap-4">
            {lib.data?.templates.map((t) => (
              <div key={t.id} className="border border-slate-100 rounded-xl p-4 flex flex-col gap-2">
                <div className="font-bold text-slate-800 text-sm">{t.name}</div>
                <div className="text-xs text-slate-500">{t.summary}</div>
                <div className="text-[11px] text-slate-400">{plural(t.items, 'item', 'itens')} · {plural(t.dimensions, 'dimensão', 'dimensões')}</div>
                <ul className="text-[11px] text-amber-700 list-disc pl-4 space-y-0.5">{t.notes.map((n: string, k: number) => <li key={k}>{n}</li>)}</ul>
                <Button className="mt-auto" variant="outline" onClick={() => setTpl({ templateId: t.id, id: slugify(t.id, 'instrumento').replace(/_/g, '-') + '-cliente', name: t.name, version: '0.1.0' })}>Usar este modelo</Button>
              </div>))}
          </div>
          {tpl && (
            <form onSubmit={createFromTemplate} className="mt-4 p-4 bg-slate-50 rounded-xl grid md:grid-cols-4 gap-3 items-end">
              <div className="md:col-span-2"><Field label="Nome"><input className={inputCls} value={tpl.name} onChange={(e) => setTpl({ ...tpl, name: e.target.value })} required minLength={2} /></Field></div>
              <Field label="Identificador" hint="minúsculas, números e hífen"><input className={inputCls} value={tpl.id} onChange={(e) => setTpl({ ...tpl, id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} required minLength={3} /></Field>
              <Field label="Versão"><input className={inputCls} value={tpl.version} onChange={(e) => setTpl({ ...tpl, version: e.target.value })} required /></Field>
              <div className="md:col-span-4 flex gap-2"><Button type="submit" disabled={act.busy}>Criar rascunho e editar</Button><Button type="button" variant="ghost" onClick={() => setTpl(null)}>Cancelar</Button></div>
            </form>
          )}
        </Panel>
      )}

      <Panel title="Outros instrumentos usados no mercado (referência)" info="Sem itens incluídos: obtenha a versão licenciada/validada na fonte e importe via CSV no editor. Informações resumidas — confirmar nas fontes oficiais.">
        <div className="grid md:grid-cols-2 gap-4">
          {lib.data?.references.map((r) => (
            <div key={r.name} className="text-sm"><div className="font-semibold text-slate-800">{r.name}</div><div className="text-slate-600">{r.about}</div><div className="text-xs text-amber-700 mt-1">{r.caveats}</div></div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const bump = (v: string) => { const m = v.match(/^(\d+)\.(\d+)\.(\d+)$/); return m ? `${m[1]}.${Number(m[2]) + 1}.0` : `${v}-b`; };

function download(name: string, text: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
  a.download = name; a.click(); URL.revokeObjectURL(a.href);
}

function Editor({ id, version, editable, canEdit, user, onClose, onOpen }: {
  id: string; version: string; editable: boolean; canEdit: boolean; user: User; onClose: () => void; onOpen: (id: string, v: string) => void;
}) {
  const loaded = useLoad(() => get<Instrument>(`/api/instruments/${id}/${version}`), [id, version]);
  const [d, setD] = useState<Instrument | null>(null);
  const [newVersion, setNewVersion] = useState(bump(version));
  const [importMsg, setImportMsg] = useState<string[]>([]);
  const act = useAction();
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (loaded.data) setD(structuredClone(loaded.data)); }, [loaded.data]);

  const readOnly = !canEdit || !editable;
  const check = useMemo(() => (d ? validateInstrument({ ...d, status: 'draft' }) : null), [d]);
  if (loaded.error) return <ErrorBox error={loaded.error} />;
  if (!d) return <Empty>Carregando…</Empty>;
  const errors = check && !check.ok ? check.errors : [];
  const set = (patch: Partial<Instrument>) => { setSaved(false); setD({ ...d, ...patch }); };

  const setDim = (idx: number, patch: object) => set({ dimensions: d.dimensions.map((x, k) => (k === idx ? { ...x, ...patch } : x)) });
  const addDim = () => {
    let n = d.dimensions.length + 1; let did = `dimensao${n}`;
    while (d.dimensions.some((x) => x.id === did)) did = `dimensao${++n}`;
    set({ dimensions: [...d.dimensions, { id: did, name: `Dimensão ${n}`, description: '', defaultSeverity: 3 }] });
  };
  const removeDim = (idx: number) => set({ dimensions: d.dimensions.filter((_, k) => k !== idx) });
  const nextItemId = (items: Instrument['items'], dimId: string) => {
    const base = slugify(dimId, 'it').slice(0, 6); let n = items.length + 1; let iid = `${base}${n}`;
    while (items.some((x) => x.id === iid)) iid = `${base}${++n}`;
    return iid;
  };
  const addItem = () => set({ items: [...d.items, { id: nextItemId(d.items, d.dimensions[0]?.id ?? 'it'), dimension: d.dimensions[0]?.id ?? '', text: '', polarity: 'protective' as const }] });
  const setItem = (idx: number, patch: object) => set({ items: d.items.map((x, k) => (k === idx ? { ...x, ...patch } : x)) });
  const moveItem = (idx: number, dir: -1 | 1) => {
    const j = idx + dir; if (j < 0 || j >= d.items.length) return;
    const items = [...d.items]; [items[idx], items[j]] = [items[j], items[idx]]; set({ items });
  };

  const importCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    const rows = parseCsv(await file.text());
    const r = itemsFromCsvRows(rows, d.dimensions, d.scaleLabels.length);
    if (r.errors.length) { setImportMsg(r.errors.slice(0, 10)); return; }
    const items = [...d.items];
    for (const it of r.items) items.push({ ...it, id: nextItemId(items, it.dimension) });
    set({ dimensions: [...d.dimensions, ...r.dimensions], items });
    setImportMsg([`${r.items.length} item(ns) e ${r.dimensions.length} dimensão(ões) nova(s) importados. Revise a severidade padrão das novas dimensões.`]);
  };

  const body = () => ({ ...d, status: 'draft' });
  const save = async () => { if (await act.run(() => put(`/api/instruments/${id}/${version}`, body()))) { setSaved(true); loaded.reload(); } };
  const saveAsNew = async () => {
    const r = await act.run(() => post('/api/instruments', { ...body(), version: newVersion }));
    if (r) onOpen(d.id, newVersion);
  };
  const validate = async () => {
    if (!confirm('Validar este instrumento? Você atesta que ele foi revisado e é adequado para uso em laudos.')) return;
    if (await act.run(() => post(`/api/instruments/${id}/${version}/validate`))) { loaded.reload(); }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center flex-wrap gap-2">
        <div>
          <button onClick={onClose} className="text-sm text-slate-500 hover:text-slate-800">← Instrumentos</button>
          <h1 className="text-2xl font-bold text-slate-800">{d.name} <span className="text-base font-normal text-slate-400">v{version}</span></h1>
          <p className="text-xs text-slate-500 flex gap-2 items-center mt-1">
            {loaded.data?.status === 'validated' ? <Tag tone="green">Validado{loaded.data.validatedBy ? ` por ${loaded.data.validatedBy}` : ''}</Tag> : <Tag tone="amber">Rascunho</Tag>}
            {readOnly && <Tag>{canEdit ? 'Somente leitura: já usado em avaliação — salve como nova versão para alterar' : 'Somente leitura'}</Tag>}
          </p>
        </div>
        <div className="flex gap-2 items-center">
          {user.role === 'psychologist' && loaded.data?.status !== 'validated' && !saved && <Button variant="outline" onClick={validate}><BadgeCheck className="w-4 h-4 inline mr-1" />Validar</Button>}
          {!readOnly && <Button onClick={save} disabled={act.busy || errors.length > 0}>Salvar</Button>}
        </div>
      </div>
      {saved && <p className="text-sm text-emerald-700">Salvo. A validação anterior (se houver) foi removida.</p>}
      <ErrorBox error={act.error} />
      {errors.length > 0 && !readOnly && <div role="alert" className="p-3 rounded-lg bg-amber-50 text-amber-800 text-sm space-y-1"><strong>Corrija antes de salvar:</strong>{errors.slice(0, 8).map((e, i) => <div key={i}>• {e}</div>)}</div>}

      <Panel title="Dados gerais">
        <div className="grid md:grid-cols-2 gap-4">
          <Field label="Nome"><input className={inputCls} disabled={readOnly} value={d.name} onChange={(e) => set({ name: e.target.value })} /></Field>
          <Field label="Identificador (fixo)"><input className={inputCls} disabled value={d.id} /></Field>
          <div className="md:col-span-2"><Field label="Descrição / fonte / observações"><textarea className={inputCls} rows={3} disabled={readOnly} value={d.description} onChange={(e) => set({ description: e.target.value })} /></Field></div>
        </div>
      </Panel>

      <Panel title="Escala de resposta e pontos de corte" info="Escala padrão do instrumento (um rótulo por linha, do menor para o maior). Os pontos de corte (0–100, maior = mais risco) definem as faixas moderado/alto/crítico e quem conta como 'exposto'.">
        <div className="grid md:grid-cols-2 gap-6">
          <Field label="Rótulos da escala (um por linha)"><textarea className={inputCls} rows={6} disabled={readOnly} value={d.scaleLabels.join('\n')} onChange={(e) => set({ scaleLabels: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) })} /></Field>
          <div className="grid grid-cols-2 gap-3 content-start">
            {(['moderate', 'high', 'critical', 'exposed'] as const).map((k) => (
              <Field key={k} label={{ moderate: 'Moderado a partir de', high: 'Alto a partir de', critical: 'Crítico a partir de', exposed: 'Exposto a partir de' }[k]}>
                <input className={inputCls} type="number" min={0} max={100} step={0.5} disabled={readOnly} value={d.cutoffs[k]} onChange={(e) => set({ cutoffs: { ...d.cutoffs, [k]: Number(e.target.value) } })} />
              </Field>))}
            <p className="col-span-2 text-[11px] text-amber-700">Pontos de corte devem ser definidos/justificados pelo(a) psicólogo(a); valores de referência internacionais não se transferem automaticamente ao Brasil.</p>
          </div>
        </div>
      </Panel>

      <Panel title={`Dimensões (${d.dimensions.length})`} actions={!readOnly && <Button variant="outline" onClick={addDim}><Plus className="w-4 h-4 inline mr-1" />Dimensão</Button>}>
        <div className="space-y-3">{d.dimensions.map((dim, idx) => {
          const used = d.items.filter((it) => it.dimension === dim.id).length;
          return (
            <div key={dim.id} className="grid md:grid-cols-[1fr_2fr_110px_auto] gap-3 items-end border-b border-slate-50 pb-3">
              <Field label={`Nome (${plural(used, 'item', 'itens')})`}><input className={inputCls} disabled={readOnly} value={dim.name} onChange={(e) => setDim(idx, { name: e.target.value })} /></Field>
              <Field label="Descrição"><input className={inputCls} disabled={readOnly} value={dim.description} onChange={(e) => setDim(idx, { description: e.target.value })} /></Field>
              <Field label="Severidade padrão"><select className={inputCls} disabled={readOnly} value={dim.defaultSeverity} onChange={(e) => setDim(idx, { defaultSeverity: Number(e.target.value) })}>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></Field>
              {!readOnly && <Button variant="danger" aria-label="Remover dimensão" disabled={used > 0} title={used > 0 ? 'Mova ou remova os itens antes' : ''} onClick={() => removeDim(idx)}><Trash2 className="w-4 h-4" /></Button>}
            </div>);
        })}</div>
      </Panel>

      <Panel title={`Itens (${d.items.length})`} info="Polaridade 'risco': concordar/mais frequência = mais risco (ex.: prazos impossíveis). 'Protetivo': concordar = menos risco (ex.: apoio da chefia). Escala própria é opcional e deve ter o mesmo nº de pontos."
        actions={!readOnly && <>
          <Button variant="outline" onClick={() => download('modelo-itens.csv', ITEMS_CSV_TEMPLATE)}><Download className="w-4 h-4 inline mr-1" />Modelo CSV</Button>
          <label className="px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"><FileUp className="w-4 h-4 inline mr-1" />Importar itens (CSV)<input type="file" accept=".csv,text/csv" className="sr-only" onChange={importCsv} /></label>
          <Button variant="outline" onClick={addItem}><Plus className="w-4 h-4 inline mr-1" />Item</Button></>}>
        {importMsg.length > 0 && <div className="mb-3 p-3 rounded-lg bg-slate-50 text-sm space-y-1">{importMsg.map((m, i) => <div key={i}>{m}</div>)}</div>}
        <div className="space-y-3">{d.items.map((it, idx) => (
          <div key={it.id} className="grid md:grid-cols-[28px_3fr_1.4fr_1fr_auto] gap-3 items-start border-b border-slate-50 pb-3">
            <span className="text-xs text-slate-400 pt-2">{idx + 1}</span>
            <textarea className={inputCls} rows={2} disabled={readOnly} aria-label={`Texto do item ${idx + 1}`} value={it.text} onChange={(e) => setItem(idx, { text: e.target.value })} />
            <select className={inputCls} disabled={readOnly} aria-label="Dimensão" value={it.dimension} onChange={(e) => setItem(idx, { dimension: e.target.value })}>{d.dimensions.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
            <select className={inputCls} disabled={readOnly} aria-label="Polaridade" value={it.polarity} onChange={(e) => setItem(idx, { polarity: e.target.value })}><option value="risk">Risco</option><option value="protective">Protetivo</option></select>
            {!readOnly && <div className="flex gap-1">
              <Button variant="ghost" aria-label="Subir" onClick={() => moveItem(idx, -1)}><ArrowUp className="w-4 h-4" /></Button>
              <Button variant="ghost" aria-label="Descer" onClick={() => moveItem(idx, 1)}><ArrowDown className="w-4 h-4" /></Button>
              <Button variant="danger" aria-label="Remover item" onClick={() => set({ items: d.items.filter((_, k) => k !== idx) })}><Trash2 className="w-4 h-4" /></Button></div>}
            <div className="md:col-start-2 md:col-span-3">
              {it.scaleLabels ? (
                <div className="flex gap-2 items-center"><input className={inputCls} disabled={readOnly} aria-label="Escala própria" value={it.scaleLabels.join(' | ')} onChange={(e) => setItem(idx, { scaleLabels: e.target.value.split('|').map((x) => x.trim()) })} />
                  {!readOnly && <Button variant="ghost" onClick={() => setItem(idx, { scaleLabels: undefined })}>usar escala do instrumento</Button>}</div>
              ) : !readOnly ? <button className="text-[11px] text-benesse-blue underline" onClick={() => setItem(idx, { scaleLabels: [...d.scaleLabels] })}>definir escala própria para este item</button> : null}
            </div>
          </div>))}</div>
      </Panel>

      {canEdit && readOnly && (
        <Panel title="Salvar como nova versão" info="Instrumentos já usados em avaliação não podem ser alterados. Crie uma nova versão com as mudanças.">
          <p className="text-sm text-slate-500 mb-3">Para alterar, duplique pela lista de instrumentos (botão de cópia).</p>
        </Panel>
      )}
      {canEdit && !readOnly && (
        <Panel title="Salvar como nova versão" info="Cria uma cópia com as alterações atuais como outra versão (rascunho), mantendo esta intacta.">
          <div className="flex gap-3 items-end"><Field label="Nova versão"><input className={inputCls} value={newVersion} onChange={(e) => setNewVersion(e.target.value)} /></Field>
            <Button variant="outline" onClick={saveAsNew} disabled={act.busy || errors.length > 0 || !newVersion.trim()}>Salvar como nova versão</Button></div>
        </Panel>
      )}
    </div>
  );
}
