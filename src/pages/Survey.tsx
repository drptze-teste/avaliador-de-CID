import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { get, post } from '../api';
import { Button, ErrorBox, cn } from '../ui';

interface SurveyInfo { company: string; title: string; group: string; scaleLabels: string[]; items: { id: string; text: string; scaleLabels?: string[] }[] }

export default function Survey() {
  const initial = new URLSearchParams(window.location.search).get('c') ?? '';
  const [code, setCode] = useState(initial);
  const [info, setInfo] = useState<SurveyInfo | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const load = async (c: string) => {
    setBusy(true); setError(null);
    try { setInfo(await get<SurveyInfo>(`/api/public/survey/${encodeURIComponent(c.trim())}`)); }
    catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  useEffect(() => { if (initial) load(initial); /* eslint-disable-next-line */ }, []);

  const answered = Object.keys(answers).length;
  const total = info?.items.length ?? 0;
  const minNeeded = useMemo(() => Math.ceil(total * 0.8), [total]);

  const submit = async () => {
    setBusy(true); setError(null);
    try { await post(`/api/public/survey/${encodeURIComponent(code.trim())}`, { answers }); setDone(true); }
    catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  const shell = (children: React.ReactNode) => (
    <div className="min-h-screen bg-slate-50 py-8 px-4"><div className="max-w-2xl mx-auto space-y-6">{children}</div></div>
  );

  if (done) return shell(
    <div className="bg-white p-10 rounded-2xl border border-slate-100 card-shadow text-center space-y-3">
      <CheckCircle2 className="w-12 h-12 text-benesse-green mx-auto" />
      <h1 className="text-xl font-bold text-slate-800">Obrigado pela sua participação!</h1>
      <p className="text-sm text-slate-500">Suas respostas foram registradas de forma anônima. Você já pode fechar esta página.</p>
    </div>,
  );

  if (!info) return shell(
    <form onSubmit={(e) => { e.preventDefault(); load(code); }} className="bg-white p-8 rounded-2xl border border-slate-100 card-shadow space-y-4">
      <h1 className="text-xl font-bold text-slate-800">Pesquisa de clima e condições de trabalho</h1>
      <p className="text-sm text-slate-500">Digite o código de acesso que você recebeu.</p>
      <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="w-full px-4 py-3 rounded-lg border border-slate-200 text-lg tracking-widest font-mono uppercase focus:outline-none focus:ring-2 focus:ring-benesse-green/30" placeholder="CÓDIGO" aria-label="Código de acesso" autoFocus />
      <ErrorBox error={error} />
      <Button type="submit" disabled={busy || code.trim().length < 6} className="w-full">{busy ? 'Verificando…' : 'Continuar'}</Button>
    </form>,
  );

  return shell(
    <>
      <div className="bg-white p-6 rounded-2xl border border-slate-100 card-shadow space-y-3">
        <h1 className="text-xl font-bold text-slate-800">{info.title}</h1>
        <p className="text-sm text-slate-500">{info.company}</p>
        <div className="flex gap-3 p-3 bg-emerald-50 rounded-lg text-sm text-emerald-900">
          <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" />
          <p>Esta pesquisa é <strong>anônima</strong>. Não pedimos seu nome, CPF ou e-mail e o código não fica ligado às suas respostas. Os resultados só são apresentados em conjunto, para grupos com número mínimo de pessoas. Não existem respostas certas ou erradas.</p>
        </div>
        <p className="text-xs text-slate-400">Seu grupo: {info.group}. Responda pensando nos últimos 12 meses. É preciso responder ao menos {minNeeded} de {total} perguntas.</p>
      </div>

      <div className="bg-white p-4 rounded-2xl border border-slate-100 card-shadow sticky top-2 z-10" aria-live="polite">
        <div className="h-2 bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-benesse-green transition-all" style={{ width: `${total ? (answered / total) * 100 : 0}%` }} /></div>
        <p className="text-xs text-slate-500 mt-2">{answered} de {total} respondidas</p>
      </div>

      {info.items.map((it, idx) => (
        <div key={it.id} role="radiogroup" aria-labelledby={`q-${it.id}`} className="bg-white p-5 rounded-2xl border border-slate-100 card-shadow">
          <p id={`q-${it.id}`} className="text-sm font-medium text-slate-800 mb-3"><span className="text-slate-400 mr-2">{idx + 1}.</span>{it.text}</p>
          <div className="grid grid-cols-1 gap-2 sm:[grid-template-columns:repeat(var(--n),minmax(0,1fr))]" style={{ ['--n' as string]: (it.scaleLabels ?? info.scaleLabels).length }}>
            {(it.scaleLabels ?? info.scaleLabels).map((label, i) => {
              const v = i + 1;
              const sel = answers[it.id] === v;
              return (
                <label key={v} className={cn('cursor-pointer text-center text-xs px-2 py-2 rounded-lg border transition-colors',
                  sel ? 'bg-benesse-green text-white border-benesse-green' : 'border-slate-200 text-slate-600 hover:border-benesse-green')}>
                  <input type="radio" name={it.id} value={v} checked={sel} onChange={() => setAnswers((a) => ({ ...a, [it.id]: v }))} className="sr-only" />
                  {label}
                </label>
              );
            })}
          </div>
        </div>
      ))}

      <ErrorBox error={error} />
      <Button onClick={submit} disabled={busy || answered < minNeeded} className="w-full py-3">{busy ? 'Enviando…' : 'Enviar respostas'}</Button>
      {answered < minNeeded && <p className="text-xs text-center text-slate-400">Faltam {minNeeded - answered} respostas para poder enviar.</p>}
    </>,
  );
}
