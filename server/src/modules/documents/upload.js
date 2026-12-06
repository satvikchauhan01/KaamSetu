import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { env } from '../../config/env.js';
import { DOC_MAX_BYTES, DOC_MIME_TYPES } from '../../config/constants.js';
import { AppError } from '../../utils/errors.js';

export const documentsDir = path.resolve(env.uploadDir, 'documents');

const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'application/pdf': '.pdf' };

const storage = multer.diskStorage({
  destination(req, file, cb) {
    fs.mkdirSync(documentsDir, { recursive: true });
    cb(null, documentsDir);
  },
  // Random names: the original file name is never used as a path.
  filename(req, file, cb) {
    cb(null, crypto.randomBytes(16).toString('hex') + (EXT[file.mimetype] || ''));
  },
});

export const uploadDocument = multer({
  storage,
  limits: { fileSize: DOC_MAX_BYTES, files: 1 },
  fileFilter(req, file, cb) {
    if (!DOC_MIME_TYPES.includes(file.mimetype)) {
      return cb(new AppError(400, 'UNSUPPORTED_FILE', 'Upload a JPG, PNG or PDF file'));
    }
    cb(null, true);
  },
}).single('file');

// The browser-reported type can be faked, so the first bytes are checked too.
const SIGNATURES = {
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47],
  'application/pdf': [0x25, 0x50, 0x44, 0x46], // %PDF
};

export function matchesSignature(filePath, mimeType) {
  const expected = SIGNATURES[mimeType];
  if (!expected) return false;
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(expected.length);
    fs.readSync(fd, buf, 0, expected.length, 0);
    return expected.every((b, i) => buf[i] === b);
  } finally {
    fs.closeSync(fd);
  }
}
