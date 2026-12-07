import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { z, ZodError } from 'zod';
import type { DB } from './db';
import {
  createSession, destroySession, hashPassword, loadUser, rateLimiter, readCookie,
  requireAuth, requireRole, sessionCookieMaxAge, sha256, verifyPassword,
} from './auth';
import { buildSummaryPrompt, type GenText } from './ai';
import { validateInstrument, type Instrument } from '../shared/instrument';
import { REFERENCE_CATALOG, TEMPLATES } from '../shared/templates';
import { aggregate, suggestProbability, validateAnswers, classify, BAND_LABEL, type Respondent } from '../shared/scoring';
import { LEVEL_LABEL, riskLevel, riskScore } from '../shared/risk';
import { parseAttestationsCsv } from '../shared/csv';
import { deriveAlerts, groupBySector, recurrence, summarize, type Attestation } from '../shared/metrics';

export interface AppOptions {
  db: DB;
  secret: string;
  production?: boolean;
  genText?: GenText | null;
}

const MIN_GROUP_ABSENTEEISM = 5;
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sem caracteres ambíguos

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const bad = (m: string) => new HttpError(400, m);
const notFound = (what: string) => new HttpError(404, `${what} não encontrado(a).`);
const conflict = (m: string) => new HttpError(409, m);

const wrap = (fn: (req: Request, res: Response) => unknown) => (req: Request, res: Response, next: NextFunction) => {
  Promise.resolve().then(() => fn(req, res)).catch(next);
};

const today = () => new Date().toISOString().slice(0, 10);
const intParam = (v: string) => { const n = Number(v); if (!Number.isInteger(n) || n < 1) throw bad('Identificador inválido.'); return n; };
const optStr = z.string().trim().max(2000).default('');
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export function createApp(opts: AppOptions) {
  const { db, secret } = opts;
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.set('query parser', 'simple'); // evita o parser 'qs' (advisories de DoS) nas query strings

  app.use(
    helmet({
      // Em desenvolvimento o Vite injeta scripts inline (HMR); CSP estrita só em produção.
      contentSecurityPolicy: opts.production
        ? { directives: { 'default-src': ["'self'"], 'img-src': ["'self'", 'data:'], 'style-src': ["'self'", "'unsafe-inline'"], 'script-src': ["'self'"] } }
        : false,
    }),
  );
  app.use(express.json({ limit: '6mb' }));

  // Proteção CSRF: requisições que alteram estado precisam vir da mesma origem.
  app.use((req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origin = req.headers.origin;
    if (origin) {
      try { if (new URL(origin).host !== req.headers.host) return void res.status(403).json({ error: 'Origem não permitida.' }); }
      catch { return void res.status(403).json({ error: 'Origem inválida.' }); }
    }
    next();
  });
  app.use(loadUser(db));

  const audit = (req: Request | null, action: string, entity: string, entityId: string | number | null, detail?: unknown) =>
    db.prepare('INSERT INTO audit_log (user_id, action, entity, entity_id, detail) VALUES (?,?,?,?,?)')
      .run(req?.user?.id ?? null, action, entity, entityId == null ? null : String(entityId), detail ? JSON.stringify(detail) : null);

  const pseudonym = (clientId: number, ref: string) =>
    crypto.createHmac('sha256', secret).update(`${clientId}:${ref}`).digest('hex').slice(0, 12);

  // ---------- helpers de domínio ----------
  const getClient = (id: number) => {
    const c = db.prepare('SELECT * FROM clients WHERE id = ?').get(id) as any;
    if (!c) throw notFound('Cliente');
    return c;
  };
  const getCampaign = (id: number) => {
    const c = db.prepare('SELECT * FROM campaigns WHERE id = ?').get(id) as any;
    if (!c) throw notFound('Avaliação');
    return c;
  };
  const getInstrument = (id: string, version: string): Instrument => {
    const row = db.prepare('SELECT definition FROM instruments WHERE id = ? AND version = ?').get(id, version) as any;
    if (!row) throw notFound('Instrumento');
    return JSON.parse(row.definition);
  };
  const assertEditable = (campaign: any) => {
    if (campaign.signed_at) throw conflict('Avaliação assinada pelo responsável técnico: reabra-a para editar.');
  };
  const groupLabel = (g: { unit: string; sector: string }) => `${g.unit} / ${g.sector}`;

  const campaignGroups = (campaignId: number) =>
    db.prepare(
      `SELECT g.id, g.unit, g.sector, cg.headcount FROM campaign_groups cg JOIN groups g ON g.id = cg.group_id
       WHERE cg.campaign_id = ? ORDER BY g.unit, g.sector`,
    ).all(campaignId) as { id: number; unit: string; sector: string; headcount: number }[];

  const computeResults = (campaign: any) => {
    const instrument = getInstrument(campaign.instrument_id, campaign.instrument_version);
    const groups = campaignGroups(campaign.id);
    const respondents = (db.prepare('SELECT group_id, answers FROM responses WHERE campaign_id = ?').all(campaign.id) as any[]).map(
      (r): Respondent => ({ groupId: r.group_id, answers: JSON.parse(r.answers) }),
    );
    const agg = aggregate(instrument, respondents, groups.map((g) => ({ id: g.id, label: groupLabel(g), headcount: g.headcount })), campaign.min_group_size);
    return { instrument, groups, agg };
  };

  const riskRows = (campaignId: number) => {
    const rows = db.prepare(
      `SELECT r.*, g.unit, g.sector FROM risks r LEFT JOIN groups g ON g.id = r.group_id
       WHERE r.campaign_id = ? ORDER BY (r.probability * r.severity) DESC, r.id`,
    ).all(campaignId) as any[];
    return rows.map((r) => {
      const score = riskScore(r.probability, r.severity);
      return {
        id: r.id, groupId: r.group_id, scope: r.group_id ? groupLabel(r) : 'Empresa toda', dimensionId: r.dimension_id,
        hazard: r.hazard, source: r.source, exposed: r.exposed, probability: r.probability, severity: r.severity,
        score, level: riskLevel(score), levelLabel: LEVEL_LABEL[riskLevel(score)],
        existingMeasures: r.existing_measures, justification: r.justification, origin: r.origin, reviewed: !!r.reviewed,
      };
    });
  };

  const stableHash = (obj: unknown) => crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex');

  // ---------- AUTH ----------
  const loginLimit = rateLimiter(10, 15 * 60_000);
  const cookieOpts = () => `Path=/; HttpOnly; SameSite=Lax; Max-Age=${sessionCookieMaxAge()}${opts.production ? '; Secure' : ''}`;

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

  app.post('/api/auth/login', wrap((req, res) => {
    if (!loginLimit(req.ip ?? 'x')) throw new HttpError(429, 'Muitas tentativas. Tente novamente em alguns minutos.');
    const { email, password } = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
    const u = db.prepare('SELECT * FROM users WHERE email = ? AND active = 1').get(email.toLowerCase()) as any;
    // Executa o scrypt mesmo se o usuário não existir, para não vazar existência por tempo de resposta.
    const ok = u ? verifyPassword(password, u.password_hash) : (verifyPassword(password, 'scrypt$00$00'), false);
    if (!u || !ok) throw new HttpError(401, 'E-mail ou senha inválidos.');
    const token = createSession(db, u.id);
    res.setHeader('Set-Cookie', `sid=${encodeURIComponent(token)}; ${cookieOpts()}`);
    audit({ user: { id: u.id } } as any, 'login', 'user', u.id);
    res.json({ id: u.id, email: u.email, name: u.name, role: u.role, registry: u.registry });
  }));

  app.post('/api/auth/logout', (req, res) => {
    const t = readCookie(req, 'sid');
    if (t) destroySession(db, t);
    res.setHeader('Set-Cookie', `sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => res.json(req.user));

  app.post('/api/auth/password', requireAuth, wrap((req, res) => {
    const b = z.object({ current: z.string(), next: z.string().min(10, 'A nova senha precisa de ao menos 10 caracteres.') }).parse(req.body);
    const u = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as any;
    if (!verifyPassword(b.current, u.password_hash)) throw new HttpError(401, 'Senha atual incorreta.');
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(b.next), req.user!.id);
    audit(req, 'password_change', 'user', req.user!.id);
    res.json({ ok: true });
  }));

  // ---------- USUÁRIOS (admin) ----------
  app.get('/api/users', requireRole('admin'), (_req, res) =>
    res.json(db.prepare('SELECT id, email, name, role, registry, active FROM users ORDER BY name').all()));

  app.post('/api/users', requireRole('admin'), wrap((req, res) => {
    const b = z.object({
      email: z.string().email(), name: z.string().trim().min(2), role: z.enum(['admin', 'psychologist', 'consultant']),
      registry: z.string().trim().max(40).optional(), password: z.string().min(10, 'A senha precisa de ao menos 10 caracteres.'),
    }).parse(req.body);
    if (b.role === 'psychologist' && !b.registry) throw bad('Informe o registro profissional (CRP) do(a) psicólogo(a).');
    try {
      const r = db.prepare('INSERT INTO users (email, name, role, registry, password_hash) VALUES (?,?,?,?,?)')
        .run(b.email.toLowerCase(), b.name, b.role, b.registry ?? null, hashPassword(b.password));
      audit(req, 'create', 'user', Number(r.lastInsertRowid), { role: b.role });
      res.status(201).json({ id: Number(r.lastInsertRowid) });
    } catch (e: any) {
      if (String(e.message).includes('UNIQUE')) throw conflict('Já existe usuário com este e-mail.');
      throw e;
    }
  }));

  app.patch('/api/users/:id', requireRole('admin'), wrap((req, res) => {
    const id = intParam(req.params.id);
    const b = z.object({
      active: z.boolean().optional(), role: z.enum(['admin', 'psychologist', 'consultant']).optional(),
      name: z.string().trim().min(2).optional(), registry: z.string().trim().max(40).nullable().optional(),
      password: z.string().min(10).optional(),
    }).parse(req.body);
    if (id === req.user!.id && (b.active === false || (b.role && b.role !== 'admin'))) throw conflict('Você não pode remover o próprio acesso de administrador.');
    const cur = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as any;
    if (!cur) throw notFound('Usuário');
    db.prepare('UPDATE users SET active=?, role=?, name=?, registry=?, password_hash=? WHERE id=?').run(
      b.active === undefined ? cur.active : b.active ? 1 : 0, b.role ?? cur.role, b.name ?? cur.name,
      b.registry === undefined ? cur.registry : b.registry, b.password ? hashPassword(b.password) : cur.password_hash, id,
    );
    if (b.active === false) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    audit(req, 'update', 'user', id, { ...b, password: b.password ? '***' : undefined });
    res.json({ ok: true });
  }));

  // ---------- INSTRUMENTOS ----------
  app.get('/api/instruments', requireAuth, (_req, res) => {
    const rows = db.prepare(
      `SELECT i.id, i.version, i.name, i.status,
              (SELECT COUNT(*) FROM campaigns c WHERE c.instrument_id = i.id AND c.instrument_version = i.version) AS usedBy
       FROM instruments i ORDER BY i.created_at DESC, i.rowid DESC`,
    ).all() as any[];
    res.json(rows.map((r) => ({ ...r, editable: r.usedBy === 0 })));
  });

  app.get('/api/instrument-templates', requireAuth, (_req, res) =>
    res.json({
      templates: TEMPLATES.map((t) => ({ id: t.id, name: t.name, summary: t.summary, notes: t.notes, items: t.instrument.items.length, dimensions: t.instrument.dimensions.length })),
      references: REFERENCE_CATALOG,
    }));

  const instrumentUsage = (id: string, version: string) =>
    (db.prepare('SELECT COUNT(*) n FROM campaigns WHERE instrument_id = ? AND instrument_version = ?').get(id, version) as any).n as number;
  const instrumentExists = (id: string, version: string) => !!db.prepare('SELECT 1 FROM instruments WHERE id=? AND version=?').get(id, version);
  const saveNewInstrument = (ins: Instrument) =>
    db.prepare('INSERT INTO instruments (id, version, name, status, definition) VALUES (?,?,?,?,?)').run(ins.id, ins.version, ins.name, 'draft', JSON.stringify(ins));

  // Cria um rascunho editável a partir de um modelo da biblioteca.
  app.post('/api/instruments/from-template', requireRole('admin', 'psychologist'), wrap((req, res) => {
    const b = z.object({ templateId: z.string(), id: z.string(), name: z.string().trim().min(2).max(120), version: z.string().default('0.1.0') }).parse(req.body);
    const t = TEMPLATES.find((x) => x.id === b.templateId);
    if (!t) throw notFound('Modelo');
    const v = validateInstrument({ ...structuredClone(t.instrument), id: b.id, name: b.name, version: b.version, status: 'draft', validatedBy: undefined });
    if (!v.ok) throw bad(v.errors.join(' '));
    if (instrumentExists(b.id, b.version)) throw conflict('Já existe um instrumento com este id e versão.');
    saveNewInstrument(v.instrument);
    audit(req, 'create_from_template', 'instrument', `${b.id}@${b.version}`, { template: b.templateId });
    res.status(201).json({ id: b.id, version: b.version });
  }));

  // Duplica um instrumento (nova versão do mesmo id, ou novo id), sempre como rascunho.
  app.post('/api/instruments/:id/:version/clone', requireRole('admin', 'psychologist'), wrap((req, res) => {
    const src = getInstrument(req.params.id, req.params.version);
    const b = z.object({ id: z.string().optional(), version: z.string(), name: z.string().trim().min(2).max(120).optional() }).parse(req.body);
    const newId = b.id ?? src.id;
    const copy = { ...structuredClone(src), id: newId, version: b.version, name: b.name ?? (newId === src.id ? src.name : `${src.name} (cópia)`), status: 'draft' as const, validatedBy: undefined };
    const v = validateInstrument(copy);
    if (!v.ok) throw bad(v.errors.join(' '));
    if (instrumentExists(newId, b.version)) throw conflict('Já existe um instrumento com este id e versão.');
    saveNewInstrument(v.instrument);
    audit(req, 'clone', 'instrument', `${newId}@${b.version}`, { from: `${src.id}@${src.version}` });
    res.status(201).json({ id: newId, version: b.version });
  }));

  // Edita um instrumento AINDA NÃO usado em avaliação. Qualquer edição remove a validação anterior.
  app.put('/api/instruments/:id/:version', requireRole('admin', 'psychologist'), wrap((req, res) => {
    const { id, version } = req.params;
    getInstrument(id, version);
    if (instrumentUsage(id, version) > 0) throw conflict('Este instrumento já foi usado em avaliação e não pode ser alterado. Duplique-o como nova versão.');
    const v = validateInstrument({ ...req.body, id, version, status: 'draft', validatedBy: undefined });
    if (!v.ok) throw bad(v.errors.join(' '));
    db.prepare('UPDATE instruments SET name=?, status=?, definition=? WHERE id=? AND version=?').run(v.instrument.name, 'draft', JSON.stringify(v.instrument), id, version);
    audit(req, 'update', 'instrument', `${id}@${version}`);
    res.json({ ok: true });
  }));

  app.delete('/api/instruments/:id/:version', requireRole('admin', 'psychologist'), wrap((req, res) => {
    const { id, version } = req.params;
    getInstrument(id, version);
    if (instrumentUsage(id, version) > 0) throw conflict('Instrumento usado em avaliação não pode ser excluído.');
    db.prepare('DELETE FROM instruments WHERE id=? AND version=?').run(id, version);
    db.prepare('UPDATE clients SET default_instrument = NULL WHERE default_instrument = ?').run(`${id}@${version}`);
    audit(req, 'delete', 'instrument', `${id}@${version}`);
    res.json({ ok: true });
  }));

  // Instrumento preferencial por cliente (decisão do responsável técnico).
  app.patch('/api/clients/:id/default-instrument', requireRole('admin', 'psychologist'), wrap((req, res) => {
    const clientId = intParam(req.params.id); getClient(clientId);
    const b = z.object({ instrument: z.string().nullable() }).parse(req.body);
    if (b.instrument) {
      const [iid, ver] = b.instrument.split('@');
      if (!iid || !ver || !instrumentExists(iid, ver)) throw notFound('Instrumento');
    }
    db.prepare('UPDATE clients SET default_instrument = ? WHERE id = ?').run(b.instrument, clientId);
    audit(req, 'set_default_instrument', 'client', clientId, { instrument: b.instrument });
    res.json({ ok: true });
  }));

  app.get('/api/instruments/:id/:version', requireAuth, wrap((req, res) => {
    res.json(getInstrument(req.params.id, req.params.version));
  }));

  app.post('/api/instruments', requireRole('admin', 'psychologist'), wrap((req, res) => {
    const v = validateInstrument({ ...req.body, status: 'draft', validatedBy: undefined });
    if (!v.ok) throw bad(v.errors.join(' '));
    const ins = v.instrument;
    if (db.prepare('SELECT 1 FROM instruments WHERE id=? AND version=?').get(ins.id, ins.version)) throw conflict('Esta versão já existe: incremente "version".');
    db.prepare('INSERT INTO instruments (id, version, name, status, definition) VALUES (?,?,?,?,?)').run(ins.id, ins.version, ins.name, 'draft', JSON.stringify(ins));
    audit(req, 'create', 'instrument', `${ins.id}@${ins.version}`);
    res.status(201).json({ ok: true });
  }));

  app.post('/api/instruments/:id/:version/validate', requireRole('psychologist'), wrap((req, res) => {
    const ins = getInstrument(req.params.id, req.params.version);
    ins.status = 'validated';
    ins.validatedBy = `${req.user!.name}${req.user!.registry ? ` (${req.user!.registry})` : ''}`;
    db.prepare('UPDATE instruments SET status=?, definition=? WHERE id=? AND version=?').run('validated', JSON.stringify(ins), ins.id, ins.version);
    audit(req, 'validate', 'instrument', `${ins.id}@${ins.version}`);
    res.json({ ok: true });
  }));

  // ---------- CLIENTES E GRUPOS ----------
  const clientSchema = z.object({
    name: z.string().trim().min(2), cnpj: z.string().trim().max(24).default(''),
    segment: z.string().trim().max(80).default(''), totalEmployees: z.number().int().min(0).default(0),
  });
  const mapClient = (c: any) => ({ id: c.id, name: c.name, cnpj: c.cnpj, segment: c.segment, totalEmployees: c.total_employees, defaultInstrument: c.default_instrument ?? null });

  app.get('/api/clients', requireAuth, (_req, res) =>
    res.json((db.prepare('SELECT * FROM clients ORDER BY name').all() as any[]).map(mapClient)));

  app.post('/api/clients', requireAuth, wrap((req, res) => {
    const b = clientSchema.parse(req.body);
    const r = db.prepare('INSERT INTO clients (name, cnpj, segment, total_employees) VALUES (?,?,?,?)').run(b.name, b.cnpj, b.segment, b.totalEmployees);
    audit(req, 'create', 'client', Number(r.lastInsertRowid));
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  }));

  app.get('/api/clients/:id', requireAuth, wrap((req, res) => res.json(mapClient(getClient(intParam(req.params.id))))));

  app.patch('/api/clients/:id', requireAuth, wrap((req, res) => {
    const id = intParam(req.params.id); getClient(id);
    const b = clientSchema.parse(req.body);
    db.prepare('UPDATE clients SET name=?, cnpj=?, segment=?, total_employees=? WHERE id=?').run(b.name, b.cnpj, b.segment, b.totalEmployees, id);
    audit(req, 'update', 'client', id);
    res.json({ ok: true });
  }));

  app.delete('/api/clients/:id', requireRole('admin'), wrap((req, res) => {
    const id = intParam(req.params.id); getClient(id);
    db.prepare('DELETE FROM clients WHERE id = ?').run(id);
    audit(req, 'delete', 'client', id);
    res.json({ ok: true });
  }));

  app.get('/api/clients/:id/groups', requireAuth, wrap((req, res) => {
    const id = intParam(req.params.id); getClient(id);
    res.json(db.prepare('SELECT id, unit, sector, headcount FROM groups WHERE client_id = ? ORDER BY unit, sector').all(id));
  }));

  const groupSchema = z.object({ unit: z.string().trim().min(1).max(80), sector: z.string().trim().min(1).max(80), headcount: z.number().int().min(0) });
  app.post('/api/clients/:id/groups', requireAuth, wrap((req, res) => {
    const id = intParam(req.params.id); getClient(id);
    const b = groupSchema.parse(req.body);
    try {
      const r = db.prepare('INSERT INTO groups (client_id, unit, sector, headcount) VALUES (?,?,?,?)').run(id, b.unit, b.sector, b.headcount);
      res.status(201).json({ id: Number(r.lastInsertRowid) });
    } catch (e: any) {
      if (String(e.message).includes('UNIQUE')) throw conflict('Esse grupo (unidade/setor) já existe.');
      throw e;
    }
  }));
  app.patch('/api/groups/:gid', requireAuth, wrap((req, res) => {
    const gid = intParam(req.params.gid);
    const b = groupSchema.parse(req.body);
    const used = db.prepare('SELECT 1 FROM campaign_groups WHERE group_id = ?').get(gid);
    const cur = db.prepare('SELECT * FROM groups WHERE id = ?').get(gid) as any;
    if (!cur) throw notFound('Grupo');
    if (used && (cur.unit !== b.unit || cur.sector !== b.sector)) throw conflict('Grupo já usado em avaliação: só o número de colaboradores pode mudar (não afeta avaliações existentes).');
    db.prepare('UPDATE groups SET unit=?, sector=?, headcount=? WHERE id=?').run(b.unit, b.sector, b.headcount, gid);
    res.json({ ok: true });
  }));
  app.delete('/api/groups/:gid', requireAuth, wrap((req, res) => {
    const gid = intParam(req.params.gid);
    if (db.prepare('SELECT 1 FROM campaign_groups WHERE group_id = ?').get(gid)) throw conflict('Grupo já usado em avaliação; não pode ser removido.');
    db.prepare('DELETE FROM groups WHERE id = ?').run(gid);
    res.json({ ok: true });
  }));

  // ---------- AVALIAÇÕES (campanhas NR-1) ----------
  const mapCampaign = (c: any) => ({
    id: c.id, clientId: c.client_id, name: c.name, instrumentId: c.instrument_id, instrumentVersion: c.instrument_version,
    status: c.status, minGroupSize: c.min_group_size, executiveNotes: c.executive_notes,
    signedName: c.signed_name, signedRegistry: c.signed_registry, signedAt: c.signed_at, signed: !!c.signed_at, createdAt: c.created_at,
  });

  app.get('/api/clients/:id/campaigns', requireAuth, wrap((req, res) => {
    const id = intParam(req.params.id); getClient(id);
    const rows = db.prepare('SELECT * FROM campaigns WHERE client_id = ? ORDER BY id DESC').all(id) as any[];
    res.json(rows.map((c) => ({
      ...mapCampaign(c),
      responses: (db.prepare('SELECT COUNT(*) n FROM responses WHERE campaign_id = ?').get(c.id) as any).n,
    })));
  }));

  app.post('/api/clients/:id/campaigns', requireAuth, wrap((req, res) => {
    const clientId = intParam(req.params.id); getClient(clientId);
    const b = z.object({
      name: z.string().trim().min(2), instrumentId: z.string(), instrumentVersion: z.string(),
      minGroupSize: z.number().int().min(3).default(5), groupIds: z.array(z.number().int()).optional(),
    }).parse(req.body);
    getInstrument(b.instrumentId, b.instrumentVersion);
    const all = db.prepare('SELECT id, headcount FROM groups WHERE client_id = ?').all(clientId) as { id: number; headcount: number }[];
    const chosen = b.groupIds ? all.filter((g) => b.groupIds!.includes(g.id)) : all;
    if (!chosen.length) throw bad('Cadastre ao menos um grupo (unidade/setor) antes de criar a avaliação.');
    const tx = db.transaction(() => {
      const r = db.prepare('INSERT INTO campaigns (client_id, name, instrument_id, instrument_version, min_group_size) VALUES (?,?,?,?,?)')
        .run(clientId, b.name, b.instrumentId, b.instrumentVersion, b.minGroupSize);
      const cid = Number(r.lastInsertRowid);
      const ins = db.prepare('INSERT INTO campaign_groups (campaign_id, group_id, headcount) VALUES (?,?,?)');
      for (const g of chosen) ins.run(cid, g.id, g.headcount);
      return cid;
    });
    const id = tx();
    audit(req, 'create', 'campaign', id);
    res.status(201).json({ id });
  }));

  app.get('/api/campaigns/:id', requireAuth, wrap((req, res) => {
    const c = getCampaign(intParam(req.params.id));
    const groups = campaignGroups(c.id).map((g) => ({
      ...g,
      issued: (db.prepare('SELECT COUNT(*) n FROM access_codes WHERE campaign_id=? AND group_id=?').get(c.id, g.id) as any).n,
      used: (db.prepare('SELECT COUNT(*) n FROM access_codes WHERE campaign_id=? AND group_id=? AND used_on IS NOT NULL').get(c.id, g.id) as any).n,
    }));
    res.json({ ...mapCampaign(c), groups, instrument: getInstrument(c.instrument_id, c.instrument_version).name });
  }));

  app.patch('/api/campaigns/:id', requireAuth, wrap((req, res) => {
    const c = getCampaign(intParam(req.params.id));
    assertEditable(c);
    const b = z.object({ name: z.string().trim().min(2).optional(), executiveNotes: z.string().max(20000).optional(), status: z.enum(['draft', 'open', 'closed']).optional() }).parse(req.body);
    if (b.status && b.status !== c.status) {
      const order = { draft: 0, open: 1, closed: 2 } as const;
      if (order[b.status as keyof typeof order] < order[c.status as keyof typeof order]) throw conflict('Não é possível voltar o status da avaliação.');
    }
    db.prepare('UPDATE campaigns SET name=?, executive_notes=?, status=? WHERE id=?').run(b.name ?? c.name, b.executiveNotes ?? c.executive_notes, b.status ?? c.status, c.id);
    if (b.status && b.status !== c.status) audit(req, `status_${b.status}`, 'campaign', c.id);
    res.json({ ok: true });
  }));

  app.delete('/api/campaigns/:id', requireRole('admin'), wrap((req, res) => {
    const c = getCampaign(intParam(req.params.id));
    db.prepare('DELETE FROM campaigns WHERE id = ?').run(c.id);
    audit(req, 'delete', 'campaign', c.id);
    res.json({ ok: true });
  }));

  // Códigos de acesso: gerados em lote, devolvidos UMA vez em texto puro, guardados só como hash.
  app.post('/api/campaigns/:id/codes', requireAuth, wrap((req, res) => {
    const c = getCampaign(intParam(req.params.id));
    assertEditable(c);
    if (c.status !== 'open') throw conflict('Abra a avaliação antes de gerar códigos.');
    const b = z.object({ groupId: z.number().int(), count: z.number().int().min(1).max(2000) }).parse(req.body);
    const g = campaignGroups(c.id).find((x) => x.id === b.groupId);
    if (!g) throw notFound('Grupo da avaliação');
    const issued = (db.prepare('SELECT COUNT(*) n FROM access_codes WHERE campaign_id=? AND group_id=?').get(c.id, g.id) as any).n as number;
    if (issued + b.count > g.headcount) throw conflict(`Limite de códigos: o grupo tem ${g.headcount} colaboradores e já recebeu ${issued} código(s).`);
    const codes: string[] = [];
    const ins = db.prepare('INSERT INTO access_codes (code_hash, campaign_id, group_id) VALUES (?,?,?)');
    db.transaction(() => {
      while (codes.length < b.count) {
        const bytes = crypto.randomBytes(10);
        const code = Array.from(bytes, (x) => CODE_ALPHABET[x % CODE_ALPHABET.length]).join('');
        if (ins.run(sha256(code), c.id, g.id).changes) codes.push(code);
      }
    })();
    audit(req, 'issue_codes', 'campaign', c.id, { group: g.id, count: b.count });
    res.status(201).json({ group: groupLabel(g), codes });
  }));

  // ---------- PESQUISA PÚBLICA (anônima) ----------
  const surveyLimit = rateLimiter(60, 15 * 60_000);
  const lookupCode = (code: string) => {
    const row = db.prepare('SELECT * FROM access_codes WHERE code_hash = ?').get(sha256(code.trim().toUpperCase())) as any;
    if (!row || row.used_on) throw new HttpError(404, 'Código inválido ou já utilizado.');
    const c = getCampaign(row.campaign_id);
    if (c.status !== 'open') throw new HttpError(403, 'Esta pesquisa não está aberta.');
    return { row, campaign: c };
  };

  app.get('/api/public/survey/:code', wrap((req, res) => {
    if (!surveyLimit(req.ip ?? 'x')) throw new HttpError(429, 'Muitas tentativas. Aguarde alguns minutos.');
    const { campaign, row } = lookupCode(req.params.code);
    const ins = getInstrument(campaign.instrument_id, campaign.instrument_version);
    const g = db.prepare('SELECT unit, sector FROM groups WHERE id = ?').get(row.group_id) as any;
    const client = getClient(campaign.client_id);
    res.json({
      company: client.name, title: campaign.name, group: groupLabel(g), scaleLabels: ins.scaleLabels,
      items: ins.items.map((i) => ({ id: i.id, text: i.text, ...(i.scaleLabels ? { scaleLabels: i.scaleLabels } : {}) })),
    });
  }));

  app.post('/api/public/survey/:code', wrap((req, res) => {
    if (!surveyLimit(req.ip ?? 'x')) throw new HttpError(429, 'Muitas tentativas. Aguarde alguns minutos.');
    const { answers } = z.object({ answers: z.record(z.string(), z.number()) }).parse(req.body);
    const hash = sha256(req.params.code.trim().toUpperCase());
    db.transaction(() => {
      const { row, campaign } = lookupCode(req.params.code);
      const ins = getInstrument(campaign.instrument_id, campaign.instrument_version);
      const errs = validateAnswers(ins, answers);
      if (errs.length) throw bad(errs.join(' '));
      // Uso do código e resposta são gravados sem vínculo entre si (só a data do uso).
      const claimed = db.prepare('UPDATE access_codes SET used_on = ? WHERE code_hash = ? AND used_on IS NULL').run(today(), hash);
      if (claimed.changes !== 1) throw new HttpError(404, 'Código inválido ou já utilizado.');
      db.prepare('INSERT INTO responses (campaign_id, group_id, answers) VALUES (?,?,?)').run(campaign.id, row.group_id, JSON.stringify(answers));
    })();
    res.status(201).json({ ok: true });
  }));

  // ---------- RESULTADOS ----------
  app.get('/api/campaigns/:id/results', requireAuth, wrap((req, res) => {
    const c = getCampaign(intParam(req.params.id));
    const { instrument, agg } = computeResults(c);
    res.json({ instrument: { id: instrument.id, name: instrument.name, version: instrument.version, status: instrument.status, validatedBy: instrument.validatedBy, cutoffs: instrument.cutoffs, dimensions: instrument.dimensions }, minGroupSize: c.min_group_size, ...agg });
  }));

  // ---------- INVENTÁRIO DE RISCOS ----------
  app.get('/api/campaigns/:id/risks', requireAuth, wrap((req, res) => res.json(riskRows(getCampaign(intParam(req.params.id)).id))));

  // Gera SUGESTÕES a partir dos resultados (dimensões moderadas ou piores, só grupos não suprimidos).
  app.post('/api/campaigns/:id/risks/generate', requireAuth, wrap((req, res) => {
    const c = getCampaign(intParam(req.params.id)); assertEditable(c);
    const { instrument, agg } = computeResults(c);
    const exists = db.prepare('SELECT 1 FROM risks WHERE campaign_id=? AND dimension_id=? AND group_id IS ?');
    const ins = db.prepare(
      `INSERT INTO risks (campaign_id, group_id, dimension_id, hazard, source, exposed, probability, severity, origin, reviewed)
       VALUES (?,?,?,?,?,?,?,?, 'auto', 0)`,
    );
    let created = 0;
    db.transaction(() => {
      for (const scope of [agg.total, ...agg.groups]) {
        if (scope.suppressed) continue;
        for (const d of scope.dimensions) {
          if (d.band === 'baixo') continue;
          const gid = scope.groupId === 'total' ? null : scope.groupId;
          if (exists.get(c.id, d.dimensionId, gid)) continue;
          const dim = instrument.dimensions.find((x) => x.id === d.dimensionId)!;
          ins.run(c.id, gid, d.dimensionId, dim.name, dim.description,
            `${scope.label}: ${scope.respondents} respondente(s); ${d.exposedPct}% expostos; escore ${d.score} (${BAND_LABEL[d.band]}).`,
            suggestProbability(d.exposedPct), dim.defaultSeverity);
          created++;
        }
      }
    })();
    audit(req, 'generate_risks', 'campaign', c.id, { created });
    res.json({ created });
  }));

  const riskSchema = z.object({
    groupId: z.number().int().nullable().optional(), dimensionId: z.string().max(60).default('outro'),
    hazard: z.string().trim().min(2).max(300), source: optStr, exposed: optStr,
    probability: z.number().int().min(1).max(5), severity: z.number().int().min(1).max(5),
    existingMeasures: optStr, justification: optStr, reviewed: z.boolean().optional(),
  });

  app.post('/api/campaigns/:id/risks', requireAuth, wrap((req, res) => {
    const c = getCampaign(intParam(req.params.id)); assertEditable(c);
    const b = riskSchema.parse(req.body);
    if (b.groupId != null && !campaignGroups(c.id).some((g) => g.id === b.groupId)) throw bad('Grupo não pertence à avaliação.');
    const r = db.prepare(
      `INSERT INTO risks (campaign_id, group_id, dimension_id, hazard, source, exposed, probability, severity, existing_measures, justification, origin, reviewed)
       VALUES (?,?,?,?,?,?,?,?,?,?, 'manual', 1)`,
    ).run(c.id, b.groupId ?? null, b.dimensionId, b.hazard, b.source, b.exposed, b.probability, b.severity, b.existingMeasures, b.justification);
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  }));

  app.patch('/api/risks/:rid', requireAuth, wrap((req, res) => {
    const rid = intParam(req.params.rid);
    const cur = db.prepare('SELECT * FROM risks WHERE id = ?').get(rid) as any;
    if (!cur) throw notFound('Risco');
    assertEditable(getCampaign(cur.campaign_id));
    const b = riskSchema.partial().parse(req.body);
    db.prepare(
      `UPDATE risks SET hazard=?, source=?, exposed=?, probability=?, severity=?, existing_measures=?, justification=?, reviewed=? WHERE id=?`,
    ).run(b.hazard ?? cur.hazard, b.source ?? cur.source, b.exposed ?? cur.exposed, b.probability ?? cur.probability, b.severity ?? cur.severity,
      b.existingMeasures ?? cur.existing_measures, b.justification ?? cur.justification, b.reviewed === undefined ? cur.reviewed : b.reviewed ? 1 : 0, rid);
    audit(req, 'update', 'risk', rid);
    res.json({ ok: true });
  }));

  app.delete('/api/risks/:rid', requireAuth, wrap((req, res) => {
    const rid = intParam(req.params.rid);
    const cur = db.prepare('SELECT * FROM risks WHERE id = ?').get(rid) as any;
    if (!cur) throw notFound('Risco');
    assertEditable(getCampaign(cur.campaign_id));
    db.prepare('DELETE FROM risks WHERE id = ?').run(rid);
    audit(req, 'delete', 'risk', rid);
    res.json({ ok: true });
  }));

  // ---------- PLANO DE AÇÃO (5W2H) ----------
  const actionSchema = z.object({
    campaignId: z.number().int().nullable().optional(), riskId: z.number().int().nullable().optional(),
    what: z.string().trim().min(2).max(500), why: optStr, who: optStr, whereText: optStr, dueOn: dateStr.nullable().optional(),
    how: optStr, howMuch: optStr, indicator: optStr, status: z.enum(['planejada', 'em_andamento', 'concluida', 'cancelada']).default('planejada'),
  });
  const mapAction = (a: any) => ({
    id: a.id, campaignId: a.campaign_id, riskId: a.risk_id, what: a.what, why: a.why, who: a.who, whereText: a.where_text,
    dueOn: a.due_on, how: a.how, howMuch: a.how_much, indicator: a.indicator, status: a.status, completedOn: a.completed_on,
  });
  app.get('/api/clients/:id/actions', requireAuth, wrap((req, res) => {
    const id = intParam(req.params.id); getClient(id);
    res.json((db.prepare('SELECT * FROM actions WHERE client_id = ? ORDER BY due_on IS NULL, due_on, id').all(id) as any[]).map(mapAction));
  }));
  app.post('/api/clients/:id/actions', requireAuth, wrap((req, res) => {
    const id = intParam(req.params.id); getClient(id);
    const b = actionSchema.parse(req.body);
    if (b.campaignId) assertEditable(getCampaign(b.campaignId));
    const r = db.prepare(
      `INSERT INTO actions (client_id, campaign_id, risk_id, what, why, who, where_text, due_on, how, how_much, indicator, status, completed_on)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(id, b.campaignId ?? null, b.riskId ?? null, b.what, b.why, b.who, b.whereText, b.dueOn ?? null, b.how, b.howMuch, b.indicator, b.status, b.status === 'concluida' ? today() : null);
    audit(req, 'create', 'action', Number(r.lastInsertRowid));
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  }));
  app.patch('/api/actions/:aid', requireAuth, wrap((req, res) => {
    const aid = intParam(req.params.aid);
    const cur = db.prepare('SELECT * FROM actions WHERE id = ?').get(aid) as any;
    if (!cur) throw notFound('Ação');
    if (cur.campaign_id) assertEditable(getCampaign(cur.campaign_id));
    const b = actionSchema.partial().parse(req.body);
    const status = b.status ?? cur.status;
    db.prepare(
      `UPDATE actions SET risk_id=?, what=?, why=?, who=?, where_text=?, due_on=?, how=?, how_much=?, indicator=?, status=?, completed_on=? WHERE id=?`,
    ).run(b.riskId === undefined ? cur.risk_id : b.riskId, b.what ?? cur.what, b.why ?? cur.why, b.who ?? cur.who, b.whereText ?? cur.where_text,
      b.dueOn === undefined ? cur.due_on : b.dueOn, b.how ?? cur.how, b.howMuch ?? cur.how_much, b.indicator ?? cur.indicator, status,
      status === 'concluida' ? cur.completed_on ?? today() : null, aid);
    audit(req, 'update', 'action', aid);
    res.json({ ok: true });
  }));
  app.delete('/api/actions/:aid', requireAuth, wrap((req, res) => {
    const aid = intParam(req.params.aid);
    const cur = db.prepare('SELECT * FROM actions WHERE id = ?').get(aid) as any;
    if (!cur) throw notFound('Ação');
    if (cur.campaign_id) assertEditable(getCampaign(cur.campaign_id));
    db.prepare('DELETE FROM actions WHERE id = ?').run(aid);
    res.json({ ok: true });
  }));

  // ---------- AÇÕES REALIZADAS (ginástica laboral etc.) ----------
  const interventionSchema = z.object({
    unit: z.string().trim().min(1), sector: z.string().trim().min(1), type: z.string().trim().min(2).max(120),
    heldOn: dateStr, participants: z.number().int().min(0), modality: z.enum(['Presencial', 'Online']).default('Presencial'),
  });
  app.get('/api/clients/:id/interventions', requireAuth, wrap((req, res) => {
    const id = intParam(req.params.id); getClient(id);
    res.json((db.prepare('SELECT * FROM interventions WHERE client_id = ? ORDER BY held_on DESC').all(id) as any[])
      .map((i) => ({ id: i.id, unit: i.unit, sector: i.sector, type: i.type, heldOn: i.held_on, participants: i.participants, modality: i.modality })));
  }));
  app.post('/api/clients/:id/interventions', requireAuth, wrap((req, res) => {
    const id = intParam(req.params.id); getClient(id);
    const b = interventionSchema.parse(req.body);
    const r = db.prepare('INSERT INTO interventions (client_id, unit, sector, type, held_on, participants, modality) VALUES (?,?,?,?,?,?,?)')
      .run(id, b.unit, b.sector, b.type, b.heldOn, b.participants, b.modality);
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  }));
  app.delete('/api/interventions/:iid', requireAuth, wrap((req, res) => {
    db.prepare('DELETE FROM interventions WHERE id = ?').run(intParam(req.params.iid));
    res.json({ ok: true });
  }));

  // ---------- ABSENTEÍSMO / CID (indicador de apoio) ----------
  const loadAttestations = (clientId: number, q: { unit?: string; sector?: string; from?: string; to?: string }): Attestation[] => {
    const where = ['client_id = ?']; const args: any[] = [clientId];
    if (q.unit) { where.push('unit = ?'); args.push(q.unit); }
    if (q.sector) { where.push('sector = ?'); args.push(q.sector); }
    if (q.from) { where.push('start_date >= ?'); args.push(q.from); }
    if (q.to) { where.push('start_date <= ?'); args.push(q.to); }
    return (db.prepare(`SELECT * FROM attestations WHERE ${where.join(' AND ')}`).all(...args) as any[]).map((r) => ({
      id: r.id, employeeRef: r.employee_hash, cid: r.cid, startDate: r.start_date, endDate: r.end_date, daysLost: r.days_lost, unit: r.unit, sector: r.sector,
    }));
  };

  app.post('/api/clients/:id/attestations/import', requireAuth, wrap((req, res) => {
    const clientId = intParam(req.params.id); getClient(clientId);
    const b = z.object({ csv: z.string().min(1), filename: z.string().max(200).default('importacao.csv'), dryRun: z.boolean().default(true) }).parse(req.body);
    const parsed = parseAttestationsCsv(b.csv);
    if (b.dryRun || parsed.errors.length) {
      return res.json({ committed: false, totalLines: parsed.totalLines, valid: parsed.rows.length, errors: parsed.errors.slice(0, 200), errorCount: parsed.errors.length, warnings: parsed.warnings.slice(0, 50) });
    }
    let batchId = 0;
    db.transaction(() => {
      batchId = Number(db.prepare('INSERT INTO import_batches (client_id, user_id, filename, rows) VALUES (?,?,?,?)').run(clientId, req.user!.id, b.filename, parsed.rows.length).lastInsertRowid);
      const ins = db.prepare('INSERT INTO attestations (client_id, batch_id, employee_hash, cid, start_date, end_date, days_lost, unit, sector) VALUES (?,?,?,?,?,?,?,?,?)');
      for (const r of parsed.rows) ins.run(clientId, batchId, pseudonym(clientId, r.employeeRef), r.cid, r.startDate, r.endDate, r.daysLost, r.unit, r.sector);
    })();
    audit(req, 'import_attestations', 'client', clientId, { rows: parsed.rows.length, batchId });
    res.status(201).json({ committed: true, batchId, valid: parsed.rows.length, totalLines: parsed.totalLines, errors: [], errorCount: 0, warnings: parsed.warnings.slice(0, 50) });
  }));

  app.get('/api/clients/:id/import-batches', requireAuth, wrap((req, res) => {
    const id = intParam(req.params.id); getClient(id);
    res.json(db.prepare('SELECT id, filename, rows, created_at AS createdAt FROM import_batches WHERE client_id = ? ORDER BY id DESC').all(id));
  }));
  app.delete('/api/clients/:id/import-batches/:bid', requireRole('admin', 'psychologist'), wrap((req, res) => {
    const id = intParam(req.params.id); const bid = intParam(req.params.bid);
    db.prepare('DELETE FROM import_batches WHERE id = ? AND client_id = ?').run(bid, id);
    audit(req, 'delete_batch', 'client', id, { batchId: bid });
    res.json({ ok: true });
  }));

  /** Resumo agregado, com supressão de células pequenas. Nunca devolve linhas individuais. */
  const shapeAbsenteeism = (clientId: number, q: { unit?: string; sector?: string; from?: string; to?: string }) => {
    const client = getClient(clientId);
    const att = loadAttestations(clientId, q);
    const people = new Set(att.map((a) => a.employeeRef)).size;
    if (att.length && people < MIN_GROUP_ABSENTEEISM) return { suppressed: true as const, minPeople: MIN_GROUP_ABSENTEEISM };
    let headcount: number | null = client.total_employees || null;
    if (q.unit && q.sector) {
      const g = db.prepare('SELECT headcount FROM groups WHERE client_id=? AND unit=? AND sector=?').get(clientId, q.unit, q.sector) as any;
      headcount = g?.headcount ?? null;
    }
    const s = summarize(att, headcount);
    const small = s.byCid.filter((x) => x.attestations < 3);
    const byCid = [...s.byCid.filter((x) => x.attestations >= 3)];
    if (small.length) byCid.push({ cid: 'Outros (células pequenas)', attestations: small.reduce((a, x) => a + x.attestations, 0), daysLost: small.reduce((a, x) => a + x.daysLost, 0) });
    const rec = recurrence(att);
    const recByCid = new Map<string, number>();
    for (const r of rec) recByCid.set(r.cid, (recByCid.get(r.cid) ?? 0) + 1);
    const recurrenceAgg = [...recByCid.entries()].filter(([, n]) => n >= 3).map(([cid, employees]) => ({ cid, employees }));
    return {
      suppressed: false as const,
      summary: { ...s, byCid },
      recurrence: { employeesWithRecurrence: rec.length, byCid: recurrenceAgg, note: 'Casos individuais não são exibidos; só agregados com 3+ colaboradores.' },
      bySector: groupBySector(att, MIN_GROUP_ABSENTEEISM),
    };
  };

  app.get('/api/clients/:id/absenteeism', requireAuth, wrap((req, res) => {
    const q = z.object({ unit: z.string().optional(), sector: z.string().optional(), from: dateStr.optional(), to: dateStr.optional() }).parse(req.query);
    res.json(shapeAbsenteeism(intParam(req.params.id), q));
  }));

  app.get('/api/clients/:id/alerts', requireAuth, wrap((req, res) => {
    const clientId = intParam(req.params.id); getClient(clientId);
    const att = loadAttestations(clientId, {});
    const alerts = deriveAlerts(att, today());
    const groups = db.prepare('SELECT unit, sector, headcount FROM groups WHERE client_id = ?').all(clientId) as any[];
    const ints = db.prepare('SELECT * FROM interventions WHERE client_id = ?').all(clientId) as any[];
    for (const i of ints) {
      const g = groups.find((x) => x.unit === i.unit && x.sector === i.sector);
      if (g && g.headcount > 0 && i.participants / g.headcount < 0.5) {
        alerts.push({ type: 'adesao', priority: 'media', unit: i.unit, message: `Baixa adesão a "${i.type}" em ${i.unit}/${i.sector}: ${i.participants} de ${g.headcount} (${Math.round((i.participants / g.headcount) * 100)}%).` });
      }
    }
    res.json(alerts);
  }));

  // ---------- RELATÓRIO / ASSINATURA ----------
  const buildReport = (c: any, includeAbsenteeism: boolean) => {
    const client = getClient(c.client_id);
    const { instrument, agg } = computeResults(c);
    const risks = riskRows(c.id);
    const actions = (db.prepare('SELECT * FROM actions WHERE client_id = ? AND (campaign_id = ? OR campaign_id IS NULL) ORDER BY due_on IS NULL, due_on, id').all(c.client_id, c.id) as any[]).map(mapAction);
    const interventions = (db.prepare('SELECT * FROM interventions WHERE client_id = ? ORDER BY held_on').all(c.client_id) as any[])
      .map((i) => ({ type: i.type, unit: i.unit, sector: i.sector, heldOn: i.held_on, participants: i.participants, modality: i.modality }));
    const dataHash = stableHash({ results: agg, risks, actions });
    // Avaliação anterior encerrada, com o MESMO instrumento e versão (comparação só é válida assim).
    const prevRow = db.prepare(
      `SELECT * FROM campaigns WHERE client_id = ? AND id < ? AND status = 'closed' AND instrument_id = ? AND instrument_version = ? ORDER BY id DESC LIMIT 1`,
    ).get(c.client_id, c.id, c.instrument_id, c.instrument_version) as any;
    let previous: { name: string; dimensions: unknown[] } | null = null;
    if (prevRow) {
      const pt = computeResults(prevRow).agg.total;
      if (!pt.suppressed) previous = { name: prevRow.name, dimensions: pt.dimensions };
    }
    return {
      generatedAt: new Date().toISOString(),
      client: mapClient(client),
      campaign: mapCampaign(c),
      instrument: { id: instrument.id, name: instrument.name, version: instrument.version, status: instrument.status, validatedBy: instrument.validatedBy, cutoffs: instrument.cutoffs, dimensions: instrument.dimensions, scaleLabels: instrument.scaleLabels },
      results: agg,
      risks, actions, interventions, previous,
      absenteeism: includeAbsenteeism ? shapeAbsenteeism(c.client_id, {}) : null,
      dataHash,
      signature: c.signed_at ? { name: c.signed_name, registry: c.signed_registry, at: c.signed_at, hash: c.signed_hash, modifiedAfterSignature: c.signed_hash !== dataHash } : null,
      pendingReview: risks.filter((r) => !r.reviewed).length,
    };
  };

  app.get('/api/campaigns/:id/report', requireAuth, wrap((req, res) => {
    const c = getCampaign(intParam(req.params.id));
    res.json(buildReport(c, req.query.absenteeism === '1'));
  }));

  app.post('/api/campaigns/:id/sign', requireRole('psychologist'), wrap((req, res) => {
    const c = getCampaign(intParam(req.params.id));
    if (c.signed_at) throw conflict('Avaliação já assinada.');
    const b = z.object({ acknowledgeDraftInstrument: z.boolean().default(false) }).parse(req.body ?? {});
    if (c.status !== 'closed') throw conflict('Encerre a coleta antes de assinar.');
    if (!req.user!.registry) throw conflict('Seu usuário não possui registro profissional cadastrado.');
    const report = buildReport(c, false);
    if (report.pendingReview > 0) throw conflict(`Há ${report.pendingReview} risco(s) sugerido(s) ainda não revisado(s).`);
    if (report.risks.length === 0) throw conflict('O inventário de riscos está vazio.');
    if (report.instrument.status !== 'validated' && !b.acknowledgeDraftInstrument) {
      throw conflict('O instrumento ainda não foi validado. Valide-o ou confirme explicitamente que assume a responsabilidade pelo uso do rascunho.');
    }
    db.prepare('UPDATE campaigns SET signed_by=?, signed_name=?, signed_registry=?, signed_at=?, signed_hash=? WHERE id=?')
      .run(req.user!.id, req.user!.name, req.user!.registry, new Date().toISOString(), report.dataHash, c.id);
    audit(req, 'sign', 'campaign', c.id, { hash: report.dataHash, draftInstrument: report.instrument.status !== 'validated' });
    res.json({ ok: true });
  }));

  app.post('/api/campaigns/:id/reopen', requireRole('psychologist'), wrap((req, res) => {
    const c = getCampaign(intParam(req.params.id));
    if (!c.signed_at) throw conflict('A avaliação não está assinada.');
    db.prepare('UPDATE campaigns SET signed_by=NULL, signed_name=NULL, signed_registry=NULL, signed_at=NULL, signed_hash=NULL WHERE id=?').run(c.id);
    audit(req, 'reopen', 'campaign', c.id);
    res.json({ ok: true });
  }));

  // ---------- IA (rascunho de texto; servidor-side) ----------
  const aiLimit = rateLimiter(20, 60 * 60_000);
  app.post('/api/campaigns/:id/ai-summary', requireAuth, wrap(async (req, res) => {
    const c = getCampaign(intParam(req.params.id)); assertEditable(c);
    if (!opts.genText) throw new HttpError(503, 'IA não configurada: defina GEMINI_API_KEY no servidor.');
    if (!aiLimit(String(req.user!.id))) throw new HttpError(429, 'Limite de gerações por hora atingido.');
    const r = buildReport(c, false);
    if (r.results.total.suppressed) throw conflict('Respondentes insuficientes para gerar resumo (k-anonimato).');
    const client = getClient(c.client_id);
    const prompt = buildSummaryPrompt({
      segment: client.segment, respondents: r.results.total.respondents, participationPct: r.results.total.participationPct,
      dimensions: r.results.total.dimensions.map((d) => ({ name: d.name, score: d.score, band: BAND_LABEL[d.band], exposedPct: d.exposedPct })),
      risks: r.risks.map((x) => ({ hazard: x.hazard, level: x.levelLabel, scope: x.scope })),
      actions: r.actions.map((a) => ({ what: a.what, status: a.status })),
    });
    const text = await opts.genText(prompt);
    audit(req, 'ai_summary', 'campaign', c.id);
    res.json({ text });
  }));

  app.get('/api/audit', requireRole('admin'), (_req, res) =>
    res.json(db.prepare('SELECT a.id, a.at, a.action, a.entity, a.entity_id AS entityId, a.detail, u.name AS user FROM audit_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 300').all()));

  // ---------- erros ----------
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message });
    if (err instanceof ZodError) return void res.status(400).json({ error: err.issues.map((i) => `${i.path.join('.') || 'corpo'}: ${i.message}`).join('; ') });
    if ((err as any)?.type === 'entity.too.large') return void res.status(413).json({ error: 'Arquivo grande demais.' });
    console.error(err);
    res.status(500).json({ error: 'Erro interno.' });
  });

  return app;
}
