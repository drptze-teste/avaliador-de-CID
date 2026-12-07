import type { Cutoffs, Instrument } from './instrument';

export type RiskBand = 'baixo' | 'moderado' | 'alto' | 'critico';

/** Respostas de um respondente: itemId -> valor (1..N da escala). */
export type Answers = Record<string, number>;

export interface Respondent {
  groupId: number;
  answers: Answers;
}

export const BAND_LABEL: Record<RiskBand, string> = {
  baixo: 'Baixo',
  moderado: 'Moderado',
  alto: 'Alto',
  critico: 'Crítico',
};

/** Normaliza um item para 0-100 em que 100 = máximo risco. */
export function itemRisk(value: number, polarity: 'risk' | 'protective', scaleMax: number): number {
  const frac = (value - 1) / (scaleMax - 1);
  return (polarity === 'risk' ? frac : 1 - frac) * 100;
}

/** Valida respostas contra o instrumento. Retorna lista de erros (vazia = ok). */
export function validateAnswers(instrument: Instrument, answers: unknown): string[] {
  const errors: string[] = [];
  if (!answers || typeof answers !== 'object') return ['Respostas ausentes.'];
  const max = instrument.scaleLabels.length;
  const known = new Set(instrument.items.map((i) => i.id));
  for (const [k, v] of Object.entries(answers as Record<string, unknown>)) {
    if (!known.has(k)) errors.push(`Item desconhecido: ${k}`);
    else if (!Number.isInteger(v) || (v as number) < 1 || (v as number) > max) errors.push(`Valor inválido para ${k}.`);
  }
  const answered = Object.keys(answers as object).filter((k) => known.has(k)).length;
  if (answered < Math.ceil(instrument.items.length * 0.8)) {
    errors.push('Responda ao menos 80% das perguntas para enviar.');
  }
  return errors;
}

/**
 * Escore 0-100 de uma dimensão para um respondente.
 * Exige ao menos metade dos itens da dimensão respondidos; senão retorna null.
 */
export function dimensionScore(instrument: Instrument, dimensionId: string, answers: Answers): number | null {
  const items = instrument.items.filter((i) => i.dimension === dimensionId);
  const max = instrument.scaleLabels.length;
  const vals = items.filter((i) => answers[i.id] != null).map((i) => itemRisk(answers[i.id], i.polarity, max));
  if (vals.length < Math.ceil(items.length / 2)) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function classify(score: number, c: Cutoffs): RiskBand {
  if (score >= c.critical) return 'critico';
  if (score >= c.high) return 'alto';
  if (score >= c.moderate) return 'moderado';
  return 'baixo';
}

/** Probabilidade sugerida (1-5) a partir do % de expostos. */
export function suggestProbability(exposedPct: number): number {
  if (exposedPct < 10) return 1;
  if (exposedPct < 25) return 2;
  if (exposedPct < 40) return 3;
  if (exposedPct < 60) return 4;
  return 5;
}

export interface DimensionResult {
  dimensionId: string;
  name: string;
  /** Número de respondentes com escore válido nesta dimensão. */
  n: number;
  score: number;
  band: RiskBand;
  exposedPct: number;
}

export interface GroupResult {
  groupId: number | 'total';
  label: string;
  respondents: number;
  headcount: number | null;
  participationPct: number | null;
  /** true quando suprimido por k-anonimato: nenhum dado agregado é exposto. */
  suppressed: boolean;
  suppressionReason?: 'minimo' | 'complementar';
  dimensions: DimensionResult[];
}

function computeDimensions(instrument: Instrument, respondents: Respondent[]): DimensionResult[] {
  return instrument.dimensions.map((d) => {
    const scores = respondents
      .map((r) => dimensionScore(instrument, d.id, r.answers))
      .filter((s): s is number => s !== null);
    const n = scores.length;
    const score = n ? scores.reduce((a, b) => a + b, 0) / n : 0;
    const exposed = n ? (scores.filter((s) => s >= instrument.cutoffs.exposed).length / n) * 100 : 0;
    return {
      dimensionId: d.id,
      name: d.name,
      n,
      score: round1(score),
      band: classify(score, instrument.cutoffs),
      exposedPct: round1(exposed),
    };
  });
}

export const round1 = (n: number) => Math.round(n * 10) / 10;

export interface GroupMeta {
  id: number;
  label: string;
  headcount: number | null;
}

/**
 * Resultados agregados com k-anonimato.
 * - Grupos com menos de `minGroupSize` respondentes são suprimidos.
 * - Supressão complementar: se exatamente UM grupo for suprimido, suprime-se também o menor
 *   grupo exibido, para que o suprimido não possa ser deduzido por subtração do total.
 * - O total só é exibido se atingir `minGroupSize`.
 */
export function aggregate(
  instrument: Instrument,
  respondents: Respondent[],
  groups: GroupMeta[],
  minGroupSize: number,
): { total: GroupResult; groups: GroupResult[] } {
  const build = (meta: GroupMeta): GroupResult => {
    const rs = respondents.filter((r) => r.groupId === meta.id);
    const suppressed = rs.length < minGroupSize;
    return {
      groupId: meta.id,
      label: meta.label,
      respondents: rs.length,
      headcount: meta.headcount,
      participationPct: meta.headcount ? round1((rs.length / meta.headcount) * 100) : null,
      suppressed,
      suppressionReason: suppressed ? 'minimo' : undefined,
      dimensions: suppressed ? [] : computeDimensions(instrument, rs),
    };
  };
  const results = groups.map(build);

  // Supressão complementar.
  const withData = results.filter((g) => g.respondents > 0);
  const suppressedWithData = withData.filter((g) => g.suppressed);
  if (suppressedWithData.length === 1) {
    const candidates = results.filter((g) => !g.suppressed).sort((a, b) => a.respondents - b.respondents);
    const victim = candidates[0];
    if (victim) {
      victim.suppressed = true;
      victim.suppressionReason = 'complementar';
      victim.dimensions = [];
    }
  }

  const totalHeadcount = groups.every((g) => g.headcount != null) ? groups.reduce((a, g) => a + (g.headcount ?? 0), 0) : null;
  const totalSuppressed = respondents.length < minGroupSize;
  const total: GroupResult = {
    groupId: 'total',
    label: 'Total da empresa',
    respondents: respondents.length,
    headcount: totalHeadcount,
    participationPct: totalHeadcount ? round1((respondents.length / totalHeadcount) * 100) : null,
    suppressed: totalSuppressed,
    suppressionReason: totalSuppressed ? 'minimo' : undefined,
    dimensions: totalSuppressed ? [] : computeDimensions(instrument, respondents),
  };
  return { total, groups: results };
}
