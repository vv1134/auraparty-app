import fs from 'node:fs';
import path from 'node:path';

const MIME_BY_EXT = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  webm: 'audio/webm',
};

/**
 * Stores a base64 Data URL image durably inside SQLite media_blobs (so ephemeral hosts never lose uploads)
 * AND caches the decoded file in uploadsDir for fast static serving.
 */
export function saveMediaDataUrl({
  db,
  uploadsDir,
  dataUrl,
  prefix = 'img',
  suffix = '',
  maxBytes = 2_500_000,
  errorLabel = 'Image',
}) {
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl || '');
  if (!match) {
    const err = new Error(`${errorLabel} must be a PNG, JPG, or WEBP image.`);
    err.statusCode = 400;
    throw err;
  }
  const rawExt = match[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const mime = MIME_BY_EXT[ext] || 'image/jpeg';
  const b64 = match[2];
  const buffer = Buffer.from(b64, 'base64');
  if (buffer.length > maxBytes) {
    const err = new Error(`${errorLabel} must be under ${(maxBytes / 1_000_000).toFixed(1)} MB.`);
    err.statusCode = 400;
    throw err;
  }

  const cleanSuffix = String(suffix || 'u').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  const filename = `${prefix}_${cleanSuffix}_${Date.now()}.${ext}`;

  if (db) {
    db.prepare(
      `INSERT OR REPLACE INTO media_blobs (id, mime_type, data_b64, created_at)
       VALUES (?, ?, ?, ?)`
    ).run(filename, mime, b64, new Date().toISOString());
  }

  if (uploadsDir) {
    try {
      fs.mkdirSync(uploadsDir, { recursive: true });
      fs.writeFileSync(path.join(uploadsDir, filename), buffer);
    } catch {
      // Non-fatal if SQLite blob already persisted
    }
  }

  return `/uploads/${filename}`;
}

const AUDIO_EXT_MAP = {
  mpeg: 'mp3',
  mp3: 'mp3',
  mp4: 'm4a',
  m4a: 'm4a',
  'x-m4a': 'm4a',
  aac: 'aac',
  ogg: 'ogg',
  webm: 'webm',
  wav: 'wav',
  'x-wav': 'wav',
  wave: 'wav',
};

/**
 * Stores a base64 Data URL audio track (MP3, M4A, AAC, OGG, WAV, WEBM) durably inside
 * SQLite media_blobs and uploadsDir so all room listeners stream the exact same file.
 */
export function saveAudioDataUrl({
  db,
  uploadsDir,
  dataUrl,
  prefix = 'song',
  suffix = '',
  maxBytes = 10_500_000,
  errorLabel = 'Audio file',
}) {
  const match = /^data:audio\/([a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(dataUrl || '');
  if (!match) {
    const err = new Error(`${errorLabel} must be an MP3, M4A, AAC, OGG, WAV, or WEBM audio file.`);
    err.statusCode = 400;
    throw err;
  }
  const subType = match[1].toLowerCase();
  const ext = AUDIO_EXT_MAP[subType];
  if (!ext) {
    const err = new Error(`${errorLabel} format (${subType}) is not supported.`);
    err.statusCode = 400;
    throw err;
  }
  const mime = MIME_BY_EXT[ext] || `audio/${subType}`;
  const b64 = match[2];
  const buffer = Buffer.from(b64, 'base64');
  if (buffer.length > maxBytes) {
    const err = new Error(`${errorLabel} must be under ${(maxBytes / 1_000_000).toFixed(1)} MB.`);
    err.statusCode = 400;
    throw err;
  }

  const cleanSuffix = String(suffix || 'u').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  const filename = `${prefix}_${cleanSuffix}_${Date.now()}.${ext}`;

  if (db) {
    db.prepare(
      `INSERT OR REPLACE INTO media_blobs (id, mime_type, data_b64, created_at)
       VALUES (?, ?, ?, ?)`
    ).run(filename, mime, b64, new Date().toISOString());
  }

  if (uploadsDir) {
    try {
      fs.mkdirSync(uploadsDir, { recursive: true });
      fs.writeFileSync(path.join(uploadsDir, filename), buffer);
    } catch {
      // Non-fatal if SQLite blob persisted
    }
  }

  return `/uploads/${filename}`;
}

/**
 * Ensures any previously written disk files inside uploadsDir are also mirrored in SQLite media_blobs.
 */
export function syncDiskUploadsIntoDb(db, uploadsDir) {
  if (!db || !uploadsDir || !fs.existsSync(uploadsDir)) return;
  try {
    const files = fs.readdirSync(uploadsDir);
    const hasStmt = db.prepare('SELECT 1 FROM media_blobs WHERE id = ?');
    const insStmt = db.prepare(
      'INSERT OR IGNORE INTO media_blobs (id, mime_type, data_b64, created_at) VALUES (?, ?, ?, ?)'
    );
    const now = new Date().toISOString();
    for (const file of files) {
      const ext = path.extname(file).replace('.', '').toLowerCase();
      const mime = MIME_BY_EXT[ext];
      if (!mime) continue;
      if (hasStmt.get(file)) continue;
      const fullPath = path.join(uploadsDir, file);
      if (!fs.statSync(fullPath).isFile()) continue;
      const b64 = fs.readFileSync(fullPath).toString('base64');
      insStmt.run(file, mime, b64, now);
    }
  } catch {
    // ignore startup sweep errors
  }
}
