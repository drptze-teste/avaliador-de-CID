import React, { useState } from 'react';
import { Bar, BarChart, Cell, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowLeft, Copy, Printer, Sparkles, Trash2 } from 'lucide-react';
import { BAND_COLOR, BAND_LABEL, del, fmtDate, get, patch, post, STATUS_LABEL, type User } from '../api';
import { Badge, Button, Empty, ErrorBox, Field, inputCls, Panel, Tabs, Tag, useAction, useLoad } from '../ui';
import ReportView, { REPORT_KINDS } from './Report';

export default function CampaignPage({ clientId, campaignId, user, go }: { clientId: number; campaignId: number; user: User; go: (h: string) => void }) {
  const camp = useLoad(() => get<any>(`/api/campaigns/${campaignId}`), [campaignId]);
  const [tab, setTab] = useState('collect');
  const c = camp.data;
  const tabs = [{ id: 'collect', label: '1. Coleta' }, { id: 'results', label: '2. Resultados' }, { id: 'risks', label: '3. Inventário de riscos' }, { id: 'report', label: '4. Relatórios e laudo' }];
  return (
    <div className="space-y-4">
      <button onClick={() => go(`#/clients/${clientId}`)} className="text-sm text-slate-500 hover:text-slate-800 flex items-center gap-1 no-print"><ArrowLeft className="w-4 h-4" />Voltar ao cliente</button>
      <div className="no-print">
        <h1 className="text-2xl font-bold text-slate-800">{c?.name ?? '…'}</h1>
        {c && <p className="text-sm text-slate-500 flex gap-2 items-center flex-wrap mt-1">
          <Tag tone={c.status === 'open' ? 'green' : c.status === 'closed' ? 'blue' : 'slate'}>{STATUS_LABEL[c.status]}</Tag>
          <span>{c.instrument}</span>
          {c.signed ? <Tag tone="green">Assinado por {c.signedName} ({c.signedRegistry})</Tag> : <Tag tone="amber">Laudo não assinado</Tag>}
        </p>}
      </div>
      <ErrorBox error={camp.error} />
      <Tabs tabs={tabs} active={tab} onChange={setTab} />
      {c && tab === 'collect' && <Collect c={c} reload={camp.reload} />}
      {c && tab === 'results' && <Results campaignId={campaignId} />}
      {c && tab === 'risks' && <Risks campaignId={campaignId} clientId={clientId} locked={c.signed} />}
      {c && tab === 'report' && <ReportTab c={c} clientId={clientId} user={user} reload={camp.reload} />}
    </div>
  );
}

function Collect({ c, reload }: { c: any; reload: () => void }) {
  const act = useAction();
  const [issued, setIssued] = useState<{ group: string; codes: string[] }[]>([]);
  const [qty, setQty] = useState<Record<number, number>>({});
  const setStatus = (status: string) => act.run(async () => { await patch(`/api/campaigns/${c.id}`, { status }); reload(); });
  const gen = async (g: any) => {
    const n = qty[g.id] ?? Math.max(g.headcount - g.issued, 0);
    const r = await act.run(() => post<{ group: string; codes: string[] }>(`/api/campaigns/${c.id}/codes`, { groupId: g.id, count: n }));
    if (r) { setIssued((s) => [...s, r]); reload(); }
  };
  const link = (code: string) => `${window.location.origin}/responder?c=${code}`;
  return (
    <div className="space-y-6">
      <Panel title="Status da coleta">
        <div className="flex gap-2 items-center flex-wrap">
          <Tag tone={c.status === 'open' ? 'green' : 'slate'}>{STATUS_LABEL[c.status]}</Tag>
          {c.status === 'draft' && <Button onClick={() => setStatus('open')} disabled={act.busy || c.signed}>Abrir coleta</Button>}
          {c.status === 'open' && <Button variant="outline" onClick={() => { if (confirm('Encerrar a coleta? Códigos não usados deixarão de funcionar.')) setStatus('closed'); }} disabled={act.busy || c.signed}>Encerrar coleta</Button>}
          <span className="text-xs text-slate-500">Mínimo de {c.minGroupSize} respondentes por grupo para exibir resultados.</span>
        </div>
        <ErrorBox error={act.error} />
      </Panel>
      <Panel title="Participação e códigos de acesso" info="Cada colaborador recebe um código único e descartável. O código não fica ligado às respostas. Só é possível emitir até o nº de colaboradores do grupo.">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-slate-400 border-b"><th className="pb-2">Grupo</th><th>Colaboradores</th><th>Códigos emitidos</th><th>Respostas</th><th>Participação</th><th /></tr></thead>
          <tbody className="divide-y divide-slate-50">{c.groups.map((g: any) => (
            <tr key={g.id}>
              <td className="py-2">{g.unit} / {g.sector}</td><td>{g.headcount}</td><td>{g.issued}</td><td>{g.used}</td>
              <td>{g.headcount ? `${Math.round((g.used / g.headcount) * 100)}%` : '—'}</td>
              <td className="text-right">{c.status === 'open' && !c.signed && g.issued < g.headcount && (
                <span className="inline-flex gap-2 items-center">
                  <input type="number" min={1} max={g.headcount - g.issued} className="w-20 px-2 py-1 rounded border border-slate-200" value={qty[g.id] ?? g.headcount - g.issued} onChange={(e) => setQty({ ...qty, [g.id]: Number(e.target.value) })} aria-label="Quantidade de códigos" />
                  <Button variant="outline" onClick={() => gen(g)} disabled={act.busy}>Gerar códigos</Button>
                </span>)}</td>
            </tr>))}</tbody>
        </table>
      </Panel>
      {issued.map((b, i) => (
        <Panel key={i} title={`Códigos gerados — ${b.group} (${b.codes.length})`}
          actions={<><Button variant="outline" onClick={() => navigator.clipboard.writeText(b.codes.map(link).join('\n'))}><Copy className="w-4 h-4 inline mr-1" />Copiar links</Button><Button variant="outline" onClick={() => window.print()}><Printer className="w-4 h-4 inline mr-1" />Imprimir</Button></>}>
          <p className="text-xs text-amber-700 mb-3 no-print">Anote ou imprima agora: por segurança, os códigos não ficam guardados em texto e não poderão ser vistos de novo.</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 font-mono text-sm">{b.codes.map((code) => <div key={code} className="p-2 border border-dashed border-slate-300 rounded text-center">{code}</div>)}</div>
          <p className="text-xs text-slate-500 mt-3">Acesso: {window.location.origin}/responder</p>
        </Panel>
      ))}
    </div>
  );
}

function Results({ campaignId }: { campaignId: number }) {
  const { data, error, loading } = useLoad(() => get<any>(`/api/campaigns/${campaignId}/results`), [campaignId]);
  if (loading) return <Empty>Carregando…</Empty>;
  if (error || !data) return <ErrorBox error={error} />;
  const t = data.total;
  const dims = data.instrument.dimensions as any[];
  return (
    <div className="space-y-6">
      <Panel title="Participação">
        <p className="text-sm text-slate-600">{t.respondents} respondente(s){t.participationPct != null ? ` de ${t.headcount} colaboradores (${t.participationPct}%)` : ''}. Resultados só aparecem para grupos com {data.minGroupSize}+ respondentes.</p>
        {data.instrument.status !== 'validated' && <p className="mt-2 text-xs text-amber-700">Instrumento em rascunho (não validado psicometricamente). Pontos de corte provisórios.</p>}
      </Panel>
      {t.suppressed ? <Panel><Empty>Respondentes insuficientes para exibir resultados ({t.respondents}/{data.minGroupSize}).</Empty></Panel> : (
        <Panel title="Escore por dimensão — empresa" info="Escore de 0 a 100 (maior = maior risco). % exposto = respondentes cujo escore na dimensão ultrapassa o ponto de corte de exposição.">
          <div style={{ height: 40 + t.dimensions.length * 38 }}>
            <ResponsiveContainer><BarChart data={t.dimensions} layout="vertical" margin={{ left: 20 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" /><XAxis type="number" domain={[0, 100]} /><YAxis type="category" dataKey="name" width={210} tick={{ fontSize: 12 }} />
              <Tooltip formatter={(v: any, _n: any, p: any) => [`${v} (${BAND_LABEL[p.payload.band]}; ${p.payload.exposedPct}% expostos)`, 'Escore']} />
              <Bar isAnimationActive={false} dataKey="score" radius={[0, 4, 4, 0]} barSize={18}>{t.dimensions.map((d: any) => <Cell key={d.dimensionId} fill={BAND_COLOR[d.band]} />)}</Bar>
            </BarChart></ResponsiveContainer>
          </div>
          <p className="text-xs text-slate-500 mt-2">Cortes: moderado ≥ {data.instrument.cutoffs.moderate}, alto ≥ {data.instrument.cutoffs.high}, crítico ≥ {data.instrument.cutoffs.critical}.</p>
        </Panel>
      )}
      <Panel title="Mapa por unidade / setor" info="Células ocultas: grupo abaixo do mínimo, ou ocultado para impedir dedução por subtração (supressão complementar).">
        <div className="overflow-x-auto"><table className="w-full text-xs">
          <thead><tr className="text-left text-slate-500"><th className="p-2">Grupo</th><th className="p-2">Resp.</th>{dims.map((d) => <th key={d.id} className="p-2 font-medium min-w-[90px]">{d.name}</th>)}</tr></thead>
          <tbody>{data.groups.map((g: any) => (
            <tr key={g.groupId} className="border-t border-slate-100">
              <td className="p-2 font-medium">{g.label}</td><td className="p-2">{g.respondents}{g.participationPct != null ? ` (${g.participationPct}%)` : ''}</td>
              {g.suppressed ? <td colSpan={dims.length} className="p-2 italic text-slate-400">oculto — {g.suppressionReason === 'complementar' ? 'proteção contra dedução' : `menos de ${data.minGroupSize} respondentes`}</td>
                : g.dimensions.map((d: any) => <td key={d.dimensionId} className="p-2"><span className="inline-block px-2 py-1 rounded text-white font-bold" style={{ background: BAND_COLOR[d.band] }}>{d.score}</span></td>)}
            </tr>))}</tbody>
        </table></div>
      </Panel>
    </div>
  );
}

function Risks({ campaignId, clientId, locked }: { campaignId: number; clientId: number; locked: boolean }) {
  const risks = useLoad(() => get<any[]>(`/api/campaigns/${campaignId}/risks`), [campaignId]);
  const act = useAction();
  const [manual, setManual] = useState({ hazard: '', probability: 3, severity: 3 });
  const generate = async () => { const r = await act.run(() => post<{ created: number }>(`/api/campaigns/${campaignId}/risks/generate`)); if (r) risks.reload(); };
  const addManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await act.run(() => post(`/api/campaigns/${campaignId}/risks`, manual))) { setManual({ hazard: '', probability: 3, severity: 3 }); risks.reload(); }
  };
  const pending = risks.data?.filter((r) => !r.reviewed).length ?? 0;
  return (
    <div className="space-y-6">
      <Panel title="Inventário de riscos psicossociais" info="Sugestões automáticas usam o % de expostos (probabilidade) e a severidade padrão da dimensão. O profissional responsável deve revisar cada item antes do laudo."
        actions={!locked && <Button onClick={generate} disabled={act.busy}><Sparkles className="w-4 h-4 inline mr-1" />Gerar sugestões a partir dos resultados</Button>}>
        <ErrorBox error={act.error} />
        {pending > 0 && <p className="text-sm text-amber-700 mb-3">{pending} risco(s) sugerido(s) aguardando revisão.</p>}
        {!risks.data?.length ? <Empty>Nenhum risco registrado. Gere sugestões a partir dos resultados ou adicione manualmente.</Empty> : (
          <div className="space-y-4">{risks.data.map((r) => <RiskCard key={r.id} r={r} locked={locked} onChange={risks.reload} />)}</div>
        )}
      </Panel>
      {!locked && (
        <Panel title="Adicionar risco manualmente" info="Para perigos identificados por outros meios (entrevistas, observação, denúncias).">
          <form onSubmit={addManual} className="grid md:grid-cols-4 gap-4 items-end">
            <div className="md:col-span-2"><Field label="Perigo / fator"><input className={inputCls} value={manual.hazard} onChange={(e) => setManual({ ...manual, hazard: e.target.value })} required minLength={2} /></Field></div>
            <Field label="Probabilidade (1-5)"><input className={inputCls} type="number" min={1} max={5} value={manual.probability} onChange={(e) => setManual({ ...manual, probability: Number(e.target.value) })} /></Field>
            <Field label="Severidade (1-5)"><input className={inputCls} type="number" min={1} max={5} value={manual.severity} onChange={(e) => setManual({ ...manual, severity: Number(e.target.value) })} /></Field>
            <div><Button type="submit" disabled={act.busy}>Adicionar</Button></div>
          </form>
        </Panel>
      )}
      <p className="text-xs text-slate-500">As ações para tratar estes riscos são registradas na aba "Plano de ação" do cliente (<a className="underline" href={`#/clients/${clientId}`}>abrir cliente</a>).</p>
    </div>
  );
}

function RiskCard({ r, locked, onChange }: { r: any; locked: boolean; onChange: () => void }) {
  const [f, setF] = useState({ source: r.source, exposed: r.exposed, probability: r.probability, severity: r.severity, existingMeasures: r.existingMeasures, justification: r.justification });
  const act = useAction();
  const dirty = JSON.stringify(f) !== JSON.stringify({ source: r.source, exposed: r.exposed, probability: r.probability, severity: r.severity, existingMeasures: r.existingMeasures, justification: r.justification });
  const save = (reviewed: boolean) => act.run(async () => { await patch(`/api/risks/${r.id}`, { ...f, reviewed }); onChange(); });
  const score = f.probability * f.severity;
  const level = score >= 17 ? 'critico' : score >= 10 ? 'alto' : score >= 5 ? 'moderado' : 'baixo';
  return (
    <div className="border border-slate-100 rounded-xl p-4 space-y-3">
      <div className="flex justify-between gap-3 flex-wrap items-start">
        <div><div className="font-bold text-slate-800">{r.hazard}</div><div className="text-xs text-slate-500">{r.scope} · {r.origin === 'auto' ? 'sugerido pelos resultados' : 'manual'}</div></div>
        <div className="flex gap-2 items-center">{r.reviewed ? <Tag tone="green">Revisado</Tag> : <Tag tone="amber">Pendente de revisão</Tag>}<Badge band={level}>{BAND_LABEL[level]} ({score})</Badge></div>
      </div>
      <div className="grid md:grid-cols-4 gap-3">
        <Field label="Probabilidade"><select disabled={locked} className={inputCls} value={f.probability} onChange={(e) => setF({ ...f, probability: Number(e.target.value) })}>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></Field>
        <Field label="Severidade"><select disabled={locked} className={inputCls} value={f.severity} onChange={(e) => setF({ ...f, severity: Number(e.target.value) })}>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></Field>
        <div className="md:col-span-2"><Field label="Evidências / grupo exposto"><textarea disabled={locked} rows={2} className={inputCls} value={f.exposed} onChange={(e) => setF({ ...f, exposed: e.target.value })} /></Field></div>
        <div className="md:col-span-2"><Field label="Fonte / descrição do perigo"><textarea disabled={locked} rows={2} className={inputCls} value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} /></Field></div>
        <div className="md:col-span-2"><Field label="Medidas existentes"><textarea disabled={locked} rows={2} className={inputCls} value={f.existingMeasures} onChange={(e) => setF({ ...f, existingMeasures: e.target.value })} /></Field></div>
        <div className="md:col-span-4"><Field label="Justificativa da classificação (profissional responsável)"><textarea disabled={locked} rows={2} className={inputCls} value={f.justification} onChange={(e) => setF({ ...f, justification: e.target.value })} /></Field></div>
      </div>
      <ErrorBox error={act.error} />
      {!locked && <div className="flex gap-2">
        <Button onClick={() => save(true)} disabled={act.busy}>{r.reviewed && !dirty ? 'Revisado ✓' : 'Salvar e marcar como revisado'}</Button>
        {dirty && <Button variant="outline" onClick={() => save(r.reviewed)} disabled={act.busy}>Salvar sem revisar</Button>}
        <Button variant="danger" aria-label="Excluir risco" onClick={async () => { if (confirm('Excluir este risco?')) { await act.run(async () => { await del(`/api/risks/${r.id}`); onChange(); }); } }}><Trash2 className="w-4 h-4" /></Button>
      </div>}
    </div>
  );
}

function ReportTab({ c, clientId, user, reload }: { c: any; clientId: number; user: User; reload: () => void }) {
  const [kind, setKind] = useState('executivo');
  const [withAbs, setWithAbs] = useState(false);
  const rep = useLoad(() => get<any>(`/api/campaigns/${c.id}/report?absenteeism=${withAbs ? 1 : 0}`), [c.id, withAbs, c.signed]);
  const [notes, setNotes] = useState<string | null>(null);
  const act = useAction();
  const value = notes ?? c.executiveNotes ?? '';

  const saveNotes = () => act.run(async () => { await patch(`/api/campaigns/${c.id}`, { executiveNotes: value }); setNotes(null); reload(); rep.reload(); });
  const ai = async () => { const r = await act.run(() => post<{ text: string }>(`/api/campaigns/${c.id}/ai-summary`)); if (r) setNotes(r.text); };
  const sign = async () => {
    const draft = rep.data?.instrument.status !== 'validated';
    if (draft && !confirm('O instrumento usado AINDA NÃO FOI VALIDADO. Ao assinar você assume a responsabilidade técnica pelo uso deste rascunho. Continuar?')) return;
    if (!confirm('Assinar o laudo? Após a assinatura, os dados ficam bloqueados para edição.')) return;
    if (await act.run(() => post(`/api/campaigns/${c.id}/sign`, { acknowledgeDraftInstrument: draft }))) { reload(); rep.reload(); }
  };
  const reopen = async () => { if (confirm('Reabrir remove a assinatura atual. Continuar?') && await act.run(() => post(`/api/campaigns/${c.id}/reopen`))) { reload(); rep.reload(); } };

  return (
    <div className="space-y-6">
      <Panel title="Texto do relatório executivo" info="Texto livre revisado pelo responsável técnico. A IA gera apenas um rascunho a partir de dados agregados (sem nome da empresa); nada é publicado sem sua revisão." className="no-print">
        <textarea className={inputCls} rows={7} value={value} disabled={c.signed} onChange={(e) => setNotes(e.target.value)} placeholder="Resumo, interpretação e recomendações do(a) profissional responsável…" />
        <div className="flex gap-2 mt-3 flex-wrap">
          <Button onClick={saveNotes} disabled={act.busy || c.signed || notes === null}>Salvar texto</Button>
          <Button variant="outline" onClick={ai} disabled={act.busy || c.signed}><Sparkles className="w-4 h-4 inline mr-1" />Sugerir rascunho com IA</Button>
        </div>
        <ErrorBox error={act.error} />
      </Panel>

      <Panel title="Assinatura do responsável técnico" className="no-print">
        {c.signed ? (
          <div className="flex items-center gap-3 flex-wrap"><Tag tone="green">Assinado por {c.signedName} ({c.signedRegistry}) em {fmtDate(c.signedAt)}</Tag>
            {user.role === 'psychologist' && <Button variant="outline" onClick={reopen} disabled={act.busy}>Reabrir (remove a assinatura)</Button>}</div>
        ) : user.role === 'psychologist' ? (
          <div className="space-y-2"><p className="text-sm text-slate-600">Requisitos: coleta encerrada, todos os riscos revisados e inventário não vazio.</p><Button onClick={sign} disabled={act.busy}>Assinar laudo</Button></div>
        ) : <p className="text-sm text-slate-500">Somente o(a) psicólogo(a) responsável pode assinar. Enquanto não assinado, os relatórios saem marcados como <strong>rascunho</strong>.</p>}
      </Panel>

      <div className="flex gap-3 items-end flex-wrap no-print">
        <Field label="Relatório"><select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value)}>{REPORT_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select></Field>
        <label className="flex items-center gap-2 text-sm text-slate-600 pb-2"><input type="checkbox" checked={withAbs} onChange={(e) => setWithAbs(e.target.checked)} />Incluir indicadores de absenteísmo/CID (opcional)</label>
        <Button onClick={() => window.print()} disabled={!rep.data}><Printer className="w-4 h-4 inline mr-1" />Imprimir / salvar PDF</Button>
      </div>
      <ErrorBox error={rep.error} />
      {rep.data && <ReportView report={rep.data} kind={kind} />}
    </div>
  );
}
