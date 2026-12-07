// Definição de instrumentos de avaliação psicossocial.
// O motor é agnóstico ao instrumento: dimensões e itens vêm de dados (JSON),
// para que a psicóloga responsável possa trocar/validar sem mexer no código.

export type Polarity = 'risk' | 'protective';

export interface Dimension {
  id: string;
  name: string;
  description: string;
  /** Severidade padrão (1-5) usada como sugestão no inventário. Definir com o profissional responsável. */
  defaultSeverity: number;
}

export interface Item {
  id: string;
  dimension: string;
  text: string;
  /**
   * 'risk': concordar mais = mais risco (ex.: "Tenho prazos impossíveis").
   * 'protective': concordar mais = menos risco (ex.: "Recebo apoio da chefia").
   */
  polarity: Polarity;
}

export interface Cutoffs {
  /** Escore (0-100) a partir do qual a dimensão é "moderada". */
  moderate: number;
  high: number;
  critical: number;
  /** Escore individual (0-100) a partir do qual o respondente conta como "exposto". */
  exposed: number;
}

export interface Instrument {
  id: string;
  name: string;
  version: string;
  /** 'draft' = não validado psicometricamente; 'validated' = aprovado pelo responsável técnico. */
  status: 'draft' | 'validated';
  validatedBy?: string;
  description: string;
  scaleLabels: string[]; // índice 0 => valor 1
  cutoffs: Cutoffs;
  dimensions: Dimension[];
  items: Item[];
}

export const DEFAULT_CUTOFFS: Cutoffs = { moderate: 37.5, high: 62.5, critical: 75, exposed: 62.5 };

export const SCALE_AGREEMENT = [
  'Discordo totalmente',
  'Discordo',
  'Nem concordo nem discordo',
  'Concordo',
  'Concordo totalmente',
];

export function validateInstrument(raw: unknown): { ok: true; instrument: Instrument } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const i = raw as Partial<Instrument>;
  if (!i || typeof i !== 'object') return { ok: false, errors: ['Instrumento inválido.'] };
  for (const f of ['id', 'name', 'version', 'description'] as const) {
    if (typeof i[f] !== 'string' || !(i[f] as string).trim()) errors.push(`Campo "${f}" obrigatório.`);
  }
  if (i.status !== 'draft' && i.status !== 'validated') errors.push('status deve ser "draft" ou "validated".');
  if (!Array.isArray(i.scaleLabels) || i.scaleLabels.length < 3) errors.push('scaleLabels precisa de ao menos 3 rótulos.');
  const c = i.cutoffs;
  if (!c || [c.moderate, c.high, c.critical, c.exposed].some((v) => typeof v !== 'number' || v < 0 || v > 100)) {
    errors.push('cutoffs inválidos (moderate, high, critical, exposed entre 0 e 100).');
  } else if (!(c.moderate < c.high && c.high < c.critical)) {
    errors.push('cutoffs devem ser crescentes: moderate < high < critical.');
  }
  const dimIds = new Set<string>();
  if (!Array.isArray(i.dimensions) || i.dimensions.length === 0) errors.push('Informe ao menos uma dimensão.');
  else {
    for (const d of i.dimensions) {
      if (!d.id || !d.name) errors.push('Toda dimensão precisa de id e name.');
      if (dimIds.has(d.id)) errors.push(`Dimensão duplicada: ${d.id}`);
      dimIds.add(d.id);
      if (!(d.defaultSeverity >= 1 && d.defaultSeverity <= 5)) errors.push(`defaultSeverity de "${d.id}" deve estar entre 1 e 5.`);
    }
  }
  const itemIds = new Set<string>();
  if (!Array.isArray(i.items) || i.items.length === 0) errors.push('Informe ao menos um item.');
  else {
    for (const it of i.items) {
      if (!it.id || !it.text) errors.push('Todo item precisa de id e text.');
      if (itemIds.has(it.id)) errors.push(`Item duplicado: ${it.id}`);
      itemIds.add(it.id);
      if (!dimIds.has(it.dimension)) errors.push(`Item "${it.id}" referencia dimensão inexistente "${it.dimension}".`);
      if (it.polarity !== 'risk' && it.polarity !== 'protective') errors.push(`Item "${it.id}" com polarity inválida.`);
    }
    for (const d of i.dimensions ?? []) {
      if (!i.items.some((it) => it.dimension === d.id)) errors.push(`Dimensão "${d.id}" não tem itens.`);
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true, instrument: i as Instrument };
}

const D = (id: string, name: string, description: string, defaultSeverity = 3): Dimension => ({ id, name, description, defaultSeverity });
const R = (id: string, dimension: string, text: string): Item => ({ id, dimension, text, polarity: 'risk' });
const P = (id: string, dimension: string, text: string): Item => ({ id, dimension, text, polarity: 'protective' });

/**
 * RASCUNHO do "Instrumento Benesse de Fatores Psicossociais".
 * Itens redigidos originalmente (não reproduzem itens de COPSOQ/HSE-IT).
 * NÃO é validado psicometricamente: revisão, ajuste e validação cabem ao
 * profissional de psicologia responsável antes de uso em laudos.
 */
export const DEFAULT_INSTRUMENT: Instrument = {
  id: 'benesse-psicossocial',
  name: 'Instrumento Benesse de Fatores Psicossociais (rascunho)',
  version: '0.1.0',
  status: 'draft',
  description:
    'Rascunho de 30 itens em 10 dimensões, com escala de concordância de 5 pontos. Pontos de corte provisórios. Requer revisão e validação por psicólogo(a) responsável.',
  scaleLabels: SCALE_AGREEMENT,
  cutoffs: DEFAULT_CUTOFFS,
  dimensions: [
    D('demandas', 'Demandas e carga de trabalho', 'Volume, ritmo e prazos em relação ao tempo e aos recursos disponíveis.'),
    D('controle', 'Autonomia e controle', 'Margem para decidir como, quando e em que ordem executar o trabalho.'),
    D('apoio_chefia', 'Apoio da chefia', 'Suporte, orientação e disponibilidade da liderança imediata.'),
    D('apoio_colegas', 'Apoio dos colegas', 'Cooperação e suporte entre pares.'),
    D('relacionamentos', 'Relacionamentos e conduta', 'Conflitos, tratamento desrespeitoso, assédio e violência no trabalho.', 4),
    D('papel', 'Clareza de papel', 'Clareza de responsabilidades, objetivos e expectativas.'),
    D('mudancas', 'Gestão de mudanças', 'Comunicação e participação em mudanças organizacionais.'),
    D('reconhecimento', 'Reconhecimento e recompensas', 'Reconhecimento do esforço e coerência entre esforço e retorno.'),
    D('justica', 'Justiça organizacional', 'Percepção de equidade nas regras, decisões e oportunidades.'),
    D('equilibrio', 'Jornada e equilíbrio trabalho-vida', 'Duração e previsibilidade da jornada, descanso e interferência na vida pessoal.'),
  ],
  items: [
    R('dem1', 'demandas', 'Com frequência tenho mais tarefas do que consigo concluir no meu horário.'),
    R('dem2', 'demandas', 'Preciso trabalhar em ritmo acelerado durante grande parte da jornada.'),
    R('dem3', 'demandas', 'Os prazos que recebo são difíceis de cumprir com os recursos que tenho.'),
    P('con1', 'controle', 'Tenho liberdade para decidir como executar as minhas tarefas.'),
    P('con2', 'controle', 'Posso organizar a ordem e o momento das minhas atividades.'),
    P('con3', 'controle', 'Sou consultado(a) sobre decisões que afetam o meu trabalho.'),
    P('ach1', 'apoio_chefia', 'Minha chefia imediata está disponível quando preciso de ajuda.'),
    P('ach2', 'apoio_chefia', 'Minha chefia dá orientações claras sobre o que espera do meu trabalho.'),
    P('ach3', 'apoio_chefia', 'Sinto que posso levar problemas à minha chefia sem ser prejudicado(a).'),
    P('aco1', 'apoio_colegas', 'Posso contar com a ajuda dos meus colegas quando tenho dificuldade.'),
    P('aco2', 'apoio_colegas', 'Existe cooperação entre as pessoas da minha equipe.'),
    P('aco3', 'apoio_colegas', 'Meus colegas me respeitam e me tratam bem.'),
    R('rel1', 'relacionamentos', 'Presenciei ou sofri tratamento desrespeitoso, humilhação ou intimidação no trabalho nos últimos 12 meses.'),
    R('rel2', 'relacionamentos', 'Conflitos entre pessoas no meu ambiente de trabalho não são resolvidos.'),
    R('rel3', 'relacionamentos', 'Já me senti ameaçado(a) ou inseguro(a) no trabalho por comportamento de outras pessoas (colegas, chefias ou público).'),
    P('pap1', 'papel', 'Sei claramente quais são as minhas responsabilidades.'),
    P('pap2', 'papel', 'Sei quais resultados são esperados de mim.'),
    R('pap3', 'papel', 'Recebo orientações conflitantes de pessoas diferentes sobre o que devo fazer.'),
    P('mud1', 'mudancas', 'Quando há mudanças na empresa, sou informado(a) com antecedência suficiente.'),
    P('mud2', 'mudancas', 'Tenho oportunidade de opinar sobre mudanças que afetam o meu trabalho.'),
    R('mud3', 'mudancas', 'As mudanças na empresa ocorrem de forma confusa ou sem explicação.'),
    P('rec1', 'reconhecimento', 'Meu esforço é reconhecido pela empresa.'),
    P('rec2', 'reconhecimento', 'O que recebo (salário, benefícios, oportunidades) é compatível com o que entrego.'),
    P('rec3', 'reconhecimento', 'Vejo perspectivas de desenvolvimento profissional aqui.'),
    P('jus1', 'justica', 'As regras da empresa são aplicadas da mesma forma para todos.'),
    P('jus2', 'justica', 'As decisões que me afetam são tomadas de forma justa e explicada.'),
    P('jus3', 'justica', 'Tenho canais seguros para registrar reclamações ou denúncias e confio neles.'),
    R('equ1', 'equilibrio', 'Minha jornada de trabalho interfere no meu descanso ou na minha vida pessoal.'),
    R('equ2', 'equilibrio', 'Sou frequentemente solicitado(a) fora do meu horário de trabalho.'),
    R('equ3', 'equilibrio', 'Tenho dificuldade de prever meus horários com antecedência.'),
  ],
};
