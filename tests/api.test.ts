import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openDb } from '../server/db';
import { createApp } from '../server/app';
import { hashPassword } from '../server/auth';
import { DEFAULT_INSTRUMENT } from '../shared/instrument';

let server: Server;
let base = '';
let db: ReturnType<typeof openDb>;
const prompts: string[] = [];

class Client {
  cookie = '';
  async req(method: string, url: string, body?: unknown, headers: Record<string, string> = {}) {
    const r = await fetch(base + url, {
      method,
      headers: { 'content-type': 'application/json', ...(this.cookie ? { cookie: this.cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = r.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0];
    const text = await r.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { /* vazio */ }
    return { status: r.status, body: json };
  }
  login(email: string, password: string) { return this.req('POST', '/api/auth/login', { email, password }); }
}

const answersAll = (v: number) => Object.fromEntries(DEFAULT_INSTRUMENT.items.map((i) => [i.id, v]));

beforeAll(async () => {
  db = openDb(':memory:');
  const add = db.prepare('INSERT INTO users (email, name, role, registry, password_hash) VALUES (?,?,?,?,?)');
  add.run('admin@t.com', 'Admin', 'admin', null, hashPassword('senha-admin-123'));
  add.run('psi@t.com', 'Dra. Ana', 'psychologist', 'CRP 06/123456', hashPassword('senha-psi-12345'));
  add.run('cons@t.com', 'Carlos', 'consultant', null, hashPassword('senha-cons-1234'));
  const app = createApp({ db, secret: 'test-secret', genText: async (p) => { prompts.push(p); return 'Rascunho de teste.'; } });
  await new Promise<void>((res) => { server = app.listen(0, '127.0.0.1', res); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server.close(); });

describe('autenticação e permissões', () => {
  it('bloqueia sem login e recusa credenciais erradas', async () => {
    expect((await new Client().req('GET', '/api/clients')).status).toBe(401);
    expect((await new Client().login('admin@t.com', 'errada')).status).toBe(401);
  });
  it('recusa origem estrangeira em requisições que alteram estado (CSRF)', async () => {
    const c = new Client();
    const r = await c.req('POST', '/api/auth/login', { email: 'admin@t.com', password: 'senha-admin-123' }, { origin: 'https://evil.example' });
    expect(r.status).toBe(403);
  });
  it('consultor não administra usuários nem assina', async () => {
    const c = new Client();
    expect((await c.login('cons@t.com', 'senha-cons-1234')).status).toBe(200);
    expect((await c.req('GET', '/api/users')).status).toBe(403);
    expect((await c.req('POST', '/api/campaigns/1/sign', {})).status).toBe(403);
  });
});

describe('fluxo NR-1 completo', () => {
  const cons = new Client();
  const psi = new Client();
  let clientId = 0; let campaignId = 0; let gBig = 0; let gMid = 0; let gSmall = 0;
  const codes: Record<string, string[]> = {};

  it('cria cliente, grupos e avaliação', async () => {
    await cons.login('cons@t.com', 'senha-cons-1234');
    await psi.login('psi@t.com', 'senha-psi-12345');
    clientId = (await cons.req('POST', '/api/clients', { name: 'Empresa Secreta Ltda', segment: 'Indústria', totalEmployees: 34 })).body.id;
    gBig = (await cons.req('POST', `/api/clients/${clientId}/groups`, { unit: 'Matriz', sector: 'Operacional', headcount: 20 })).body.id;
    gMid = (await cons.req('POST', `/api/clients/${clientId}/groups`, { unit: 'Matriz', sector: 'Administrativo', headcount: 10 })).body.id;
    gSmall = (await cons.req('POST', `/api/clients/${clientId}/groups`, { unit: 'Sul', sector: 'Vendas', headcount: 4 })).body.id;
    const r = await cons.req('POST', `/api/clients/${clientId}/campaigns`, { name: 'Avaliação 2026', instrumentId: DEFAULT_INSTRUMENT.id, instrumentVersion: DEFAULT_INSTRUMENT.version });
    expect(r.status).toBe(201);
    campaignId = r.body.id;
  });

  it('só gera códigos com a avaliação aberta e respeita o limite por grupo', async () => {
    expect((await cons.req('POST', `/api/campaigns/${campaignId}/codes`, { groupId: gBig, count: 1 })).status).toBe(409);
    expect((await cons.req('PATCH', `/api/campaigns/${campaignId}`, { status: 'open' })).status).toBe(200);
    expect((await cons.req('POST', `/api/campaigns/${campaignId}/codes`, { groupId: gSmall, count: 5 })).status).toBe(409); // limite = headcount 4
    for (const [g, n] of [[gBig, 8], [gMid, 6], [gSmall, 2]] as const) {
      const r = await cons.req('POST', `/api/campaigns/${campaignId}/codes`, { groupId: g, count: n });
      expect(r.status).toBe(201);
      codes[g] = r.body.codes;
    }
  });

  it('pesquisa é anônima: código usa-se uma vez e o banco não liga resposta ao código', async () => {
    const anon = new Client();
    const code = codes[gBig][0];
    const info = await anon.req('GET', `/api/public/survey/${code}`);
    expect(info.status).toBe(200);
    expect(info.body.items.length).toBe(DEFAULT_INSTRUMENT.items.length);
    expect(info.body.items[0].polarity).toBeUndefined();
    expect((await anon.req('POST', `/api/public/survey/${code}`, { answers: { dem1: 3 } })).status).toBe(400); // incompleto
    expect((await anon.req('POST', `/api/public/survey/${code}`, { answers: answersAll(4) })).status).toBe(201);
    expect((await anon.req('POST', `/api/public/survey/${code}`, { answers: answersAll(4) })).status).toBe(404); // reuso
    expect((await anon.req('GET', '/api/public/survey/INVALIDO123')).status).toBe(404);
    const cols = (db.prepare('PRAGMA table_info(responses)').all() as any[]).map((c) => c.name);
    expect(cols.sort()).toEqual(['answers', 'campaign_id', 'group_id', 'id']);
    const dump = JSON.stringify(db.prepare('SELECT * FROM responses').all()) + JSON.stringify(db.prepare('SELECT * FROM access_codes').all());
    expect(dump).not.toContain(code); // código em texto puro não é armazenado
  });

  it('submete o restante das respostas', async () => {
    const anon = new Client();
    const all: [string, number][] = [
      ...codes[gBig].slice(1).map((c) => [c, 5] as [string, number]),
      ...codes[gMid].map((c) => [c, 5] as [string, number]),
      ...codes[gSmall].map((c) => [c, 5] as [string, number]),
    ];
    for (const [c, v] of all) {
      // itens de risco = v, protetivos = 1 => exposição máxima
      const answers = Object.fromEntries(DEFAULT_INSTRUMENT.items.map((i) => [i.id, i.polarity === 'risk' ? v : 1]));
      expect((await anon.req('POST', `/api/public/survey/${c}`, { answers })).status).toBe(201);
    }
  });

  it('aplica k-anonimato nos resultados (grupo com 2 respondentes é suprimido)', async () => {
    const r = await cons.req('GET', `/api/campaigns/${campaignId}/results`);
    const small = r.body.groups.find((g: any) => g.groupId === gSmall);
    expect(small.suppressed).toBe(true);
    expect(small.dimensions).toEqual([]);
    expect(r.body.total.suppressed).toBe(false);
    expect(r.body.total.respondents).toBe(8 + 6 + 2);
  });

  it('gera sugestões de risco, exige revisão e impede assinatura prematura', async () => {
    const g = await cons.req('POST', `/api/campaigns/${campaignId}/risks/generate`, {});
    expect(g.body.created).toBeGreaterThan(0);
    const again = await cons.req('POST', `/api/campaigns/${campaignId}/risks/generate`, {});
    expect(again.body.created).toBe(0); // idempotente
    const risks = (await cons.req('GET', `/api/campaigns/${campaignId}/risks`)).body;
    expect(risks.every((x: any) => x.reviewed === false)).toBe(true);
    expect((await psi.req('POST', `/api/campaigns/${campaignId}/sign`, {})).status).toBe(409); // coleta não encerrada
    await cons.req('PATCH', `/api/campaigns/${campaignId}`, { status: 'closed' });
    const s = await psi.req('POST', `/api/campaigns/${campaignId}/sign`, {});
    expect(s.status).toBe(409);
    expect(s.body.error).toMatch(/não revisado/);
  });

  it('assinatura: exige revisão, instrumento validado (ou ciência), trava edição e detecta alteração', async () => {
    const risks = (await cons.req('GET', `/api/campaigns/${campaignId}/risks`)).body;
    for (const r of risks) await psi.req('PATCH', `/api/risks/${r.id}`, { reviewed: true });
    const draft = await psi.req('POST', `/api/campaigns/${campaignId}/sign`, {});
    expect(draft.status).toBe(409);
    expect(draft.body.error).toMatch(/instrumento/i);
    expect((await psi.req('POST', `/api/campaigns/${campaignId}/sign`, { acknowledgeDraftInstrument: true })).status).toBe(200);
    // edição bloqueada após assinatura
    expect((await cons.req('PATCH', `/api/risks/${risks[0].id}`, { severity: 1 })).status).toBe(409);
    expect((await cons.req('PATCH', `/api/campaigns/${campaignId}`, { executiveNotes: 'x' })).status).toBe(409);
    const rep = (await cons.req('GET', `/api/campaigns/${campaignId}/report`)).body;
    expect(rep.signature.name).toBe('Dra. Ana');
    expect(rep.signature.registry).toBe('CRP 06/123456');
    expect(rep.signature.modifiedAfterSignature).toBe(false);
    // reabrir limpa a assinatura
    expect((await cons.req('POST', `/api/campaigns/${campaignId}/reopen`, {})).status).toBe(403);
    expect((await psi.req('POST', `/api/campaigns/${campaignId}/reopen`, {})).status).toBe(200);
    expect((await cons.req('PATCH', `/api/risks/${risks[0].id}`, { severity: 1 })).status).toBe(200);
  });

  it('resumo por IA vai ao servidor só com dados agregados (sem nome da empresa)', async () => {
    const r = await cons.req('POST', `/api/campaigns/${campaignId}/ai-summary`, {});
    expect(r.status).toBe(200);
    expect(r.body.text).toMatch(/Rascunho/);
    expect(prompts.at(-1)).not.toContain('Empresa Secreta');
    expect(prompts.at(-1)).toContain('revisão e validação do profissional responsável');
  });

  it('absenteísmo: recusa dados pessoais, valida, importa e nunca devolve linhas individuais', async () => {
    const head = 'ID Colaborador;Código CID;Data Início;Data Fim;Unidade;Setor\n';
    const withName = await cons.req('POST', `/api/clients/${clientId}/attestations/import`, { csv: 'Nome;CID;Inicio;Fim;Unidade;Setor\nJoao;M54.5;2025-01-01;2025-01-02;M;O\n', dryRun: false });
    expect(withName.body.committed).toBe(false);
    expect(withName.body.errors[0].message).toMatch(/dados pessoais/);

    const rows = Array.from({ length: 6 }, (_, i) => `E${i};M54.5;2025-01-${10 + i};2025-01-${11 + i};Matriz;Operacional`).join('\n');
    const dry = await cons.req('POST', `/api/clients/${clientId}/attestations/import`, { csv: head + rows + '\nX;ZZZ;2025-01-01;2025-01-02;M;O', dryRun: true });
    expect(dry.body.valid).toBe(6);
    expect(dry.body.errorCount).toBe(1);
    const real = await cons.req('POST', `/api/clients/${clientId}/attestations/import`, { csv: head + rows, dryRun: false });
    expect(real.body.committed).toBe(true);

    const stored = db.prepare('SELECT employee_hash FROM attestations LIMIT 1').get() as any;
    expect(stored.employee_hash).not.toMatch(/^E\d$/); // pseudonimizado

    const abs = await cons.req('GET', `/api/clients/${clientId}/absenteeism`);
    expect(abs.body.suppressed).toBe(false);
    expect(abs.body.summary.totalAttestations).toBe(6);
    expect(JSON.stringify(abs.body)).not.toContain(stored.employee_hash);

    const filtered = await cons.req('GET', `/api/clients/${clientId}/absenteeism?unit=Matriz&sector=Operacional`);
    expect(filtered.body.suppressed).toBe(false); // 6 pessoas distintas >= 5
    const tiny = await cons.req('POST', `/api/clients/${clientId}/attestations/import`, { csv: head + 'Z1;F41;2025-03-01;2025-03-03;Sul;Vendas', dryRun: false });
    expect(tiny.body.committed).toBe(true);
    const sul = await cons.req('GET', `/api/clients/${clientId}/absenteeism?unit=Sul&sector=Vendas`);
    expect(sul.body.suppressed).toBe(true);
  });

  it('só administrador/psicólogo valida instrumento; consultor não cria instrumento', async () => {
    expect((await cons.req('POST', `/api/instruments`, { ...DEFAULT_INSTRUMENT, version: '9.9.9' })).status).toBe(403);
    expect((await psi.req('POST', `/api/instruments`, { ...DEFAULT_INSTRUMENT, version: '9.9.9' })).status).toBe(201);
    expect((await psi.req('POST', `/api/instruments/${DEFAULT_INSTRUMENT.id}/9.9.9/validate`, {})).status).toBe(200);
    const list = (await cons.req('GET', '/api/instruments')).body;
    expect(list.find((i: any) => i.version === '9.9.9').status).toBe('validated');
  });
});

describe('biblioteca e edição de instrumentos', () => {
  const cons = new Client();
  const psi = new Client();

  it('lista modelos e referências; consultor não cria instrumentos', async () => {
    await cons.login('cons@t.com', 'senha-cons-1234');
    await psi.login('psi@t.com', 'senha-psi-12345');
    const t = (await cons.req('GET', '/api/instrument-templates')).body;
    const hse = t.templates.find((x: any) => x.id === 'hse-it');
    expect(hse.items).toBe(35);
    expect(hse.dimensions).toBe(7);
    expect(t.references.length).toBeGreaterThan(0);
    expect((await cons.req('POST', '/api/instruments/from-template', { templateId: 'hse-it', id: 'hse-a', name: 'HSE A', version: '1.0.0' })).status).toBe(403);
  });

  it('cria a partir de modelo, edita (perde validação), duplica e exclui', async () => {
    const c = await psi.req('POST', '/api/instruments/from-template', { templateId: 'hse-it', id: 'hse-cliente-a', name: 'HSE para o Cliente A', version: '1.0.0' });
    expect(c.status).toBe(201);
    expect((await psi.req('POST', '/api/instruments/from-template', { templateId: 'hse-it', id: 'hse-cliente-a', name: 'Duplicado', version: '1.0.0' })).status).toBe(409);
    expect((await psi.req('POST', '/api/instruments/from-template', { templateId: 'hse-it', id: 'Id Inválido!', name: 'Nome válido', version: '1.0.0' })).status).toBe(400);

    expect((await psi.req('POST', '/api/instruments/hse-cliente-a/1.0.0/validate', {})).status).toBe(200);
    const def = (await psi.req('GET', '/api/instruments/hse-cliente-a/1.0.0')).body;
    expect(def.status).toBe('validated');

    def.items[0].text = 'Texto ajustado pela psicóloga.';
    def.cutoffs = { moderate: 40, high: 60, critical: 80, exposed: 60 };
    expect((await psi.req('PUT', '/api/instruments/hse-cliente-a/1.0.0', def)).status).toBe(200);
    const after = (await psi.req('GET', '/api/instruments/hse-cliente-a/1.0.0')).body;
    expect(after.items[0].text).toBe('Texto ajustado pela psicóloga.');
    expect(after.status).toBe('draft'); // edição remove a validação anterior
    expect(after.validatedBy).toBeUndefined();

    // validações do editor: item com dimensão inexistente e escala própria com tamanho errado
    const broken = { ...after, items: [{ ...after.items[0], dimension: 'nao_existe' }] };
    expect((await psi.req('PUT', '/api/instruments/hse-cliente-a/1.0.0', broken)).status).toBe(400);
    const badScale = { ...after, items: [{ ...after.items[0], scaleLabels: ['a', 'b'] }, ...after.items.slice(1)] };
    expect((await psi.req('PUT', '/api/instruments/hse-cliente-a/1.0.0', badScale)).status).toBe(400);
    expect((await cons.req('PUT', '/api/instruments/hse-cliente-a/1.0.0', after)).status).toBe(403);

    const clone = await psi.req('POST', '/api/instruments/hse-cliente-a/1.0.0/clone', { version: '1.1.0' });
    expect(clone.status).toBe(201);
    expect((await psi.req('POST', '/api/instruments/hse-cliente-a/1.0.0/clone', { version: '1.1.0' })).status).toBe(409);
    const list = (await cons.req('GET', '/api/instruments')).body;
    expect(list.find((i: any) => i.id === 'hse-cliente-a' && i.version === '1.1.0').editable).toBe(true);

    expect((await psi.req('DELETE', '/api/instruments/hse-cliente-a/1.1.0')).status).toBe(200);
    expect((await psi.req('GET', '/api/instruments/hse-cliente-a/1.1.0')).status).toBe(404);
  });

  it('instrumento usado em avaliação não pode ser editado nem excluído; só duplicado', async () => {
    // benesse-psicossocial@0.1.0 foi usado nas avaliações do fluxo anterior
    const def = (await psi.req('GET', '/api/instruments/benesse-psicossocial/0.1.0')).body;
    expect((await psi.req('PUT', '/api/instruments/benesse-psicossocial/0.1.0', def)).status).toBe(409);
    expect((await psi.req('DELETE', '/api/instruments/benesse-psicossocial/0.1.0')).status).toBe(409);
    expect((await psi.req('POST', '/api/instruments/benesse-psicossocial/0.1.0/clone', { version: '0.2.0' })).status).toBe(201);
  });

  it('instrumento preferencial por cliente e pesquisa com escala própria por item (HSE)', async () => {
    const clientId = (await cons.req('POST', '/api/clients', { name: 'Cliente HSE', totalEmployees: 10 })).body.id;
    const g = (await cons.req('POST', `/api/clients/${clientId}/groups`, { unit: 'U', sector: 'S', headcount: 10 })).body.id;
    expect((await cons.req('PATCH', `/api/clients/${clientId}/default-instrument`, { instrument: 'hse-cliente-a@1.0.0' })).status).toBe(403); // só responsável técnico
    expect((await psi.req('PATCH', `/api/clients/${clientId}/default-instrument`, { instrument: 'nao@existe' })).status).toBe(404);
    expect((await psi.req('PATCH', `/api/clients/${clientId}/default-instrument`, { instrument: 'hse-cliente-a@1.0.0' })).status).toBe(200);
    expect((await cons.req('GET', `/api/clients/${clientId}`)).body.defaultInstrument).toBe('hse-cliente-a@1.0.0');

    const camp = (await cons.req('POST', `/api/clients/${clientId}/campaigns`, { name: 'HSE 2026', instrumentId: 'hse-cliente-a', instrumentVersion: '1.0.0' })).body.id;
    await cons.req('PATCH', `/api/campaigns/${camp}`, { status: 'open' });
    const codes = (await cons.req('POST', `/api/campaigns/${camp}/codes`, { groupId: g, count: 6 })).body.codes as string[];
    const anon = new Client();
    const info = (await anon.req('GET', `/api/public/survey/${codes[0]}`)).body;
    expect(info.items).toHaveLength(35);
    expect(info.items.find((i: any) => i.id === 'mud1').scaleLabels[0]).toBe('Discordo totalmente');
    expect(info.items.find((i: any) => i.id === 'dem1').scaleLabels).toBeUndefined();
    const inst = (await psi.req('GET', '/api/instruments/hse-cliente-a/1.0.0')).body;
    for (const code of codes.slice(0, 5)) {
      const answers = Object.fromEntries(inst.items.map((i: any) => [i.id, i.polarity === 'risk' ? 5 : 1]));
      expect((await anon.req('POST', `/api/public/survey/${code}`, { answers })).status).toBe(201);
    }
    const res = (await cons.req('GET', `/api/campaigns/${camp}/results`)).body;
    expect(res.total.suppressed).toBe(false);
    expect(res.total.dimensions).toHaveLength(7);
    expect(res.total.dimensions.every((d: any) => d.score === 100 && d.band === 'critico')).toBe(true);
    // excluir o instrumento preferido limpa a preferência (se não usado) — este está em uso, então não exclui
    expect((await psi.req('DELETE', '/api/instruments/hse-cliente-a/1.0.0')).status).toBe(409);
  });
});
