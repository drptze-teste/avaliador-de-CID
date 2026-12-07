import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import 'dotenv/config';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApp } from './app';
import { makeGemini } from './ai';
import { hashPassword } from './auth';
import { openDb } from './db';

const production = process.env.NODE_ENV === 'production';
const dbFile = process.env.DATABASE_PATH ?? path.join(process.cwd(), 'data', 'benesse.db');

function resolveSecret(): string {
  if (process.env.APP_SECRET) return process.env.APP_SECRET;
  if (production) throw new Error('APP_SECRET é obrigatório em produção (use um valor aleatório longo).');
  // Desenvolvimento: gera e reaproveita um segredo local (nunca versionado).
  const f = path.join(path.dirname(dbFile), '.dev-secret');
  fs.mkdirSync(path.dirname(f), { recursive: true });
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(f, 'utf8');
}

async function main() {
  const db = openDb(dbFile);
  const secret = resolveSecret();

  if (!(db.prepare('SELECT COUNT(*) n FROM users').get() as any).n) {
    const email = (process.env.ADMIN_EMAIL ?? 'admin@benesse.local').toLowerCase();
    let password = process.env.ADMIN_PASSWORD;
    const generated = !password;
    if (!password) password = crypto.randomBytes(12).toString('base64url');
    db.prepare("INSERT INTO users (email, name, role, password_hash) VALUES (?,?, 'admin', ?)").run(email, 'Administrador', hashPassword(password));
    console.log(`\n[setup] Usuário administrador criado: ${email}`);
    if (generated) console.log(`[setup] Senha inicial (mostrada uma única vez): ${password}\n`);
  }

  const genText = makeGemini(process.env.GEMINI_API_KEY, process.env.GEMINI_MODEL ?? 'gemini-2.5-flash');
  const app = createApp({ db, secret, production, genText });

  if (!production) {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const dist = path.join(process.cwd(), 'dist');
    app.use(express.static(dist));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => console.log(`Servidor em http://0.0.0.0:${port}${genText ? '' : ' (IA desativada: sem GEMINI_API_KEY)'}`));
}

main().catch((e) => { console.error('Falha ao iniciar:', e); process.exit(1); });
