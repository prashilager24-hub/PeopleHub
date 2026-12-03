/**
 * Local disk fallback for Talent uploads (resumes, JDs) when the CDN is not configured or fails.
 * Files are served at /uploads/<folder>/<name> (see app.ts), so the name is random (128 bits) and cannot be guessed.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const UPLOADS_DIR = path.join(__dirname, '..', '..', '..', 'uploads');

export function saveLocalUpload(folder: 'resumes' | 'jd' | 'cover-letters', file: Express.Multer.File): string {
  const dir = path.join(UPLOADS_DIR, folder);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const ext = path.extname(file.originalname).toLowerCase(); // already limited to .pdf / .doc / .docx by multer
  const prefix = folder === 'jd' ? 'jd' : folder === 'cover-letters' ? 'cover' : 'resume';
  const name = `${prefix}-${crypto.randomBytes(16).toString('hex')}${ext}`;
  fs.writeFileSync(path.join(dir, name), file.buffer);
  return `/uploads/${folder}/${name}`;
}

/** Disk path of a stored /uploads/... value, or null when it points anywhere else */
export function localUploadPath(stored: string): string | null {
  if (!/^\/uploads\/(resumes|jd)\/[A-Za-z0-9._-]+$/.test(stored)) return null;
  const full = path.join(UPLOADS_DIR, stored.replace(/^\/uploads\//, ''));
  return full.startsWith(UPLOADS_DIR + path.sep) ? full : null;
}
