'use strict';
/* Accès à la base : tout passe par db.query(sql, params) -> { rows }.
   Production : PostgreSQL (pg.Pool). Tests : PGlite (PostgreSQL embarqué), même SQL. */
const fs = require('fs'), path = require('path');

function pgPool(url) {
  const { Pool } = require('pg');
  const pool = new Pool({ connectionString: url, max: 10 });
  return { query: (sql, params) => pool.query(sql, params), close: () => pool.end() };
}

async function migrate(db, dir) {
  dir = dir || path.join(__dirname, '..', 'migrations');
  await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const done = new Set((await db.query('SELECT name FROM schema_migrations')).rows.map(r => r.name));
  const files = fs.readdirSync(dir).filter(f => /^\d+_.+\.sql$/.test(f)).sort();
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    await db.query('BEGIN');
    try {
      for (const stmt of sql.split(/;\s*(?:\r?\n|$)/).map(s => s.replace(/^\s*--.*$/gm, '').trim()).filter(Boolean)) await db.query(stmt);
      await db.query('INSERT INTO schema_migrations(name) VALUES ($1)', [f]);
      await db.query('COMMIT');
    } catch (e) { await db.query('ROLLBACK'); throw e; }
  }
  return files;
}

module.exports = { pgPool, migrate };
