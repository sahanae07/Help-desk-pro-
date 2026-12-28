const multer = require('multer');
const { safeUnlink } = require('./upload');

function errorHandler(err, req, res, _next) {
  if (req && req.file && req.file.path) {
    // Only clean up if the request actually errored before committing the file
    safeUnlink(req.file.path);
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'Attachment exceeds the 5 MB size limit.' });
    }
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }

  if (err && err.code === 'P2002') {
    const target = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : 'field';
    return res.status(409).json({ error: `A record with this ${target} already exists.` });
  }

  if (err && err.code === 'P2025') {
    return res.status(404).json({ error: 'Requested record was not found.' });
  }

  const status = err.status || 500;
  const message = err.message || 'Internal server error.';
  if (status >= 500) {
    console.error('[ServerError]', err);
  }
  return res.status(status).json({ error: message });
}

module.exports = { errorHandler };
