import fs from 'fs';
import path from 'path';
import { db, DB_PATH } from './db.ts';

function resolveUploadDirPath(): string {
  const explicit = (process.env.UPLOAD_DIR || '').trim();
  if (explicit) return path.resolve(explicit);

  return path.join(path.dirname(DB_PATH), 'uploads');
}

export const UPLOAD_DIR = resolveUploadDirPath();
const LEGACY_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');

export function ensureUploadDir(): void {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

export function inferImageMimeFromExt(ext: string): string {
  switch (ext.toLowerCase()) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.avif':
      return 'image/avif';
    default:
      return 'application/octet-stream';
  }
}

export function validateImageBuffer(buf: Buffer, declaredMime: string): boolean {
  if (!buf || buf.length < 12) return false;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return declaredMime === 'image/jpeg' || declaredMime === 'image/jpg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return declaredMime === 'image/png';
  }
  // WEBP: RIFF....WEBP
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return declaredMime === 'image/webp';
  }
  // AVIF / ISOBMFF: ....ftypavif | ftypavis | ftypmif1
  if (buf.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buf.toString('ascii', 8, 12);
    if (brand === 'avif' || brand === 'avis' || brand === 'mif1') {
      return declaredMime === 'image/avif';
    }
  }
  return false;
}

export function resolveSafeUploadFilePath(filename: string): string | null {
  const safeName = path.basename(filename || '');
  if (!safeName || safeName !== filename || safeName.startsWith('.') || filename.includes('..')) {
    return null;
  }
  const resolved = path.resolve(UPLOAD_DIR, safeName);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

export function persistUploadedFileToDb(filename: string, mimeType: string, filePath: string): void {
  const safeName = path.basename(filename);
  const buf = fs.readFileSync(filePath);
  db.prepare(
    `INSERT INTO uploaded_files (filename, mime_type, size_bytes, data, created_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(filename) DO UPDATE SET
       mime_type = excluded.mime_type,
       size_bytes = excluded.size_bytes,
       data = excluded.data`
  ).run(safeName, mimeType, buf.length, buf);
}

export function getUploadedFileFromDb(
  safeFilename: string
): { filename: string; mime_type: string; size_bytes: number; data: Uint8Array } | undefined {
  return db
    .prepare('SELECT filename, mime_type, size_bytes, data FROM uploaded_files WHERE filename = ?')
    .get(safeFilename) as
    | { filename: string; mime_type: string; size_bytes: number; data: Uint8Array }
    | undefined;
}

export function deleteUploadedFile(filenameOrUrl: string): void {
  const safeName = path.basename(filenameOrUrl || '');
  if (!safeName || safeName.startsWith('.')) return;

  const resolved = resolveSafeUploadFilePath(safeName);
  if (resolved && fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // ignore disk cleanup errors
    }
  }
  db.prepare('DELETE FROM uploaded_files WHERE filename = ?').run(safeName);
}

export function syncDiskUploadsToDb(): void {
  ensureUploadDir();
  const dirsToScan = UPLOAD_DIR === LEGACY_UPLOAD_DIR ? [UPLOAD_DIR] : [UPLOAD_DIR, LEGACY_UPLOAD_DIR];

  for (const dir of dirsToScan) {
    if (!fs.existsSync(dir)) continue;
    let entries: string[] = [];
    try {
      entries = fs.readdirSync(dir);
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (entry.startsWith('.')) continue;
      const fullPath = path.resolve(dir, entry);
      if (!fullPath.startsWith(dir + path.sep)) continue;
      try {
        const stat = fs.statSync(fullPath);
        if (!stat.isFile()) continue;

        const ext = path.extname(entry).toLowerCase();
        const mime = inferImageMimeFromExt(ext);
        if (mime === 'application/octet-stream') continue;

        const existing = db.prepare('SELECT 1 FROM uploaded_files WHERE filename = ?').get(entry);
        if (!existing) {
          persistUploadedFileToDb(entry, mime, fullPath);
        }

        if (dir !== UPLOAD_DIR) {
          const targetPath = resolveSafeUploadFilePath(entry);
          if (targetPath && !fs.existsSync(targetPath)) {
            fs.copyFileSync(fullPath, targetPath);
          }
        }
      } catch {
        // Skip unreadable entries
      }
    }
  }
}

export function normalizeMediaUrl(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('vbscript:') || lower.startsWith('data:text/html')) {
    return null;
  }

  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.pathname.startsWith('/uploads/')) {
        return parsed.pathname;
      }
      if (parsed.pathname.startsWith('/src/assets/')) {
        return parsed.pathname;
      }
    } catch {
      return trimmed;
    }
  }

  return trimmed;
}
