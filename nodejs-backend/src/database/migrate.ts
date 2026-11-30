/**
 * Applies src/database/migrations/*.sql in name order, once each (npm run db:migrate).
 * The real base schema comes from the production dump; these files are the changes
 * made since the Node migration. Applied files are recorded in SchemaMigration.
 */
import fs from 'fs';
import path from 'path';
import { pool } from '../config/db';
import type mysql from 'mysql2/promise';

const DIR = path.join(__dirname, 'migrations');
// Migrations used to live in src/config/migrations: a file still added there (e.g. from an older branch) would never run
const OLD_DIR = path.join(__dirname, '..', 'config', 'migrations');

/** Split a file into statements on ";" at line end, skipping "--" comment lines */
function statements(sql: string): string[] {
  return sql
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

async function migrate() {
  const stray = fs.existsSync(OLD_DIR) ? fs.readdirSync(OLD_DIR).filter((f) => f.endsWith('.sql')) : [];
  if (stray.length) throw new Error(`Move these to src/database/migrations (migrations no longer live in src/config/migrations): ${stray.join(', ')}`);
  await pool.query(`CREATE TABLE IF NOT EXISTS SchemaMigration (
    Name VARCHAR(255) NOT NULL PRIMARY KEY,
    AppliedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  const [rows] = await pool.query<mysql.RowDataPacket[]>('SELECT Name FROM SchemaMigration');
  const applied = new Set(rows.map((r) => r['Name'] as string));

  const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();
  // One connection for the whole run, so a file can use session variables / PREPARE across its statements
  const conn = await pool.getConnection();
  try {
    for (const file of files) {
      if (applied.has(file)) continue;
      console.log(`→ ${file}`);
      for (const stmt of statements(fs.readFileSync(path.join(DIR, file), 'utf8'))) {
        await conn.query(stmt);
      }
      await conn.query('INSERT INTO SchemaMigration (Name) VALUES (?)', [file]);
    }
  } finally {
    conn.release();
  }
  console.log(applied.size === files.length ? 'Database is up to date.' : 'Migrations applied.');
}

migrate()
  .catch((err) => {
    console.error('Migration failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
