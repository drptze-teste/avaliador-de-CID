import { describe, expect, it } from 'vitest';
import { DEFAULT_INSTRUMENT, validateInstrument } from '../shared/instrument';
import { aggregate, classify, dimensionScore, itemRisk, suggestProbability, validateAnswers } from '../shared/scoring';
import { riskLevel, riskScore } from '../shared/risk';
import { normalizeCid, parseAttestationsCsv, parseCsv, toIsoDate } from '../shared/csv';
import { deriveAlerts, groupBySector, recurrence, summarize } from '../shared/metrics';

const inst = DEFAULT_INSTRUMENT;
const allAnswers = (v: number, protectiveV = v) =>
  Object.fromEntries(inst.items.map((i) => [i.id, i.polarity === 'risk' ? v : protectiveV]));

describe('instrumento', () => {
  it('o instrumento padrão é válido', () => {
    expect(validateInstrument(inst).ok).toBe(true);
  });
  it('rejeita item apontando para dimensão inexistente e cutoffs fora de ordem', () => {
    const bad = { ...inst, cutoffs: { ...inst.cutoffs, moderate: 80 }, items: [{ ...inst.items[0], dimension: 'x' }] };
    const r = validateInstrument(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.join(' ')).toMatch(/crescentes/);
      expect(r.errors.join(' ')).toMatch(/inexistente/);
    }
  });
});

describe('pontuação', () => {
  it('normaliza polaridades', () => {
    expect(itemRisk(5, 'risk', 5)).toBe(100);
    expect(itemRisk(1, 'risk', 5)).toBe(0);
    expect(itemRisk(5, 'protective', 5)).toBe(0);
    expect(itemRisk(1, 'protective', 5)).toBe(100);
  });
  it('pior cenário = 100, melhor = 0', () => {
    expect(dimensionScore(inst, 'demandas', allAnswers(5, 1))).toBe(100);
    expect(dimensionScore(inst, 'controle', allAnswers(5, 1))).toBe(100);
    expect(dimensionScore(inst, 'demandas', allAnswers(1, 5))).toBe(0);
  });
  it('dimensão com menos da metade dos itens respondidos é nula', () => {
    expect(dimensionScore(inst, 'demandas', { dem1: 5 })).toBeNull();
  });
  it('classifica pelos cortes', () => {
    expect(classify(10, inst.cutoffs)).toBe('baixo');
    expect(classify(40, inst.cutoffs)).toBe('moderado');
    expect(classify(65, inst.cutoffs)).toBe('alto');
    expect(classify(90, inst.cutoffs)).toBe('critico');
  });
  it('probabilidade sugerida cresce com a exposição', () => {
    expect([5, 20, 30, 50, 80].map(suggestProbability)).toEqual([1, 2, 3, 4, 5]);
  });
  it('valida respostas', () => {
    expect(validateAnswers(inst, allAnswers(3))).toEqual([]);
    expect(validateAnswers(inst, { dem1: 3 }).join()).toMatch(/80%/);
    expect(validateAnswers(inst, { ...allAnswers(3), dem1: 9 }).join()).toMatch(/inválido/);
    expect(validateAnswers(inst, { ...allAnswers(3), zzz: 3 }).join()).toMatch(/desconhecido/);
  });
});

describe('k-anonimato', () => {
  const groups = [
    { id: 1, label: 'Matriz/Operacional', headcount: 20 },
    { id: 2, label: 'Matriz/Adm', headcount: 10 },
    { id: 3, label: 'Sul/Vendas', headcount: 4 },
  ];
  const mk = (groupId: number, n: number) => Array.from({ length: n }, () => ({ groupId, answers: allAnswers(4, 2) }));
  it('suprime grupos abaixo do mínimo e aplica supressão complementar', () => {
    const r = aggregate(inst, [...mk(1, 8), ...mk(2, 6), ...mk(3, 2)], groups, 5);
    const g3 = r.groups.find((g) => g.groupId === 3)!;
    expect(g3.suppressed).toBe(true);
    expect(g3.suppressionReason).toBe('minimo');
    expect(g3.dimensions).toHaveLength(0);
    // com só um grupo suprimido, o menor grupo exibido (grupo 2, n=6) também é suprimido
    const g2 = r.groups.find((g) => g.groupId === 2)!;
    expect(g2.suppressed).toBe(true);
    expect(g2.suppressionReason).toBe('complementar');
    expect(r.groups.find((g) => g.groupId === 1)!.suppressed).toBe(false);
    expect(r.total.suppressed).toBe(false);
  });
  it('não suprime complementarmente quando nenhum grupo é suprimido', () => {
    const r = aggregate(inst, [...mk(1, 8), ...mk(2, 6)], groups, 5);
    expect(r.groups.filter((g) => g.suppressed && g.respondents > 0)).toHaveLength(0);
  });
  it('total abaixo do mínimo é suprimido e participação é calculada', () => {
    const r = aggregate(inst, mk(1, 3), groups, 5);
    expect(r.total.suppressed).toBe(true);
    const ok = aggregate(inst, mk(1, 10), groups, 5);
    expect(ok.groups[0].participationPct).toBe(50);
  });
});

describe('matriz de risco', () => {
  it('multiplica e classifica', () => {
    expect(riskScore(4, 5)).toBe(20);
    expect([riskLevel(2), riskLevel(6), riskLevel(12), riskLevel(20)]).toEqual(['baixo', 'moderado', 'alto', 'critico']);
  });
});

describe('csv', () => {
  it('parseia aspas, ; e vírgula', () => {
    expect(parseCsv('a;b\n"x;y";2\n')).toEqual([['a', 'b'], ['x;y', '2']]);
    expect(parseCsv('a,b\n1,"he said ""hi"""\n')).toEqual([['a', 'b'], ['1', 'he said "hi"']]);
  });
  it('normaliza CID e datas', () => {
    expect(normalizeCid('m545')).toBe('M54.5');
    expect(normalizeCid('F41')).toBe('F41');
    expect(normalizeCid('adm-odonto')).toBe('ADM-ODONTO');
    expect(normalizeCid('U07')).toBeNull();
    expect(normalizeCid('xx')).toBeNull();
    expect(toIsoDate('31/02/2025')).toBeNull();
    expect(toIsoDate('05/03/2025')).toBe('2025-03-05');
  });
  const head = 'ID Colaborador;Código CID;Data Início;Data Fim;Unidade;Setor\n';
  it('importa linhas válidas e reporta inválidas com número da linha', () => {
    const r = parseAttestationsCsv(
      head + 'E1;M54.5;2025-01-10;2025-01-12;Matriz;Op\nE2;ZZZ;2025-01-10;2025-01-12;Matriz;Op\nE3;F41;2025-02-10;2025-02-01;Matriz;Op\nE1;M54.5;2025-01-10;2025-01-12;Matriz;Op\n',
    );
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].daysLost).toBe(3);
    expect(r.errors.map((e) => e.line)).toEqual([3, 4]);
    expect(r.warnings.join()).toMatch(/duplicado/);
  });
  it('recusa colunas com dados pessoais e IDs que parecem CPF', () => {
    const a = parseAttestationsCsv('Nome;ID Colaborador;CID;Inicio;Fim;Unidade;Setor\nx;1;M54;2025-01-01;2025-01-02;U;S\n');
    expect(a.rows).toHaveLength(0);
    expect(a.errors[0].message).toMatch(/dados pessoais/);
    const b = parseAttestationsCsv(head + '123.456.789-09;M54.5;2025-01-10;2025-01-12;Matriz;Op\n');
    expect(b.errors[0].message).toMatch(/CPF/);
  });
});

describe('métricas', () => {
  const att = [
    { employeeRef: 'a', cid: 'M54.5', startDate: '2025-01-10', endDate: '2025-01-12', daysLost: 3, unit: 'Matriz', sector: 'Op' },
    { employeeRef: 'a', cid: 'M54.5', startDate: '2025-02-10', endDate: '2025-02-11', daysLost: 2, unit: 'Matriz', sector: 'Op' },
    { employeeRef: 'b', cid: 'F41', startDate: '2025-02-01', endDate: '2025-02-05', daysLost: 5, unit: 'Sul', sector: 'Adm' },
    { employeeRef: 'c', cid: 'ADM-ODONTO', startDate: '2025-03-01', endDate: '2025-03-01', daysLost: 1, unit: 'Sul', sector: 'Adm' },
  ];
  it('resume sem tratar CID desconhecido como médico e separa administrativos', () => {
    const s = summarize(att, 100);
    expect(s.totalAttestations).toBe(4);
    expect(s.administrativeAttestations).toBe(1);
    expect(s.medicalAttestations).toBe(3);
    expect(s.daysLost).toBe(11);
    expect(s.mentalHealthSharePct).toBeCloseTo(33.3, 1);
    expect(s.byMonth.map((m) => m.month)).toEqual(['2025-01', '2025-02', '2025-03']);
    expect(s.absenteeismRate).toBeGreaterThan(0);
  });
  it('detecta recorrência dentro da janela e ignora fora dela', () => {
    expect(recurrence(att, 180)).toHaveLength(1);
    expect(recurrence(att, 10)).toHaveLength(0);
  });
  it('suprime setores com menos de k pessoas', () => {
    const g = groupBySector(att, 2);
    expect(g.every((x) => x.suppressed)).toBe(false); // Matriz/Op tem 1 pessoa -> suprimido; Sul/Adm tem 2 -> exibido
    expect(g.find((x) => x.sector === 'Op')!.suppressed).toBe(true);
    expect(g.find((x) => x.sector === 'Adm')!.suppressed).toBe(false);
  });
  it('gera alerta de incidência a partir dos dados', () => {
    const today = '2025-06-01';
    const rows = [
      ...[1, 2, 3].map((n) => ({ employeeRef: `p${n}`, cid: 'M54.5', startDate: `2025-05-${10 + n}`, endDate: `2025-05-${10 + n}`, daysLost: 1, unit: 'Matriz', sector: 'Op' })),
      { employeeRef: 'p9', cid: 'M54.5', startDate: '2025-02-20', endDate: '2025-02-20', daysLost: 1, unit: 'Matriz', sector: 'Op' },
    ];
    const alerts = deriveAlerts(rows, today);
    expect(alerts.some((a) => a.type === 'incidencia' && /M54\.5/.test(a.message))).toBe(true);
  });
});

import { TEMPLATES } from '../shared/templates';
import { itemsFromCsvRows, slugify } from '../shared/instrument';

describe('modelos e importação de itens', () => {
  it('todos os modelos da biblioteca são instrumentos válidos e nascem como rascunho', () => {
    for (const t of TEMPLATES) {
      const r = validateInstrument(t.instrument);
      expect(r.ok, `${t.id}: ${r.ok ? '' : r.errors.join('; ')}`).toBe(true);
      expect(t.instrument.status).toBe('draft');
    }
  });
  it('HSE-IT tem 35 itens e 7 dimensões; só "Mudanças" usa escala própria', () => {
    const hse = TEMPLATES.find((t) => t.id === 'hse-it')!.instrument;
    expect(hse.items).toHaveLength(35);
    expect(hse.dimensions).toHaveLength(7);
    const own = hse.items.filter((i) => i.scaleLabels).map((i) => i.dimension);
    expect(new Set(own)).toEqual(new Set(['mudancas']));
  });
  it('importa itens de CSV criando dimensões e validando polaridade/escala', () => {
    const rows = parseCsv('dimensao;texto;polaridade;escala\nDemandas;Item A;risco;Nunca|Raramente|Às vezes|Frequentemente|Sempre\nDemandas;Item B;protetivo;\nApoio;Item C;risco;\n');
    const r = itemsFromCsvRows(rows, [], 5);
    expect(r.errors).toEqual([]);
    expect(r.dimensions.map((d) => d.name)).toEqual(['Demandas', 'Apoio']);
    expect(r.items.map((i) => i.polarity)).toEqual(['risk', 'protective', 'risk']);
    expect(r.items[0].scaleLabels).toHaveLength(5);
    const bad = itemsFromCsvRows(parseCsv('dimensao;texto;polaridade;escala\nX;Item;talvez;\nY;Item;risco;a|b\n'), [], 5);
    expect(bad.errors).toHaveLength(2);
    expect(itemsFromCsvRows(parseCsv('a;b\n1;2\n'), [], 5).errors[0]).toMatch(/Cabeçalho/);
  });
  it('reaproveita dimensões existentes pelo nome e gera ids únicos', () => {
    const existing = [{ id: 'demandas', name: 'Demandas', description: '', defaultSeverity: 3 }];
    const r = itemsFromCsvRows(parseCsv('dimensao;texto;polaridade\nDemandas;X;risco\nDemandas 2;Y;risco\n'), existing, 5);
    expect(r.dimensions.map((d) => d.id)).toEqual(['demandas_2']);
    expect(slugify('Gestão de Mudanças!')).toBe('gestao_de_mudancas');
  });
});
