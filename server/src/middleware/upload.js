const multer = require('multer');

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const allowedExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf', '.doc', '.docx', '.webm', '.ogg', '.m4a', '.mp4', '.wav', '.mp3']);
const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1, fields: 4, fieldSize: 4000 },
  fileFilter(req, file, callback) {
    const normalized = String(file.originalname || '').replace(/\\/g, '/');
    const extension = require('path').extname(normalized).toLowerCase();
    if (!allowedExtensions.has(extension)) return callback(Object.assign(new Error('Unsupported file type. Choose JPG, JPEG, PNG, WEBP, PDF, DOC, DOCX, WEBM, OGG, M4A, MP4, WAV or MP3.'), { status: 415 }));
    callback(null, true);
  }
}).single('file');

module.exports = function parseUpload(req, res, next) {
  parser(req, res, (error) => {
    if (!error) return next();
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : error.code === 'LIMIT_UNEXPECTED_FILE' ? 400 : (error.status || 400);
    return res.status(status).json({ message: status === 413 ? 'File is larger than the 10 MB limit.' : error.message || 'Could not read uploaded file.' });
  });
};
module.exports.MAX_FILE_SIZE = MAX_FILE_SIZE;
