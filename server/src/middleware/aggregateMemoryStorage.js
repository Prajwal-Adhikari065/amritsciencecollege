const multer = require('multer');

const createAggregateMemoryStorage = (maxBytes) => {
  const requestBytes = new WeakMap();

  return {
    _handleFile(req, file, callback) {
      const chunks = [];
      let fileBytes = 0;
      let settled = false;

      const finish = (error, info) => {
        if (settled) return;
        settled = true;
        callback(error, info);
      };

      file.stream.on('data', (chunk) => {
        if (settled) return;

        const totalBytes = requestBytes.get(req) || 0;
        if (chunk.length > maxBytes - totalBytes) {
          chunks.length = 0;
          file.stream.resume();
          const error = new multer.MulterError('LIMIT_FILE_SIZE', file.fieldname);
          error.aggregateLimit = true;
          finish(error);
          return;
        }

        chunks.push(chunk);
        fileBytes += chunk.length;
        requestBytes.set(req, totalBytes + chunk.length);
      });

      file.stream.once('error', (error) => finish(error));
      file.stream.once('end', () => {
        finish(null, {
          buffer: Buffer.concat(chunks, fileBytes),
          size: fileBytes,
        });
      });
    },

    _removeFile(req, file, callback) {
      delete file.buffer;
      callback(null);
    },
  };
};

module.exports = createAggregateMemoryStorage;
