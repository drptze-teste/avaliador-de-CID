import { DEFAULT_CUTOFFS, DEFAULT_INSTRUMENT, SCALE_AGREEMENT, type Dimension, type Instrument, type Item } from './instrument';

export interface InstrumentTemplate {
  id: string;
  name: string;
  summary: string;
  /** Origem e cautelas de uso, mostradas ao(à) psicólogo(a). */
  notes: string[];
  instrument: Instrument;
}

export interface ReferenceEntry {
  name: string;
  about: string;
  caveats: string;
}

const FREQ = ['Nunca', 'Raramente', 'Às vezes', 'Frequentemente', 'Sempre'];

const dim = (id: string, name: string, description: string, defaultSeverity = 3): Dimension => ({ id, name, description, defaultSeverity });
const r = (id: string, dimension: string, text: string, scaleLabels?: string[]): Item => ({ id, dimension, text, polarity: 'risk', ...(scaleLabels ? { scaleLabels } : {}) });
const p = (id: string, dimension: string, text: string, scaleLabels?: string[]): Item => ({ id, dimension, text, polarity: 'protective', ...(scaleLabels ? { scaleLabels } : {}) });

/**
 * Estrutura do HSE Management Standards Indicator Tool (35 itens, 7 dimensões).
 * ATENÇÃO: os itens abaixo são uma TRADUÇÃO DE TRABALHO, reconstituída sem acesso ao texto oficial
 * durante o desenvolvimento e SEM adaptação transcultural/validação no Brasil. Conferir contra a
 * fonte oficial (HSE, Reino Unido) e os termos de uso antes de qualquer uso em laudo.
 */
const HSE_IT: Instrument = {
  id: 'hse-it-trabalho',
  name: 'Modelo HSE-IT (35 itens) — tradução de trabalho',
  version: '0.1.0',
  status: 'draft',
  description:
    'Estrutura do HSE Management Standards Indicator Tool: demandas, controle, apoio da chefia, apoio dos colegas, relacionamentos, papel e mudanças. Tradução de trabalho, não validada no Brasil.',
  scaleLabels: FREQ,
  cutoffs: DEFAULT_CUTOFFS,
  dimensions: [
    dim('demandas', 'Demandas', 'Carga, ritmo, prazos e pausas.'),
    dim('controle', 'Controle', 'Autonomia sobre o que, como e quando fazer o trabalho.'),
    dim('apoio_chefia', 'Apoio da chefia', 'Incentivo, retorno e suporte da liderança imediata.'),
    dim('apoio_colegas', 'Apoio dos colegas', 'Ajuda, respeito e escuta entre pares.'),
    dim('relacionamentos', 'Relacionamentos', 'Conflito, hostilidade, assédio e intimidação.', 4),
    dim('papel', 'Papel', 'Clareza de atribuições, metas e contribuição do trabalho.'),
    dim('mudancas', 'Mudanças', 'Consulta e clareza em mudanças organizacionais.'),
  ],
  items: [
    r('dem1', 'demandas', 'Preciso trabalhar de forma muito intensa.'),
    r('dem2', 'demandas', 'Sofro pressões de tempo irrealistas.'),
    r('dem3', 'demandas', 'Preciso deixar algumas tarefas de lado porque tenho trabalho demais.'),
    r('dem4', 'demandas', 'Sou pressionado(a) a trabalhar por muitas horas.'),
    r('dem5', 'demandas', 'Preciso trabalhar muito rápido.'),
    r('dem6', 'demandas', 'Tenho prazos impossíveis de cumprir.'),
    r('dem7', 'demandas', 'Preciso me esforçar muito no trabalho.'),
    r('dem8', 'demandas', 'Não consigo fazer pausas suficientes.'),
    p('con1', 'controle', 'Posso decidir quando fazer uma pausa.'),
    p('con2', 'controle', 'Tenho voz sobre o meu ritmo de trabalho.'),
    p('con3', 'controle', 'Posso escolher como realizo o meu trabalho.'),
    p('con4', 'controle', 'Posso escolher o que faço no trabalho.'),
    p('con5', 'controle', 'Tenho alguma influência sobre a forma como trabalho.'),
    p('con6', 'controle', 'Meu horário de trabalho pode ser flexível.'),
    p('ach1', 'apoio_chefia', 'Recebo retorno de apoio sobre o trabalho que faço.'),
    p('ach2', 'apoio_chefia', 'Posso contar com minha chefia imediata para me ajudar com um problema de trabalho.'),
    p('ach3', 'apoio_chefia', 'Posso conversar com minha chefia imediata sobre algo no trabalho que me chateou ou irritou.'),
    p('ach4', 'apoio_chefia', 'Sou apoiado(a) quando realizo trabalhos emocionalmente exigentes.'),
    p('ach5', 'apoio_chefia', 'Minha chefia imediata me incentiva no trabalho.'),
    p('aco1', 'apoio_colegas', 'Quando o trabalho fica difícil, meus colegas me ajudam.'),
    p('aco2', 'apoio_colegas', 'Recebo dos meus colegas a ajuda e o apoio de que preciso.'),
    p('aco3', 'apoio_colegas', 'Recebo dos meus colegas o respeito que mereço.'),
    p('aco4', 'apoio_colegas', 'Meus colegas estão dispostos a ouvir meus problemas relacionados ao trabalho.'),
    r('rel1', 'relacionamentos', 'Sofro assédio pessoal na forma de palavras ou comportamentos hostis.'),
    r('rel2', 'relacionamentos', 'Há atrito ou raiva entre colegas.'),
    r('rel3', 'relacionamentos', 'Sofro intimidação (bullying) no trabalho.'),
    r('rel4', 'relacionamentos', 'As relações no trabalho são tensas.'),
    p('pap1', 'papel', 'Tenho clareza do que se espera de mim no trabalho.'),
    p('pap2', 'papel', 'Sei como fazer para realizar o meu trabalho.'),
    p('pap3', 'papel', 'Tenho clareza sobre minhas atribuições e responsabilidades.'),
    p('pap4', 'papel', 'Tenho clareza sobre as metas e os objetivos do meu departamento.'),
    p('pap5', 'papel', 'Entendo como o meu trabalho contribui para o objetivo geral da organização.'),
    p('mud1', 'mudancas', 'Tenho oportunidades suficientes para questionar a gestão sobre mudanças no trabalho.', SCALE_AGREEMENT),
    p('mud2', 'mudancas', 'Os funcionários são sempre consultados sobre mudanças no trabalho.', SCALE_AGREEMENT),
    p('mud3', 'mudancas', 'Quando há mudanças, tenho clareza de como elas funcionarão na prática.', SCALE_AGREEMENT),
  ],
};

const BLANK: Instrument = {
  id: 'novo-instrumento',
  name: 'Novo instrumento',
  version: '0.1.0',
  status: 'draft',
  description: 'Instrumento em branco: defina escala, dimensões e itens.',
  scaleLabels: SCALE_AGREEMENT,
  cutoffs: DEFAULT_CUTOFFS,
  dimensions: [dim('dimensao1', 'Dimensão 1', 'Descreva a dimensão.')],
  items: [p('item1', 'dimensao1', 'Texto do item.')],
};

export const TEMPLATES: InstrumentTemplate[] = [
  {
    id: 'benesse',
    name: 'Benesse — fatores psicossociais (rascunho próprio)',
    summary: '30 itens, 10 dimensões, escala de concordância de 5 pontos. Redação original.',
    notes: ['Não validado psicometricamente.', 'Pontos de corte provisórios: definir com o(a) psicólogo(a).'],
    instrument: { ...DEFAULT_INSTRUMENT, id: 'benesse-psicossocial-copia' },
  },
  {
    id: 'hse-it',
    name: 'HSE-IT — 35 itens, 7 dimensões (tradução de trabalho)',
    summary: 'Estrutura do HSE Management Standards Indicator Tool, muito citado em consultorias.',
    notes: [
      'Tradução de trabalho, sem adaptação transcultural nem validação no Brasil: conferir com a fonte oficial e os termos de uso.',
      'As referências de comparação da HSE são percentis do Reino Unido: não use como ponto de corte no Brasil sem estudo local.',
      'Dimensão "Mudanças" usa escala de concordância; as demais, frequência (escala própria por item).',
    ],
    instrument: HSE_IT,
  },
  {
    id: 'branco',
    name: 'Em branco',
    summary: 'Ponto de partida para montar do zero ou importar itens de uma planilha CSV.',
    notes: ['Use "Importar itens (CSV)" para colar uma versão validada obtida na literatura/licença oficial.'],
    instrument: BLANK,
  },
];

/**
 * Catálogo de referência SEM itens: apenas orienta a pesquisa da profissional.
 * Informações resumidas e a CONFIRMAR nas fontes oficiais (licença, versão brasileira, direitos de uso).
 */
export const REFERENCE_CATALOG: ReferenceEntry[] = [
  {
    name: 'COPSOQ III (Copenhagen Psychosocial Questionnaire)',
    about: 'Questionário internacional com versões curta, média e longa; avalia demandas, influência, apoio, liderança, recompensas, segurança, saúde e bem-estar.',
    caveats: 'A rede COPSOQ informa uso comercial livre seguindo suas diretrizes; adaptações devem ser coordenadas com a rede. Validações brasileiras encontradas são preliminares (estrutura de 7 fatores). Importe os itens da versão licenciada/validada via CSV.',
  },
  {
    name: 'JCQ — Job Content Questionnaire (Karasek)',
    about: 'Modelo demanda-controle(-apoio social).',
    caveats: 'Verificar licenciamento e a versão em português adotada no Brasil antes de uso comercial.',
  },
  {
    name: 'ERI — Effort-Reward Imbalance (Siegrist)',
    about: 'Modelo de desequilíbrio esforço-recompensa (inclui comprometimento excessivo).',
    caveats: 'Verificar versão em português validada e condições de uso.',
  },
  {
    name: 'EACT / ITRA (Ferreira & Mendes)',
    about: 'Escala de Avaliação do Contexto de Trabalho, de origem brasileira.',
    caveats: 'Verificar direitos de uso e a versão de referência antes de incorporar.',
  },
];

/** Modelo de CSV para importação de itens: dimensao;texto;polaridade;escala (escala opcional, separada por |). */
export const ITEMS_CSV_TEMPLATE =
  'dimensao;texto;polaridade;escala\n' +
  'Demandas;Preciso trabalhar de forma muito intensa.;risco;Nunca|Raramente|Às vezes|Frequentemente|Sempre\n' +
  'Controle;Posso escolher como realizo o meu trabalho.;protetivo;\n';
