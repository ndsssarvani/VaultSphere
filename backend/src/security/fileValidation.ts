import crypto from 'node:crypto';
import path from 'node:path';

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.docx',
]);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

function matchesMagicBytes(ext: string, buf: Buffer): boolean {
  if (ext === '.pdf') {
    return buf.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (ext === '.png') {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === '.webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (ext === '.docx') {
    return buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b;
  }
  // Text formats (.txt, .md, .csv, .json): reject null bytes (binary disguised as text)
  return !buf.subarray(0, 1024).includes(0x00);
}

export interface ValidatedFile {
  checksum: string;
}

export function validateUploadedFile(file: Express.Multer.File): ValidatedFile {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new Error(`File extension "${ext || 'none'}" is not permitted`);
  }

  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    throw new Error(`MIME type "${file.mimetype}" is not permitted`);
  }

  if (!file.buffer || file.buffer.length === 0) {
    throw new Error('Uploaded file is empty');
  }

  if (!matchesMagicBytes(ext, file.buffer)) {
    throw new Error(`File content signature does not match extension "${ext}"`);
  }

  const checksum = crypto.createHash('sha256').update(file.buffer).digest('hex');
  return { checksum };
}
