import { createHash, randomUUID } from 'crypto';
import { readdir, readFile } from 'fs/promises';
import { dirname, extname, join, relative, resolve } from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import sqlite3 from 'sqlite3';
import { Pool } from 'pg';
import { put } from '@vercel/blob';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../../');
dotenv.config({ path: join(repoRoot, '.env.local') });
dotenv.config();
const sqlitePath = resolve(process.env.DB_PATH || join(__dirname, '../../junto.db'));
const uploadsRoot = resolve(repoRoot, 'backend/uploads');
const postgresUrl = process.env.DATABASE_URL_POOLED || process.env.POSTGRES_URL || process.env.DATABASE_URL;
const skippedTables = new Set(['otp_codes', 'user_sessions']);

if (process.env.CONFIRM_LOCAL_DATA_MIGRATION !== 'YES') {
  throw new Error('Set CONFIRM_LOCAL_DATA_MIGRATION=YES after reviewing the migration plan.');
}
if (!postgresUrl) {
  throw new Error('Set DATABASE_URL_POOLED, POSTGRES_URL, or DATABASE_URL to the target PostgreSQL database.');
}
if (!process.env.BLOB_STORE_ID && !process.env.BLOB_READ_WRITE_TOKEN && !process.env.VERCEL_OIDC_TOKEN) {
  throw new Error('Connect a Vercel Blob store before migrating local uploads.');
}

const sqlite = new sqlite3.Database(sqlitePath, sqlite3.OPEN_READONLY);
const pool = new Pool({ connectionString: postgresUrl, max: 1 });
const sqliteAll = (sql, params = []) => new Promise((resolvePromise, reject) => {
  sqlite.all(sql, params, (error, rows) => error ? reject(error) : resolvePromise(rows));
});
const quoteIdentifier = (value) => `"${String(value).replaceAll('"', '""')}"`;
const mimeTypes = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.gif': 'image/gif', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.pdf': 'application/pdf', '.svg': 'image/svg+xml',
};

async function walkFiles(directory) {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) found.push(...await walkFiles(fullPath));
    else if (entry.isFile()) found.push(fullPath);
  }
  return found;
}

async function uploadLocalFiles() {
  const pathToUrl = new Map();
  let count = 0;
  for (const filePath of await walkFiles(uploadsRoot)) {
    const relativePath = relative(uploadsRoot, filePath).split('\\').join('/');
    const blobPath = `migrated-uploads/${relativePath}`;
    const contentType = mimeTypes[extname(filePath).toLowerCase()] || 'application/octet-stream';
    const blob = await put(blobPath, await readFile(filePath), {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType,
    });
    pathToUrl.set(relativePath, blob.url);
    count += 1;
  }
  return { pathToUrl, count };
}

const inlineDataUrls = new Map();
async function uploadDataUrl(value) {
  const match = value.match(/^data:([^,]*?),(.*)$/s);
  if (!match) return value;
  const metadata = match[1].split(';');
  const contentType = metadata[0] || 'application/octet-stream';
  const isBase64 = metadata.includes('base64');
  let bytes;
  try {
    bytes = isBase64 ? Buffer.from(match[2], 'base64') : Buffer.from(decodeURIComponent(match[2]));
  } catch {
    return value;
  }

  const digest = createHash('sha256').update(bytes).digest('hex');
  if (inlineDataUrls.has(digest)) return inlineDataUrls.get(digest);
  const extension = Object.entries(mimeTypes).find(([, mime]) => mime === contentType)?.[0] || '.bin';
  const blob = await put(`migrated-inline/${digest}${extension}`, bytes, {
    access: 'public',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType,
  });
  inlineDataUrls.set(digest, blob.url);
  return blob.url;
}

async function transformString(value, pathToUrl) {
  if (value.startsWith('data:')) return uploadDataUrl(value);
  let output = value;
  for (const [relativePath, url] of pathToUrl) {
    output = output
      .replaceAll(`/uploads/${relativePath}`, url)
      .replaceAll(`uploads/${relativePath}`, url);
  }
  if (/(?:^|\/)uploads\//.test(output)) return null;

  const trimmed = output.trimStart();
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(output);
      const transformed = await transformValue(parsed, pathToUrl);
      return JSON.stringify(transformed);
    } catch {
      // Keep ordinary text that only happens to begin with a brace or bracket.
    }
  }
  return output;
}

async function transformValue(value, pathToUrl) {
  if (typeof value === 'string') return transformString(value, pathToUrl);
  if (Array.isArray(value)) {
    const transformed = await Promise.all(value.map((entry) => transformValue(entry, pathToUrl)));
    return transformed.filter((entry) => entry !== null);
  }
  if (value && typeof value === 'object') {
    const entries = await Promise.all(Object.entries(value).map(async ([key, entry]) => [key, await transformValue(entry, pathToUrl)]));
    return Object.fromEntries(entries);
  }
  return value;
}

async function getMigrationOrder(tables) {
  const result = await pool.query(`
    SELECT source.table_name, target.table_name AS referenced_table
    FROM information_schema.table_constraints constraint_row
    JOIN information_schema.key_column_usage source
      ON source.constraint_name = constraint_row.constraint_name
      AND source.constraint_schema = constraint_row.constraint_schema
    JOIN information_schema.constraint_column_usage target
      ON target.constraint_name = constraint_row.constraint_name
      AND target.constraint_schema = constraint_row.constraint_schema
    WHERE constraint_row.constraint_type = 'FOREIGN KEY'
      AND constraint_row.constraint_schema = 'public'
  `);
  const children = new Map(tables.map((table) => [table, new Set()]));
  const indegree = new Map(tables.map((table) => [table, 0]));
  for (const { table_name: child, referenced_table: parent } of result.rows) {
    if (child === parent || !children.has(child) || !children.has(parent) || children.get(parent).has(child)) continue;
    children.get(parent).add(child);
    indegree.set(child, indegree.get(child) + 1);
  }
  const ready = tables.filter((table) => indegree.get(table) === 0).sort();
  const order = [];
  while (ready.length) {
    const table = ready.shift();
    order.push(table);
    for (const child of children.get(table)) {
      indegree.set(child, indegree.get(child) - 1);
      if (indegree.get(child) === 0) ready.push(child);
    }
    ready.sort();
  }
  if (order.length !== tables.length) {
    throw new Error(`Foreign-key cycle prevents automatic migration: ${tables.filter((table) => !order.includes(table)).join(', ')}`);
  }
  return order;
}

try {
  const tableNames = (await sqliteAll("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"))
    .map(({ name }) => name);
  const targetTables = (await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE'"))
    .rows.map(({ table_name }) => table_name);
  const tables = tableNames.filter((table) => targetTables.includes(table) && !skippedTables.has(table));
  const missing = tableNames.filter((table) => !targetTables.includes(table) && !skippedTables.has(table));
  if (missing.length) throw new Error(`PostgreSQL schema is missing source tables: ${missing.join(', ')}`);

  const existing = await Promise.all(tables.map(async (table) => {
    const { rows } = await pool.query(`SELECT COUNT(*)::int AS count FROM ${quoteIdentifier(table)}`);
    return { table, count: rows[0].count };
  }));
  const populated = existing.filter(({ count }) => count > 0);
  if (populated.length) {
    throw new Error(`Target tables are not empty (${populated.map(({ table, count }) => `${table}:${count}`).join(', ')}). Migration stopped without changing database rows.`);
  }

  const { pathToUrl, count: fileCount } = await uploadLocalFiles();
  const order = await getMigrationOrder(tables);
  const columnInfo = await pool.query(`
    SELECT table_name, column_name, data_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
  `);
  const columnsByTable = new Map();
  for (const column of columnInfo.rows) {
    if (!columnsByTable.has(column.table_name)) columnsByTable.set(column.table_name, new Map());
    columnsByTable.get(column.table_name).set(column.column_name, column.data_type);
  }

  const client = await pool.connect();
  const deferredReferrals = [];
  let totalRows = 0;
  try {
    await client.query('BEGIN');
    for (const table of order) {
      const sourceColumns = (await sqliteAll(`PRAGMA table_info(${quoteIdentifier(table)})`)).map(({ name }) => name);
      const targetColumns = columnsByTable.get(table);
      const columns = sourceColumns.filter((column) => targetColumns.has(column));
      const rows = await sqliteAll(`SELECT * FROM ${quoteIdentifier(table)}`);
      if (!rows.length) continue;

      for (const sourceRow of rows) {
        const row = { ...sourceRow };
        if ('id' in row && row.id == null) row.id = randomUUID();
        if (table === 'users' && row.referred_by_user_id) {
          deferredReferrals.push([row.id, row.referred_by_user_id]);
          row.referred_by_user_id = null;
        }
        const values = [];
        for (const column of columns) {
          let value = await transformValue(row[column], pathToUrl);
          if (targetColumns.get(column) === 'boolean' && (value === 0 || value === '0' || value === 1 || value === '1')) {
            value = value === 1 || value === '1';
          }
          if (value !== null && typeof value === 'object' && !Buffer.isBuffer(value)) value = JSON.stringify(value);
          values.push(value);
        }
        const placeholders = values.map((_, index) => `$${index + 1}`).join(', ');
        const insert = `INSERT INTO ${quoteIdentifier(table)} (${columns.map(quoteIdentifier).join(', ')}) VALUES (${placeholders})`;
        await client.query(insert, values);
        totalRows += 1;
      }
      console.log(`Migrated ${rows.length} rows from ${table}.`);
    }
    for (const [userId, referredByUserId] of deferredReferrals) {
      await client.query('UPDATE users SET referred_by_user_id = $1 WHERE id = $2', [referredByUserId, userId]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  console.log(`Migration complete: ${totalRows} rows across ${tables.length} tables; ${fileCount} local files copied to Blob.`);
  console.log('Skipped otp_codes and user_sessions so expired challenges and old sessions are not carried over. Users will need to sign in again.');
} finally {
  sqlite.close();
  await pool.end();
}
