/**
 * Adaptateur SQL unifié (PostgreSQL Cloud via DATABASE_URL pour Render/Supabase/Neon,
 * ou SQLite local via node:sqlite en développement).
 * - Convertit automatiquement les paramètres `?` -> `$1, $2...` sur PostgreSQL
 * - Gère les transactions atomiques (`BEGIN` / `COMMIT` / `ROLLBACK`) sur les deux moteurs
 */
const fs = require('fs');
const path = require('path');

function toPgSql(sql) {
  let idx = 0;
  let inSingleQuote = false;
  let out = '';
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && sql[i - 1] !== '\\') {
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === '?' && !inSingleQuote) {
      idx++;
      out += `$${idx}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function createAdapter() {
  const dbUrl = (process.env.DATABASE_URL || '').trim();

  if (dbUrl) {
    const { Pool } = require('pg');
    const isLocal = /localhost|127\.0\.0\.1/.test(dbUrl);
    const pool = new Pool({
      connectionString: dbUrl,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: Math.max(10, Math.min(50, Number(process.env.PG_POOL_MAX) || 20)),
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 8000,
      keepAlive: true,
      statement_timeout: 15000
    });
    pool.on('error', (err) => {
      console.error('[PG POOL]', err.message);
    });

    const wrapClient = (runner) => ({
      mode: 'postgres',
      async exec(sql) {
        await runner.query(sql);
      },
      async get(sql, params = []) {
        const res = await runner.query(toPgSql(sql), params);
        return res.rows[0] || undefined;
      },
      async all(sql, params = []) {
        const res = await runner.query(toPgSql(sql), params);
        return res.rows;
      },
      async run(sql, params = []) {
        const res = await runner.query(toPgSql(sql), params);
        return { changes: res.rowCount || 0 };
      }
    });

    const root = wrapClient(pool);
    root.transaction = async (fn) => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(wrapClient(client));
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    };
    root.close = () => pool.end();
    return root;
  }

  // Fallback SQLite local (PC)
  const { DatabaseSync } = require('node:sqlite');
  const dataDir = path.join(__dirname, '..', 'data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  const sqlite = new DatabaseSync(path.join(dataDir, 'originals.db'));
  sqlite.exec('PRAGMA journal_mode = WAL;');
  sqlite.exec('PRAGMA busy_timeout = 5000;');
  sqlite.exec('PRAGMA foreign_keys = ON;');

  const api = {
    mode: 'sqlite',
    rawSqlite: sqlite,
    async exec(sql) { sqlite.exec(sql); },
    async get(sql, params = []) { return sqlite.prepare(sql).get(...params); },
    async all(sql, params = []) { return sqlite.prepare(sql).all(...params); },
    async run(sql, params = []) {
      const r = sqlite.prepare(sql).run(...params);
      return { changes: r.changes || 0 };
    },
    async transaction(fn) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const result = await fn(api);
        sqlite.exec('COMMIT');
        return result;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
    async close() { sqlite.close(); }
  };
  return api;
}

module.exports = { createAdapter, toPgSql };
