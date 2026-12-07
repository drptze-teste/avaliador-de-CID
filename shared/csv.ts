// Parser CSV mínimo (sem dependências) + validação de importação de atestados.

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const delim = (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cur += '"'; i++; } else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cur += ch;
  }
  row.push(cur);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

export interface AttestationInput {
  employeeRef: string;
  cid: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  daysLost: number;
  unit: string;
  sector: string;
}

export interface ImportResult {
  rows: AttestationInput[];
  errors: { line: number; message: string }[];
  warnings: string[];
  totalLines: number;
}

const norm = (h: string) =>
  h.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

const COLS: Record<string, keyof AttestationInput> = {
  idcolaborador: 'employeeRef', id: 'employeeRef', colaborador: 'employeeRef',
  codigocid: 'cid', cid: 'cid',
  datainicio: 'startDate', inicio: 'startDate',
  datafim: 'endDate', fim: 'endDate',
  unidade: 'unit', filial: 'unit',
  setor: 'sector',
};

/** Colunas que indicam dado pessoal direto: a importação é recusada (minimização, LGPD). */
const FORBIDDEN = ['nome', 'nomecompleto', 'cpf', 'rg', 'nascimento', 'datanascimento', 'email', 'telefone', 'celular', 'endereco', 'matricula'];

export function toIsoDate(s: string): string | null {
  const t = s.trim();
  let y: number, m: number, d: number;
  let mt = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (mt) { y = +mt[1]; m = +mt[2]; d = +mt[3]; }
  else if ((mt = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/))) { d = +mt[1]; m = +mt[2]; y = +mt[3]; }
  else return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function daysBetweenInclusive(start: string, end: string): number {
  const a = Date.parse(start + 'T00:00:00Z');
  const b = Date.parse(end + 'T00:00:00Z');
  return Math.round((b - a) / 86400000) + 1;
}

/** Normaliza código CID: "m545" -> "M54.5"; "ADM-odonto" -> "ADM-ODONTO". Retorna null se inválido. */
export function normalizeCid(raw: string): string | null {
  const t = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (/^ADM-[A-Z0-9]{2,20}$/.test(t)) return t;
  const m = t.match(/^([A-TV-Z]\d{2})\.?(\d{1,2})?$/);
  if (!m) return null;
  return m[2] ? `${m[1]}.${m[2]}` : m[1];
}

export const isAdministrativeCid = (cid: string) => cid.startsWith('ADM-');
export const isMentalHealthCid = (cid: string) => cid.startsWith('F');

export function parseAttestationsCsv(text: string): ImportResult {
  const table = parseCsv(text);
  const result: ImportResult = { rows: [], errors: [], warnings: [], totalLines: Math.max(0, table.length - 1) };
  if (table.length === 0) {
    result.errors.push({ line: 0, message: 'Arquivo vazio.' });
    return result;
  }
  const header = table[0].map(norm);
  const forbidden = header.filter((h) => FORBIDDEN.includes(h));
  if (forbidden.length) {
    result.errors.push({
      line: 1,
      message: `Colunas com dados pessoais não são aceitas (${forbidden.join(', ')}). Remova-as e use um identificador anonimizado.`,
    });
    return result;
  }
  const idx: Partial<Record<keyof AttestationInput, number>> = {};
  header.forEach((h, i) => { const k = COLS[h]; if (k && idx[k] === undefined) idx[k] = i; });
  const required: (keyof AttestationInput)[] = ['employeeRef', 'cid', 'startDate', 'endDate', 'unit', 'sector'];
  const missing = required.filter((k) => idx[k] === undefined);
  if (missing.length) {
    result.errors.push({
      line: 1,
      message: 'Colunas obrigatórias ausentes: ID Colaborador, Código CID, Data Início, Data Fim, Unidade, Setor.',
    });
    return result;
  }
  const seen = new Set<string>();
  for (let r = 1; r < table.length; r++) {
    const line = r + 1;
    const get = (k: keyof AttestationInput) => (table[r][idx[k]!] ?? '').trim();
    const employeeRef = get('employeeRef');
    const cid = normalizeCid(get('cid'));
    const startDate = toIsoDate(get('startDate'));
    const endDate = toIsoDate(get('endDate'));
    const unit = get('unit');
    const sector = get('sector');
    const errs: string[] = [];
    if (!employeeRef) errs.push('ID do colaborador vazio');
    if (/\d{3}\.?\d{3}\.?\d{3}-?\d{2}/.test(employeeRef)) errs.push('o ID parece um CPF; use um identificador anonimizado');
    if (!cid) errs.push(`CID inválido ("${get('cid')}")`);
    if (!startDate) errs.push(`data início inválida ("${get('startDate')}")`);
    if (!endDate) errs.push(`data fim inválida ("${get('endDate')}")`);
    if (startDate && endDate && endDate < startDate) errs.push('data fim anterior à data início');
    if (!unit) errs.push('unidade vazia');
    if (!sector) errs.push('setor vazio');
    if (errs.length) { result.errors.push({ line, message: errs.join('; ') }); continue; }
    const key = `${employeeRef}|${cid}|${startDate}|${endDate}`;
    if (seen.has(key)) { result.warnings.push(`Linha ${line}: registro duplicado ignorado.`); continue; }
    seen.add(key);
    const daysLost = daysBetweenInclusive(startDate!, endDate!);
    if (daysLost > 365) result.warnings.push(`Linha ${line}: afastamento de ${daysLost} dias — confira as datas.`);
    result.rows.push({ employeeRef, cid: cid!, startDate: startDate!, endDate: endDate!, daysLost, unit, sector });
  }
  return result;
}
