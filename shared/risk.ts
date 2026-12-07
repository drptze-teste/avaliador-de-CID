export type RiskLevel = 'baixo' | 'moderado' | 'alto' | 'critico';

/** Matriz 5x5: nível = probabilidade x severidade. */
export function riskScore(probability: number, severity: number): number {
  return probability * severity;
}

export function riskLevel(score: number): RiskLevel {
  if (score >= 17) return 'critico';
  if (score >= 10) return 'alto';
  if (score >= 5) return 'moderado';
  return 'baixo';
}

export const LEVEL_LABEL: Record<RiskLevel, string> = {
  baixo: 'Baixo',
  moderado: 'Moderado',
  alto: 'Alto',
  critico: 'Crítico',
};

export function validateRiskInput(p: unknown, s: unknown): boolean {
  return Number.isInteger(p) && Number.isInteger(s) && (p as number) >= 1 && (p as number) <= 5 && (s as number) >= 1 && (s as number) <= 5;
}
