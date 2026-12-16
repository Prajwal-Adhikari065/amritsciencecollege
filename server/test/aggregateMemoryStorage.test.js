const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { test } = require('node:test');
const createAggregateMemoryStorage = require('../src/middleware/aggregateMemoryStorage');

const storeFile = (storage, req, bytes) => new Promise((resolve, reject) => {
  storage._handleFile(req, {
    fieldname: 'media',
    stream: Readable.from([Buffer.alloc(bytes)]),
  }, (error, info) => {
    if (error) reject(error);
    else resolve(info);
  });
});

test('aggregate memory storage accepts the exact request limit and rejects bytes beyond it', async () => {
  const storage = createAggregateMemoryStorage(5);
  const req = {};

  const firstFile = await storeFile(storage, req, 3);
  assert.equal(firstFile.size, 3);
  assert.equal(firstFile.buffer.length, 3);

  await assert.rejects(storeFile(storage, req, 3), (error) => (
    error.name === 'MulterError'
    && error.code === 'LIMIT_FILE_SIZE'
    && error.aggregateLimit === true
  ));
});
