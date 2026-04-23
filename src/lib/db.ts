import { Database } from 'bun:sqlite'

export const db = new Database(process.env.DB_FILE ?? 'dashbore.db', { create: true })

db.exec(`
  CREATE TABLE IF NOT EXISTS agent (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    secret TEXT NOT NULL,
    addedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS alert_rule (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    metric TEXT NOT NULL,
    operator TEXT NOT NULL,
    threshold REAL NOT NULL,
    forSamples INTEGER NOT NULL,
    webhookUrl TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    createdAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS alert_event (
    id TEXT PRIMARY KEY,
    ruleId TEXT NOT NULL,
    ruleName TEXT NOT NULL,
    type TEXT NOT NULL,
    metric TEXT NOT NULL,
    value REAL NOT NULL,
    threshold REAL NOT NULL,
    agentName TEXT NOT NULL,
    timestamp TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS server_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    data TEXT NOT NULL
  );
`)
