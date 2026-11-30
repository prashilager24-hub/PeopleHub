/**
 * Supporting documents of Target & Goals entries (table PmsEntryDocument, migration 048).
 * Files live in uploads/pms-docs under a random name. That folder is NOT served statically: downloads go through
 * GET /target-goals/documents/:id/file, which checks that the viewer may see the entry.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type mysql from 'mysql2/promise';
import { pool } from '../../config/db';
import { UPLOADS_DIR } from '../talent/localUpload';

type DbRow = mysql.RowDataPacket;
export type EntryType = 'TARGET' | 'GOAL';

const DIR = path.join(UPLOADS_DIR, 'pms-docs');
export const DOC_MAX_MB = 50;
export const DOC_MAX_FILES = 10;
/** PDF, Word, Excel / CSV, images, videos */
export const DOC_EXTS = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.mp4', '.mov', '.webm', '.mkv', '.avi'];

/** Whose entry this is (null = no such entry) */
export async function entryOwner(type: EntryType, entryId: number): Promise<number | null> {
  const sql = type === 'TARGET'
    ? 'SELECT UserID FROM UserWorkData WHERE DailyTaskLogID = ? LIMIT 1'
    : 'SELECT UserID FROM UserGoalData WHERE UserGoalDataID = ? LIMIT 1';
  const [rows] = await pool.query<DbRow[]>(sql, [entryId]);
  return rows.length ? Number(rows[0]!['UserID']) : null;
}

export interface DocRow { id: number; type: EntryType; entryId: number; userId: number; fileName: string; mimeType: string | null; size: number; uploadedBy: string | null; uploadedById: number; uploadedAt: string }
const mapDoc = (r: DbRow): DocRow => ({
  id: Number(r['DocumentID']), type: r['EntryType'] as EntryType, entryId: Number(r['EntryID']), userId: Number(r['UserID']),
  fileName: String(r['FileName']), mimeType: r['MimeType'] ?? null, size: Number(r['SizeBytes']),
  uploadedBy: r['UserName'] ?? null, uploadedById: Number(r['UploadedBy']), uploadedAt: r['UploadedAt'],
});

export async function listDocuments(type: EntryType, entryId: number): Promise<DocRow[]> {
  const [rows] = await pool.query<DbRow[]>(
    `SELECT d.*, u.UserName FROM PmsEntryDocument d LEFT JOIN Users u ON u.UserID = d.UploadedBy
     WHERE d.EntryType = ? AND d.EntryID = ? ORDER BY d.UploadedAt DESC, d.DocumentID DESC`, [type, entryId]);
  return rows.map(mapDoc);
}

export async function getDocument(id: number): Promise<(DocRow & { storedName: string }) | null> {
  const [rows] = await pool.query<DbRow[]>(
    'SELECT d.*, u.UserName FROM PmsEntryDocument d LEFT JOIN Users u ON u.UserID = d.UploadedBy WHERE d.DocumentID = ? LIMIT 1', [id]);
  return rows.length ? { ...mapDoc(rows[0]!), storedName: String(rows[0]!['StoredName']) } : null;
}

/** Document counts per entry, for the "Docs" column: "TARGET:12" → 2 */
export async function documentCounts(targetIds: number[], goalIds: number[]): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const add = async (type: EntryType, ids: number[]) => {
    const list = ids.filter((x) => x > 0);
    for (let i = 0; i < list.length; i += 2000) {
      const [rows] = await pool.query<DbRow[]>(
        'SELECT EntryID, COUNT(*) AS n FROM PmsEntryDocument WHERE EntryType = ? AND EntryID IN (?) GROUP BY EntryID', [type, list.slice(i, i + 2000)]);
      for (const r of rows) out[`${type}:${r['EntryID']}`] = Number(r['n']);
    }
  };
  await add('TARGET', targetIds); await add('GOAL', goalIds);
  return out;
}

export async function saveDocuments(type: EntryType, entryId: number, ownerId: number, uploadedBy: number, files: Express.Multer.File[]) {
  if (!fs.existsSync(DIR)) fs.mkdirSync(DIR, { recursive: true });
  for (const f of files) {
    const ext = path.extname(f.originalname).toLowerCase();
    const stored = `${crypto.randomBytes(16).toString('hex')}${ext}`;
    fs.writeFileSync(path.join(DIR, stored), f.buffer);
    const name = path.basename(f.originalname).replace(/[\r\n"]/g, '').slice(0, 255) || `document${ext}`;
    await pool.query(
      'INSERT INTO PmsEntryDocument (EntryType, EntryID, UserID, FileName, StoredName, MimeType, SizeBytes, UploadedBy) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [type, entryId, ownerId, name, stored, f.mimetype?.slice(0, 150) || null, f.size, uploadedBy]);
  }
}

/** Disk path of a stored file (only plain random names inside uploads/pms-docs) */
export function documentPath(storedName: string): string | null {
  if (!/^[a-f0-9]{32}\.[a-z0-9]{2,5}$/.test(storedName)) return null;
  const full = path.join(DIR, storedName);
  return full.startsWith(DIR + path.sep) ? full : null;
}

export async function deleteDocument(id: number, storedName: string) {
  await pool.query('DELETE FROM PmsEntryDocument WHERE DocumentID = ?', [id]);
  const p = documentPath(storedName);
  if (p && fs.existsSync(p)) fs.unlinkSync(p);
}
