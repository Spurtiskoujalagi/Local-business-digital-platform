const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'public', 'uploads');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_DOC_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.bin';
    const safeExt = ext.replace(/[^a-z0-9.]/g, '').slice(0, 8);
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`;
    cb(null, unique);
  }
});

function makeUploader(allowedSet) {
  return multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (!allowedSet.has(file.mimetype)) {
        return cb(new Error('Unsupported file format. Allowed: JPG, PNG, WEBP (or PDF for documents).'));
      }
      cb(null, true);
    }
  });
}

const uploadImage = makeUploader(ALLOWED_IMAGE_TYPES);
const uploadDocument = makeUploader(ALLOWED_DOC_TYPES);

module.exports = {
  uploadImage,
  uploadDocument,
  UPLOAD_DIR
};
