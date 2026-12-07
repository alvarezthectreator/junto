import test from 'node:test';
import assert from 'node:assert/strict';
import { toPostgresQuery, toPostgresSql } from './sqlDialect.js';

test('converts positional question placeholders without changing quoted text or comments', () => {
  const sql = "SELECT '?' AS literal, value FROM records WHERE id = ? AND note = '?' -- ?\nAND owner_id = ?";

  assert.equal(
    toPostgresSql(sql),
    "SELECT '?' AS literal, value FROM records WHERE id = $1 AND note = '?' -- ?\nAND owner_id = $2"
  );
});

test('rewrites SQLite current timestamp and date functions', () => {
  assert.equal(
    toPostgresSql("UPDATE records SET updated_at = datetime('now') WHERE created_at < date('now')"),
    'UPDATE records SET updated_at = CURRENT_TIMESTAMP WHERE created_at < CURRENT_DATE'
  );
});

test('rewrites SQLite timestamp modifiers and date-time concatenation', () => {
  assert.equal(
    toPostgresSql("SELECT datetime('now', '-30 days'), datetime(e.event_date || ' ' || e.event_time, '+2 hours')"),
    "SELECT CURRENT_TIMESTAMP + INTERVAL '-30 days', (e.event_date + e.event_time) + INTERVAL '+2 hours'"
  );
});

test('rewrites parameterized SQLite interval modifiers', () => {
  assert.equal(
    toPostgresSql("SELECT datetime('now', ? || ' minutes')"),
    "SELECT CURRENT_TIMESTAMP + (($1::text || ' minutes')::interval)"
  );
});

test('rewrites SQLite insert-ignore statements to PostgreSQL conflict handling', () => {
  assert.equal(
    toPostgresSql('INSERT OR IGNORE INTO records (id, value) VALUES (?, ?)'),
    'INSERT INTO records (id, value) VALUES ($1, $2) ON CONFLICT DO NOTHING'
  );
});

test('converts integer boolean comparisons and insert literals', () => {
  assert.deepEqual(
    toPostgresQuery('UPDATE users SET is_active = 0 WHERE is_read = 1'),
    { text: 'UPDATE users SET is_active = FALSE WHERE is_read = TRUE', values: [] }
  );
  assert.deepEqual(
    toPostgresQuery('INSERT INTO user_sessions (id, is_active, token_id) VALUES (?, 1, ?)', ['session', 'token']),
    { text: 'INSERT INTO user_sessions (id, is_active, token_id) VALUES ($1, TRUE, $2)', values: ['session', 'token'] }
  );
});

test('coerces numeric parameters for boolean columns only', () => {
  assert.deepEqual(
    toPostgresQuery('UPDATE users SET is_active = ?, reliability_score = ? WHERE id = ?', [0, 100, 'user']),
    { text: 'UPDATE users SET is_active = $1, reliability_score = $2 WHERE id = $3', values: [false, 100, 'user'] }
  );
});