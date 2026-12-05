/**
 * People Hub → Idea Box. Self-contained: one table (IdeaBoxIdea), no other module reads or writes it.
 * Anyone submits an idea (one text, their name always shown). My Ideas lists their own only; All Ideas lists everyone's
 * and is read by the Super Admin and the HR Operations department only (the Admin user type is refused).
 */
import type mysql from 'mysql2/promise';
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';

type Row = mysql.RowDataPacket;

export const IDEA_MIN = 10;
export const IDEA_MAX = 2000;

export interface Idea {
  id: number;
  text: string;
  createdAt: string;
  by: { userId: number; name: string; photo: string | null; department: string };
}

const SELECT = `
  SELECT i.IdeaID, i.IdeaText, DATE_FORMAT(i.CreatedAt, '%Y-%m-%dT%H:%i:%s') AS At, u.UserID, u.UserName, u.ProfilePhoto,
         (SELECT d.DepartmentName FROM DepartmentUser du JOIN Department d ON d.DepartmentID = du.DepartmentID
           WHERE du.UserID = u.UserID ORDER BY du.DepartmentID LIMIT 1) AS Dept
  FROM IdeaBoxIdea i JOIN Users u ON u.UserID = i.UserID`;

const toIdea = (r: Row): Idea => ({
  id: Number(r['IdeaID']),
  text: String(r['IdeaText']),
  createdAt: String(r['At']),
  by: { userId: Number(r['UserID']), name: String(r['UserName'] ?? ''), photo: r['ProfilePhoto'] ?? null, department: r['Dept'] ? String(r['Dept']) : '' },
});

/** Spaces tidied; the length is checked again here so the rule holds whoever calls it */
export function cleanText(raw: string): string {
  const text = raw.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (text.length < IDEA_MIN) throw AppError.badRequest(`Idea must have at least ${IDEA_MIN} characters.`);
  if (text.length > IDEA_MAX) throw AppError.badRequest(`Idea must have at most ${IDEA_MAX} characters.`);
  return text;
}

export async function submit(userId: number, raw: string): Promise<Idea> {
  const text = cleanText(raw);
  // the same idea sent twice in a row (double click, resend) is kept once
  const [[dup]] = await pool.query<Row[]>(
    'SELECT IdeaID FROM IdeaBoxIdea WHERE UserID = ? AND IdeaText = ? AND CreatedAt > NOW() - INTERVAL 1 MINUTE LIMIT 1', [userId, text]);
  if (dup) throw AppError.badRequest('You just submitted this idea.');
  const [res] = await pool.query<mysql.ResultSetHeader>('INSERT INTO IdeaBoxIdea (UserID, IdeaText) VALUES (?, ?)', [userId, text]);
  const [[row]] = await pool.query<Row[]>(`${SELECT} WHERE i.IdeaID = ?`, [res.insertId]);
  return toIdea(row!);
}

export async function mine(userId: number): Promise<Idea[]> {
  const [rows] = await pool.query<Row[]>(`${SELECT} WHERE i.UserID = ? ORDER BY i.CreatedAt DESC, i.IdeaID DESC`, [userId]);
  return rows.map(toIdea);
}

export async function all(): Promise<Idea[]> {
  const [rows] = await pool.query<Row[]>(`${SELECT} WHERE u.IsUserArchived = 0 ORDER BY i.CreatedAt DESC, i.IdeaID DESC LIMIT 2000`);
  return rows.map(toIdea);
}


/** All Ideas: Super Admin or HR Operations (through Access Management); the Admin user type never */
export async function assertAllIdeas(userId: number) {
  const [[r]] = await pool.query<Row[]>('SELECT r.UserType FROM Users u LEFT JOIN AMRole r ON r.RoleID = u.RoleID WHERE u.UserID = ?', [userId]);
  if (String(r?.['UserType'] ?? '') === 'ADMIN') throw AppError.forbidden('All Ideas is for the Super Admin and HR');
}
