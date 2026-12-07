import { GoogleGenAI } from '@google/genai';

export type GenText = (prompt: string) => Promise<string>;

/** Chamada ao Gemini feita SOMENTE no servidor. Retorna null se não houver chave configurada. */
export function makeGemini(apiKey: string | undefined, model: string): GenText | null {
  if (!apiKey) return null;
  const ai = new GoogleGenAI({ apiKey });
  return async (prompt: string) => {
    const r = await ai.models.generateContent({ model, contents: prompt });
    return r.text ?? '';
  };
}

export interface SummaryInput {
  segment: string;
  respondents: number;
  participationPct: number | null;
  dimensions: { name: string; score: number; band: string; exposedPct: number }[];
  risks: { hazard: string; level: string; scope: string }[];
  actions: { what: string; status: string }[];
}

/**
 * O prompt contém apenas dados agregados e já filtrados por k-anonimato.
 * Não inclui nome da empresa, CNPJ nem qualquer dado individual.
 */
export function buildSummaryPrompt(d: SummaryInput): string {
  return `Você é um assistente que redige rascunhos para um(a) psicólogo(a) responsável por avaliação de fatores de riscos psicossociais relacionados ao trabalho (NR-1).

REGRAS:
- Use SOMENTE os dados abaixo. Não invente números, causas ou fatos.
- Os dados são coletivos e anônimos. Não faça inferências sobre indivíduos nem emita diagnósticos clínicos.
- Linguagem técnica, objetiva, em português do Brasil, sem alarmismo.
- Termine com a frase: "Rascunho gerado por IA, sujeito à revisão e validação do profissional responsável."

DADOS (segmento da empresa: ${d.segment || 'não informado'}):
- Respondentes: ${d.respondents}${d.participationPct != null ? ` (participação ${d.participationPct}%)` : ''}
- Dimensões (escore 0-100, maior = maior risco; % de expostos):
${d.dimensions.map((x) => `  * ${x.name}: escore ${x.score} (${x.band}), ${x.exposedPct}% expostos`).join('\n')}
- Riscos inventariados:
${d.risks.length ? d.risks.map((r) => `  * ${r.hazard} — nível ${r.level} (${r.scope})`).join('\n') : '  * (nenhum registrado ainda)'}
- Ações do plano:
${d.actions.length ? d.actions.map((a) => `  * ${a.what} [${a.status}]`).join('\n') : '  * (nenhuma registrada ainda)'}

TAREFA: escreva (1) um resumo executivo de até 150 palavras; (2) os 3 principais pontos de atenção, citando as dimensões e números acima; (3) sugestões de medidas de organização do trabalho (preferencialmente coletivas e na fonte do risco) alinhadas aos pontos de atenção.`;
}
