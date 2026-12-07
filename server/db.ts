import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_INSTRUMENT } from '../shared/instrument';

export type DB = Database.Database;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','psychologist','consultant')),
  registry TEXT,                -- registro profissional (ex.: CRP) quando aplicável
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS clients (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  cnpj TEXT NOT NULL DEFAULT '',
  segment TEXT NOT NULL DEFAULT '',
  total_employees INTEGER NOT NULL DEFAULT 0,
  default_instrument TEXT,       -- 'id@versao' preferido para este cliente (definido pelo responsável técnico)
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS groups (
  id INTEGER PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  unit TEXT NOT NULL,
  sector TEXT NOT NULL,
  headcount INTEGER NOT NULL CHECK (headcount >= 0),
  UNIQUE (client_id, unit, sector)
);
CREATE TABLE IF NOT EXISTS instruments (
  id TEXT NOT NULL,
  version TEXT NOT NULL,
  name TEXT NOT NULL,
  status TEXT NOT NULL,
  definition TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (id, version)
);
CREATE TABLE IF NOT EXISTS campaigns (
  id INTEGER PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  instrument_id TEXT NOT NULL,
  instrument_version TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','open','closed')),
  min_group_size INTEGER NOT NULL DEFAULT 5 CHECK (min_group_size >= 3),
  executive_notes TEXT NOT NULL DEFAULT '',
  signed_by INTEGER REFERENCES users(id),
  signed_name TEXT,
  signed_registry TEXT,
  signed_at TEXT,
  signed_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS campaign_groups (
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  headcount INTEGER NOT NULL,
  PRIMARY KEY (campaign_id, group_id)
);
-- Códigos de acesso guardados apenas como hash; "used_on" é só a data (sem hora) para
-- dificultar correlação entre o uso do código e a resposta registrada.
CREATE TABLE IF NOT EXISTS access_codes (
  code_hash TEXT PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  used_on TEXT
);
-- Respostas NÃO guardam código, usuário, IP nem horário.
CREATE TABLE IF NOT EXISTS responses (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  answers TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS risks (
  id INTEGER PRIMARY KEY,
  campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  group_id INTEGER REFERENCES groups(id) ON DELETE CASCADE,  -- NULL = empresa toda
  dimension_id TEXT NOT NULL,
  hazard TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT '',
  exposed TEXT NOT NULL DEFAULT '',
  probability INTEGER NOT NULL CHECK (probability BETWEEN 1 AND 5),
  severity INTEGER NOT NULL CHECK (severity BETWEEN 1 AND 5),
  existing_measures TEXT NOT NULL DEFAULT '',
  justification TEXT NOT NULL DEFAULT '',
  origin TEXT NOT NULL DEFAULT 'manual',
  reviewed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS actions (
  id INTEGER PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  campaign_id INTEGER REFERENCES campaigns(id) ON DELETE CASCADE,
  risk_id INTEGER REFERENCES risks(id) ON DELETE SET NULL,
  what TEXT NOT NULL,
  why TEXT NOT NULL DEFAULT '',
  who TEXT NOT NULL DEFAULT '',
  where_text TEXT NOT NULL DEFAULT '',
  due_on TEXT,
  how TEXT NOT NULL DEFAULT '',
  how_much TEXT NOT NULL DEFAULT '',
  indicator TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'planejada' CHECK (status IN ('planejada','em_andamento','concluida','cancelada')),
  completed_on TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS interventions (
  id INTEGER PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  unit TEXT NOT NULL,
  sector TEXT NOT NULL,
  type TEXT NOT NULL,
  held_on TEXT NOT NULL,
  participants INTEGER NOT NULL CHECK (participants >= 0),
  modality TEXT NOT NULL DEFAULT 'Presencial'
);
CREATE TABLE IF NOT EXISTS import_batches (
  id INTEGER PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id),
  filename TEXT NOT NULL,
  rows INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS attestations (
  id INTEGER PRIMARY KEY,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  batch_id INTEGER REFERENCES import_batches(id) ON DELETE CASCADE,
  employee_hash TEXT NOT NULL,
  cid TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  days_lost INTEGER NOT NULL,
  unit TEXT NOT NULL,
  sector TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_att_client ON attestations(client_id);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY,
  user_id INTEGER,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT,
  detail TEXT,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

export function openDb(file: string): DB {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  // Migração para bancos criados antes da coluna default_instrument.
  const cols = (db.prepare('PRAGMA table_info(clients)').all() as { name: string }[]).map((c) => c.name);
  if (!cols.includes('default_instrument')) db.exec('ALTER TABLE clients ADD COLUMN default_instrument TEXT');
  const has = db.prepare('SELECT 1 FROM instruments WHERE id = ? AND version = ?').get(DEFAULT_INSTRUMENT.id, DEFAULT_INSTRUMENT.version);
  if (!has) {
    db.prepare('INSERT INTO instruments (id, version, name, status, definition) VALUES (?,?,?,?,?)').run(
      DEFAULT_INSTRUMENT.id, DEFAULT_INSTRUMENT.version, DEFAULT_INSTRUMENT.name, DEFAULT_INSTRUMENT.status, JSON.stringify(DEFAULT_INSTRUMENT),
    );
  }
  return db;
}
