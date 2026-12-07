import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync, mkdirSync } from 'fs';
import { toPostgresQuery, toPostgresSql } from './sqlDialect.js';

dotenv.config();

const __dirname = dirname(fileURLToPath(import.meta.url));
const defaultDbPath = join(__dirname, '../../backend/junto.db');
const dbPath = process.env.DB_PATH || defaultDbPath;
const postgresUrl = process.env.DATABASE_URL_POOLED || process.env.POSTGRES_URL || process.env.DATABASE_URL;

export const isPostgres = Boolean(postgresUrl);

let db;
let pool;

if (postgresUrl) {
  const { Pool } = await import('pg');
  const poolKey = Symbol.for('wantuu.postgres.pool');
  pool = globalThis[poolKey] || new Pool({
    connectionString: postgresUrl,
    max: process.env.VERCEL ? 1 : 10,
  });
  globalThis[poolKey] = pool;

  const callbackArgs = (parameters, callback) =>
    typeof parameters === 'function' ? { parameters: [], callback: parameters } : { parameters: parameters || [], callback };

  db = {
    query: (text, parameters = []) => {
      const normalized = toPostgresQuery(text, parameters);
      return pool.query(normalized.text, normalized.values);
    },
    all(text, parameters, callback) {
      const args = callbackArgs(parameters, callback);
      const normalized = toPostgresQuery(text, args.parameters);
      const promise = pool.query(normalized.text, normalized.values);
      if (args.callback) promise.then(({ rows }) => args.callback(null, rows)).catch(args.callback);
      return promise;
    },
    get(text, parameters, callback) {
      const args = callbackArgs(parameters, callback);
      const normalized = toPostgresQuery(text, args.parameters);
      const promise = pool.query(normalized.text, normalized.values);
      if (args.callback) promise.then(({ rows }) => args.callback(null, rows[0])).catch(args.callback);
      return promise;
    },
    run(text, parameters, callback) {
      const args = callbackArgs(parameters, callback);
      const normalized = toPostgresQuery(text, args.parameters);
      const promise = pool.query(normalized.text, normalized.values);
      if (args.callback) {
        promise.then((result) => args.callback.call({
          changes: result.rowCount,
          lastID: result.rows[0]?.id,
        }, null)).catch((error) => args.callback.call({ changes: 0, lastID: undefined }, error));
      }
      return promise;
    },
  };
} else {
  if (process.env.VERCEL) {
    throw new Error('POSTGRES_URL or DATABASE_URL must be configured for Vercel deployments.');
  }

  const { default: sqlite3 } = await import('sqlite3');
  const dbDirectory = dirname(dbPath);
  if (!existsSync(dbDirectory)) {
    mkdirSync(dbDirectory, { recursive: true });
  }

  db = new sqlite3.Database(dbPath, (err) => {
    if (err) console.error('SQLite connection error:', err);
    else console.log(`✅ Connected to SQLite database: ${dbPath}`);
  });

  // Enable foreign keys
  db.run('PRAGMA foreign_keys = ON');
}

// Wrap db.all and db.run in promises for consistent API
export const query = (text, params = []) => {
  if (isPostgres) {
    return db.query(text, params).then((result) => ({
      rows: result.rows,
      lastID: result.rows[0]?.id,
      changes: result.rowCount,
    }));
  }

  return new Promise((resolve, reject) => {
    // Handle both SELECT and non-SELECT queries
    if (text.trim().toUpperCase().startsWith('SELECT')) {
      db.all(text, params, (err, rows) => {
        if (err) reject(err);
        else resolve({ rows });
      });
    } else {
      db.run(text, params, function(err) {
        if (err) reject(err);
        else resolve({ 
          rows: [],
          lastID: this.lastID,
          changes: this.changes 
        });
      });
    }
  });
};

export const getClient = () => {
  if (isPostgres) {
    return pool.connect().then((client) => ({
      query: (text, params = []) => {
        const normalized = toPostgresQuery(text, params);
        return client.query(normalized.text, normalized.values);
      },
      release: () => client.release(),
    }));
  }

  return {
    query,
    release: () => {}
  };
};

export default db;
