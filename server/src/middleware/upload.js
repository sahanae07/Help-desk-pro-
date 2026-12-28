const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { UPLOADS_DIR, MAX_ATTACHMENT_BYTES, ALLOWED_MIME_TYPES } = require('../config');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.pdf'].includes(ext) ? ext : '';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

function fileFilter(_req, file, cb) {
  const mime = (file.mimetype || '').toLowerCase();
  const ext = path.extname(file.originalname || '').toLowerCase();
  const allowedExts = ALLOWED_MIME_TYPES[mime];

  if (!allowedExts || !allowedExts.includes(ext)) {
    const err = new Error('Only JPG, PNG, or PDF attachments are allowed.');
    err.status = 400;
    return cb(err, false);
  }
  return cb(null, true);
}

const uploadSingle = multer({
  storage,
  limits: {
    fileSize: MAX_ATTACHMENT_BYTES,
    files: 1,
  },
  fileFilter,
});

/**
 * Inspects file magic bytes to prevent disguised executable/text files.
 */
function hasValidMagicBytes(filePath, mimeType) {
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(8);
    const bytesRead = fs.readSync(fd, buf, 0, 8, 0);
    if (bytesRead < 4) return false;

    if (mimeType === 'image/jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (mimeType === 'image/png') {
      return (
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a
      );
    }
    if (mimeType === 'application/pdf') {
      return buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46; // %PDF
    }
    return false;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) {
      fs.closeSync(fd);
    }
  }
}

function safeUnlink(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore cleanup errors
  }
}

function verifyUploadedFile(req, res, next) {
  if (!req.file) return next();
  const valid = hasValidMagicBytes(req.file.path, req.file.mimetype.toLowerCase());
  if (!valid) {
    safeUnlink(req.file.path);
    return res.status(400).json({
      error: 'Invalid file content. Only genuine JPG, PNG, or PDF files are accepted.',
    });
  }
  return next();
}

module.exports = { uploadSingle, verifyUploadedFile, safeUnlink, hasValidMagicBytes };
