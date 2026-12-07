import React from 'react';
import { ACTION_STATUS, BAND_COLOR, BAND_LABEL, fmtDate } from '../api';
import { cn } from '../ui';

export const REPORT_KINDS = [
  { id: 'executivo', label: 'Relatório executivo (diretoria)' },
  { id: 'inventario', label: 'Inventário de riscos psicossociais (anexo ao PGR)' },
  { id: 'plano', label: 'Plano de ação (5W2H)' },
  { id: 'setores', label: 'Resultados por unidade / setor' },
  { id: 'participacao', label: 'Evidências de participação e metodologia' },
  { id: 'evolucao', label: 'Evolução e efetividade (comparativo)' },
  { id: 'absenteismo', label: 'Indicadores de absenteísmo / CID (apoio)' },
  { id: 'dossie', label: 'Dossiê de conformidade (todos)' },
];

const H2 = ({ children }: { children: React.ReactNode }) => <h2 className="text-lg font-bold text-benesse-blue mt-8 mb-3 break-after-avoid">{children}</h2>;
const Th = ({ children }: { children?: React.ReactNode }) => <th className="text-left p-2 bg-slate-50 border border-slate-200 font-semibold">{children}</th>;
const Td = ({ children, className }: { children?: React.ReactNode; className?: string }) => <td className={cn('p-2 border border-slate-200 align-top', className)}>{children}</td>;
const Table = ({ children }: { children: React.ReactNode }) => <div className="overflow-x-auto"><table className="w-full text-xs border-collapse">{children}</table></div>;

const BandPill = ({ band, text }: { band: string; text?: string }) => (
  <span className="inline-block px-2 py-0.5 rounded text-white font-bold print-color" style={{ background: BAND_COLOR[band] }}>{text ?? BAND_LABEL[band]}</span>
);

function Header({ r, title }: { r: any; title: string }) {
  const sig = r.signature;
  return (
    <header className="space-y-2 border-b border-slate-200 pb-4">
      <div className="flex justify-between items-start gap-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-slate-400">Benesse · Avaliação de fatores de riscos psicossociais (NR-1)</p>
          <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
          <p className="text-sm text-slate-600">{r.client.name}{r.client.cnpj ? ` · CNPJ ${r.client.cnpj}` : ''} · {r.campaign.name}</p>
        </div>
        <div className="text-right text-xs text-slate-500">
          <p>Emitido em {fmtDate(r.generatedAt)}</p>
          <p>Instrumento: {r.instrument.name} v{r.instrument.version}</p>
          <p>Integridade: <span className="font-mono">{r.dataHash.slice(0, 12)}</span></p>
        </div>
      </div>
      {!sig ? (
        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm font-semibold print-color">
          RASCUNHO — NÃO ASSINADO. Este documento ainda não foi revisado e assinado pelo profissional responsável.
        </div>
      ) : sig.modifiedAfterSignature ? (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm font-semibold print-color">ATENÇÃO: os dados foram alterados após a assinatura de {sig.name}. Reassine o laudo.</div>
      ) : (
        <p className="text-sm text-emerald-700">Assinado por {sig.name} ({sig.registry}) em {fmtDate(sig.at)}.</p>
      )}
      {r.instrument.status !== 'validated' && <p className="text-xs text-amber-700">Instrumento em fase de validação (rascunho). Pontos de corte provisórios.</p>}
    </header>
  );
}

function Footer({ r }: { r: any }) {
  const sig = r.signature;
  return (
    <footer className="mt-10 pt-4 border-t border-slate-200 text-[11px] text-slate-500 space-y-3">
      <p>Os resultados são coletivos e anônimos; não constituem diagnóstico individual nem avaliação clínica de qualquer pessoa. Grupos com menos de {r.campaign.minGroupSize} respondentes não são apresentados. Este relatório apoia o gerenciamento de riscos ocupacionais (GRO/PGR) e não substitui a análise do profissional responsável.</p>
      <div className="grid grid-cols-2 gap-8 pt-6">
        <div><div className="border-t border-slate-400 pt-1">{sig ? `${sig.name} — ${sig.registry}` : 'Profissional responsável (nome / registro)'}</div></div>
        <div><div className="border-t border-slate-400 pt-1">{sig ? `Data: ${fmtDate(sig.at)}` : 'Data'}</div></div>
      </div>
    </footer>
  );
}

function Bars({ dims }: { dims: any[] }) {
  return (
    <div className="space-y-2">
      {dims.map((d) => (
        <div key={d.dimensionId} className="grid grid-cols-[220px_1fr_150px] gap-3 items-center text-xs">
          <span className="font-medium text-slate-700">{d.name}</span>
          <div className="h-3 bg-slate-100 rounded print-color"><div className="h-3 rounded print-color" style={{ width: `${Math.min(d.score, 100)}%`, background: BAND_COLOR[d.band] }} /></div>
          <span>{d.score} · {BAND_LABEL[d.band]} · {d.exposedPct}% expostos</span>
        </div>
      ))}
    </div>
  );
}

function Executive({ r }: { r: any }) {
  const t = r.results.total;
  const top = [...r.risks].slice(0, 5);
  const counts: Record<string, number> = {};
  r.actions.forEach((a: any) => { counts[a.status] = (counts[a.status] ?? 0) + 1; });
  return (
    <>
      <H2>1. Participação</H2>
      <p className="text-sm">{t.respondents} respondente(s){t.participationPct != null ? ` de ${t.headcount} colaboradores (${t.participationPct}% de participação)` : ''}.</p>
      <H2>2. Resultado por dimensão (empresa)</H2>
      {t.suppressed ? <p className="text-sm text-slate-500">Respondentes insuficientes para apresentação dos resultados.</p> : <Bars dims={t.dimensions} />}
      <H2>3. Principais riscos inventariados</H2>
      {!top.length ? <p className="text-sm text-slate-500">Nenhum risco inventariado.</p> : (
        <Table><thead><tr><Th>Perigo / fator</Th><Th>Escopo</Th><Th>Nível</Th></tr></thead>
          <tbody>{top.map((x: any) => <tr key={x.id}><Td>{x.hazard}</Td><Td>{x.scope}</Td><Td><BandPill band={x.level} text={`${x.levelLabel} (${x.score})`} /></Td></tr>)}</tbody></Table>
      )}
      <H2>4. Plano de ação</H2>
      <p className="text-sm">{r.actions.length ? Object.entries(counts).map(([k, n]) => `${n} ${ACTION_STATUS[k].toLowerCase()}(s)`).join(' · ') : 'Nenhuma ação registrada.'}</p>
      {r.campaign.executiveNotes && (<><H2>5. Análise e recomendações do responsável técnico</H2><p className="text-sm whitespace-pre-wrap leading-relaxed">{r.campaign.executiveNotes}</p></>)}
    </>
  );
}

function Inventory({ r }: { r: any }) {
  return (
    <>
      <H2>Inventário de riscos psicossociais</H2>
      <p className="text-xs text-slate-500 mb-2">Nível = probabilidade (1–5) × severidade (1–5): baixo 1–4, moderado 5–9, alto 10–16, crítico 17–25.</p>
      {!r.risks.length ? <p className="text-sm text-slate-500">Nenhum risco inventariado.</p> : (
        <Table><thead><tr><Th>Perigo / fator</Th><Th>Escopo</Th><Th>Fonte</Th><Th>Evidências / expostos</Th><Th>P</Th><Th>S</Th><Th>Nível</Th><Th>Medidas existentes</Th><Th>Justificativa</Th></tr></thead>
          <tbody>{r.risks.map((x: any) => (
            <tr key={x.id}><Td className="font-medium">{x.hazard}</Td><Td>{x.scope}</Td><Td>{x.source}</Td><Td>{x.exposed}</Td><Td>{x.probability}</Td><Td>{x.severity}</Td>
              <Td><BandPill band={x.level} text={`${x.levelLabel} (${x.score})`} /></Td><Td>{x.existingMeasures || '—'}</Td><Td>{x.justification || '—'}{!x.reviewed && <em className="block text-amber-700">não revisado</em>}</Td></tr>))}</tbody></Table>
      )}
    </>
  );
}

function Plan({ r }: { r: any }) {
  return (
    <>
      <H2>Plano de ação (5W2H)</H2>
      {!r.actions.length ? <p className="text-sm text-slate-500">Nenhuma ação registrada.</p> : (
        <Table><thead><tr><Th>O quê</Th><Th>Por quê</Th><Th>Quem</Th><Th>Onde</Th><Th>Quando</Th><Th>Como</Th><Th>Quanto</Th><Th>Indicador</Th><Th>Status</Th></tr></thead>
          <tbody>{r.actions.map((a: any) => <tr key={a.id}><Td className="font-medium">{a.what}</Td><Td>{a.why}</Td><Td>{a.who}</Td><Td>{a.whereText}</Td><Td>{fmtDate(a.dueOn)}</Td><Td>{a.how}</Td><Td>{a.howMuch}</Td><Td>{a.indicator}</Td><Td>{ACTION_STATUS[a.status]}{a.completedOn ? ` (${fmtDate(a.completedOn)})` : ''}</Td></tr>)}</tbody></Table>
      )}
    </>
  );
}

function Sectors({ r }: { r: any }) {
  const dims = r.instrument.dimensions as any[];
  return (
    <>
      <H2>Resultados por unidade / setor</H2>
      <Table><thead><tr><Th>Grupo</Th><Th>Resp.</Th>{dims.map((d) => <Th key={d.id}>{d.name}</Th>)}</tr></thead>
        <tbody>{r.results.groups.map((g: any) => (
          <tr key={g.groupId}><Td className="font-medium">{g.label}</Td><Td>{g.respondents}{g.participationPct != null ? ` (${g.participationPct}%)` : ''}</Td>
            {g.suppressed ? <Td className="italic text-slate-400"><span>oculto para preservar o anonimato</span></Td> : g.dimensions.map((d: any) => <Td key={d.dimensionId}><BandPill band={d.band} text={String(d.score)} /></Td>)}
          </tr>))}</tbody></Table>
    </>
  );
}

function Participation({ r }: { r: any }) {
  const groups = r.results.groups;
  return (
    <>
      <H2>Metodologia</H2>
      <ul className="text-sm list-disc pl-5 space-y-1">
        <li>Instrumento: {r.instrument.name}, versão {r.instrument.version} ({r.instrument.status === 'validated' ? `validado por ${r.instrument.validatedBy}` : 'rascunho, em validação'}).</li>
        <li>Coleta anônima por código individual e descartável; o código não é armazenado junto às respostas.</li>
        <li>Resultados apresentados apenas para grupos com {r.campaign.minGroupSize} ou mais respondentes, com proteção contra dedução por subtração.</li>
        <li>Escore por dimensão de 0 a 100 (maior = maior risco). Cortes: moderado ≥ {r.instrument.cutoffs.moderate}; alto ≥ {r.instrument.cutoffs.high}; crítico ≥ {r.instrument.cutoffs.critical}. Exposto: escore individual ≥ {r.instrument.cutoffs.exposed}.</li>
      </ul>
      <H2>Participação dos trabalhadores</H2>
      <Table><thead><tr><Th>Grupo</Th><Th>Colaboradores</Th><Th>Respondentes</Th><Th>Participação</Th></tr></thead>
        <tbody>{groups.map((g: any) => <tr key={g.groupId}><Td>{g.label}</Td><Td>{g.headcount ?? '—'}</Td><Td>{g.respondents}</Td><Td>{g.participationPct != null ? `${g.participationPct}%` : '—'}</Td></tr>)}
          <tr><Td className="font-bold">Total</Td><Td>{r.results.total.headcount ?? '—'}</Td><Td>{r.results.total.respondents}</Td><Td>{r.results.total.participationPct != null ? `${r.results.total.participationPct}%` : '—'}</Td></tr></tbody></Table>
      <H2>Ações preventivas realizadas</H2>
      {!r.interventions.length ? <p className="text-sm text-slate-500">Nenhuma ação registrada.</p> : (
        <Table><thead><tr><Th>Data</Th><Th>Ação</Th><Th>Grupo</Th><Th>Participantes</Th><Th>Modalidade</Th></tr></thead>
          <tbody>{r.interventions.map((i: any, k: number) => <tr key={k}><Td>{fmtDate(i.heldOn)}</Td><Td>{i.type}</Td><Td>{i.unit} / {i.sector}</Td><Td>{i.participants}</Td><Td>{i.modality}</Td></tr>)}</tbody></Table>
      )}
    </>
  );
}

function Evolution({ r }: { r: any }) {
  const cur = r.results.total;
  const prev = r.previous;
  return (
    <>
      <H2>Evolução e efetividade</H2>
      {!prev ? <p className="text-sm text-slate-500">Não há avaliação anterior encerrada, com o mesmo instrumento e versão, para comparação. A comparação só é válida entre avaliações com o mesmo instrumento.</p>
        : cur.suppressed ? <p className="text-sm text-slate-500">Respondentes insuficientes na avaliação atual.</p> : (
          <>
            <p className="text-xs text-slate-500 mb-2">Comparação com "{prev.name}". Delta negativo = redução de risco.</p>
            <Table><thead><tr><Th>Dimensão</Th><Th>Anterior</Th><Th>Atual</Th><Th>Variação</Th><Th>Classificação</Th></tr></thead>
              <tbody>{cur.dimensions.map((d: any) => {
                const p = prev.dimensions.find((x: any) => x.dimensionId === d.dimensionId);
                const delta = p ? Math.round((d.score - p.score) * 10) / 10 : null;
                return <tr key={d.dimensionId}><Td>{d.name}</Td><Td>{p ? p.score : '—'}</Td><Td>{d.score}</Td>
                  <Td className={delta != null ? (delta < 0 ? 'text-emerald-700 font-semibold' : delta > 0 ? 'text-red-600 font-semibold' : '') : ''}>{delta == null ? '—' : `${delta > 0 ? '+' : ''}${delta}`}</Td>
                  <Td>{p ? <><BandPill band={p.band} /> → <BandPill band={d.band} /></> : <BandPill band={d.band} />}</Td></tr>;
              })}</tbody></Table>
          </>
        )}
    </>
  );
}

function Absenteeism({ r }: { r: any }) {
  const a = r.absenteeism;
  return (
    <>
      <H2>Indicadores de absenteísmo / CID (apoio)</H2>
      {!a ? <p className="text-sm text-slate-500">Seção não incluída. Marque "Incluir indicadores de absenteísmo/CID" antes de emitir.</p>
        : a.suppressed ? <p className="text-sm text-slate-500">Dados ocultos para preservar a privacidade (menos de {a.minPeople} colaboradores).</p> : (
          <>
            <p className="text-xs text-slate-500 mb-2">Dado de apoio à triangulação. Não é base para a avaliação psicossocial nem permite identificar pessoas.</p>
            <ul className="text-sm list-disc pl-5 mb-3">
              <li>Atestados: {a.summary.totalAttestations} · Dias perdidos: {a.summary.daysLost} · Taxa de absenteísmo: {a.summary.absenteeismRate != null ? `${a.summary.absenteeismRate}%` : '—'}</li>
              <li>Saúde mental (CID F) entre atestados médicos: {a.summary.mentalHealthSharePct}%</li>
            </ul>
            <Table><thead><tr><Th>CID</Th><Th>Atestados</Th><Th>Dias perdidos</Th></tr></thead>
              <tbody>{a.summary.byCid.map((c: any) => <tr key={c.cid}><Td>{c.cid}</Td><Td>{c.attestations}</Td><Td>{c.daysLost}</Td></tr>)}</tbody></Table>
          </>
        )}
    </>
  );
}

export default function ReportView({ report, kind }: { report: any; kind: string }) {
  const title = REPORT_KINDS.find((k) => k.id === kind)?.label ?? 'Relatório';
  const all = kind === 'dossie';
  return (
    <article className="report bg-white p-8 rounded-2xl border border-slate-100 card-shadow print:shadow-none print:border-0 print:p-0">
      <Header r={report} title={title} />
      {(kind === 'executivo' || all) && <Executive r={report} />}
      {(kind === 'inventario' || all) && <Inventory r={report} />}
      {(kind === 'plano' || all) && <Plan r={report} />}
      {(kind === 'setores' || all) && <Sectors r={report} />}
      {(kind === 'evolucao' || all) && <Evolution r={report} />}
      {(kind === 'participacao' || all) && <Participation r={report} />}
      {(kind === 'absenteismo' || (all && report.absenteeism)) && <Absenteeism r={report} />}
      <Footer r={report} />
    </article>
  );
}
