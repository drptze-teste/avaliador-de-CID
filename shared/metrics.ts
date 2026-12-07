import { isAdministrativeCid, isMentalHealthCid } from './csv';

export interface Attestation {
  id?: number;
  employeeRef: string;
  cid: string;
  startDate: string;
  endDate: string;
  daysLost: number;
  unit: string;
  sector: string;
}

export interface Summary {
  totalAttestations: number;
  medicalAttestations: number;
  administrativeAttestations: number;
  daysLost: number;
  distinctEmployees: number;
  /** dias perdidos / (colaboradores x dias corridos do período). null se faltar headcount. */
  absenteeismRate: number | null;
  mentalHealthSharePct: number;
  byMonth: { month: string; attestations: number; daysLost: number }[];
  byCid: { cid: string; attestations: number; daysLost: number }[];
  byAdministrative: { cid: string; attestations: number }[];
}

export function monthKey(d: string) { return d.slice(0, 7); }

export function summarize(att: Attestation[], headcount: number | null): Summary {
  const medical = att.filter((a) => !isAdministrativeCid(a.cid));
  const admin = att.filter((a) => isAdministrativeCid(a.cid));
  const daysLost = att.reduce((s, a) => s + a.daysLost, 0);
  const months = new Map<string, { attestations: number; daysLost: number }>();
  for (const a of att) {
    const k = monthKey(a.startDate);
    const m = months.get(k) ?? { attestations: 0, daysLost: 0 };
    m.attestations++; m.daysLost += a.daysLost; months.set(k, m);
  }
  const cids = new Map<string, { attestations: number; daysLost: number }>();
  for (const a of medical) {
    const c = cids.get(a.cid) ?? { attestations: 0, daysLost: 0 };
    c.attestations++; c.daysLost += a.daysLost; cids.set(a.cid, c);
  }
  const adm = new Map<string, number>();
  for (const a of admin) adm.set(a.cid, (adm.get(a.cid) ?? 0) + 1);

  let rate: number | null = null;
  if (headcount && att.length) {
    const start = att.reduce((m, a) => (a.startDate < m ? a.startDate : m), att[0].startDate);
    const end = att.reduce((m, a) => (a.endDate > m ? a.endDate : m), att[0].endDate);
    const span = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
    rate = Math.round((daysLost / (headcount * Math.max(span, 1))) * 100000) / 1000; // %
  }
  const mental = medical.filter((a) => isMentalHealthCid(a.cid)).length;
  return {
    totalAttestations: att.length,
    medicalAttestations: medical.length,
    administrativeAttestations: admin.length,
    daysLost,
    distinctEmployees: new Set(att.map((a) => a.employeeRef)).size,
    absenteeismRate: rate,
    mentalHealthSharePct: medical.length ? Math.round((mental / medical.length) * 1000) / 10 : 0,
    byMonth: [...months.entries()].sort().map(([month, v]) => ({ month, ...v })),
    byCid: [...cids.entries()].map(([cid, v]) => ({ cid, ...v })).sort((a, b) => b.attestations - a.attestations),
    byAdministrative: [...adm.entries()].map(([cid, attestations]) => ({ cid, attestations })).sort((a, b) => b.attestations - a.attestations),
  };
}

export interface RecurrenceCase {
  employeeRef: string; // pseudônimo
  cid: string;
  occurrences: number;
  daysLost: number;
  unit: string;
  sector: string;
}

/** Colaboradores com 2+ afastamentos médicos pelo mesmo CID dentro de `windowDays` (início a início). */
export function recurrence(att: Attestation[], windowDays = 180): RecurrenceCase[] {
  const groups = new Map<string, Attestation[]>();
  for (const a of att) {
    if (isAdministrativeCid(a.cid)) continue;
    const k = `${a.employeeRef}|${a.cid}`;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(a);
  }
  const out: RecurrenceCase[] = [];
  for (const list of groups.values()) {
    list.sort((x, y) => x.startDate.localeCompare(y.startDate));
    let best: Attestation[] = [];
    for (let i = 0; i < list.length; i++) {
      const win = list.filter((b) => {
        const diff = (Date.parse(b.startDate) - Date.parse(list[i].startDate)) / 86400000;
        return diff >= 0 && diff <= windowDays;
      });
      if (win.length > best.length) best = win;
    }
    if (best.length >= 2) {
      const last = best[best.length - 1];
      out.push({
        employeeRef: last.employeeRef, cid: last.cid, occurrences: best.length,
        daysLost: best.reduce((s, b) => s + b.daysLost, 0), unit: last.unit, sector: last.sector,
      });
    }
  }
  return out.sort((a, b) => b.occurrences - a.occurrences || b.daysLost - a.daysLost);
}

export interface Alert {
  type: 'incidencia' | 'recorrencia' | 'adesao';
  priority: 'alta' | 'media' | 'baixa';
  message: string;
  unit: string;
}

/**
 * Alertas derivados dos dados (nada fixo):
 *  - incidência: crescimento >= 20% de atestados por CID entre os últimos 90 dias e os 90 anteriores
 *    (mínimo de 3 ocorrências no período recente, e grupo com >= minGroup colaboradores distintos).
 *  - recorrência: casos com 3+ ocorrências na janela.
 */
export function deriveAlerts(att: Attestation[], today: string, minGroup = 5): Alert[] {
  const alerts: Alert[] = [];
  const t = Date.parse(today);
  const inRange = (d: string, from: number, to: number) => {
    const diff = (t - Date.parse(d)) / 86400000;
    return diff >= from && diff < to;
  };
  const keys = new Set(att.filter((a) => !isAdministrativeCid(a.cid)).map((a) => `${a.unit}|${a.cid}`));
  for (const key of keys) {
    const [unit, cid] = key.split('|');
    const rows = att.filter((a) => a.unit === unit && a.cid === cid);
    const recent = rows.filter((a) => inRange(a.startDate, 0, 90));
    const prev = rows.filter((a) => inRange(a.startDate, 90, 180));
    const people = new Set(recent.map((a) => a.employeeRef)).size;
    if (recent.length >= 3 && people >= Math.min(minGroup, 3)) {
      const growth = prev.length ? ((recent.length - prev.length) / prev.length) * 100 : 100;
      if (growth >= 20) {
        alerts.push({
          type: 'incidencia',
          priority: growth >= 50 ? 'alta' : 'media',
          message: `Aumento de ${Math.round(growth)}% de atestados do CID ${cid} em ${unit} (${prev.length} → ${recent.length} nos últimos 90 dias).`,
          unit,
        });
      }
    }
  }
  for (const r of recurrence(att).filter((c) => c.occurrences >= 3)) {
    alerts.push({
      type: 'recorrencia', priority: 'alta', unit: r.unit,
      message: `Recorrência: um colaborador com ${r.occurrences} afastamentos pelo CID ${r.cid} em ${r.unit}/${r.sector}.`,
    });
  }
  return alerts;
}

/** Suprime linhas de tabela por grupo com menos de k colaboradores distintos. */
export function groupBySector(att: Attestation[], k: number) {
  const map = new Map<string, { unit: string; sector: string; people: Set<string>; attestations: number; daysLost: number }>();
  for (const a of att) {
    const key = `${a.unit}|${a.sector}`;
    const g = map.get(key) ?? { unit: a.unit, sector: a.sector, people: new Set<string>(), attestations: 0, daysLost: 0 };
    g.people.add(a.employeeRef); g.attestations++; g.daysLost += a.daysLost; map.set(key, g);
  }
  return [...map.values()].map((g) =>
    g.people.size < k
      ? { unit: g.unit, sector: g.sector, suppressed: true as const }
      : { unit: g.unit, sector: g.sector, suppressed: false as const, attestations: g.attestations, daysLost: g.daysLost, people: g.people.size },
  );
}
