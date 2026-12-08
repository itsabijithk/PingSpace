const fs = require('fs/promises');
const { createReadStream } = require('fs');
const path = require('path');

// Storage adapter boundary: replace this implementation with a private object
// storage adapter in production while keeping controllers provider-agnostic.
const root = path.resolve(__dirname, '../../uploads');

async function put(key, buffer) {
  const safeName = path.basename(key);
  if (safeName !== key || !/^[a-f0-9-]+\.(jpg|png|webp|pdf|doc|docx|webm|ogg|m4a|mp4|wav|mp3)$/.test(key)) {
    throw new Error('Invalid storage key');
  }
  await fs.mkdir(root, { recursive: true });
  const target = path.resolve(root, safeName);
  if (!target.startsWith(`${root}${path.sep}`)) throw new Error('Invalid storage path');
  await fs.writeFile(target, buffer, { flag: 'wx', mode: 0o600 });
  return key;
}

async function resolveKey(key) {
  const safeName = path.basename(key || '');
  if (safeName !== key || !/^[a-f0-9-]+\.(jpg|png|webp|pdf|doc|docx|webm|ogg|m4a|mp4|wav|mp3)$/.test(key || '')) {
    throw new Error('Invalid storage key');
  }
  const target = path.resolve(root, safeName);
  if (!target.startsWith(`${root}${path.sep}`)) throw new Error('Invalid storage path');
  return target;
}

async function open(key) {
  const stream = createReadStream(await resolveKey(key));
  await new Promise((resolve, reject) => {
    stream.once('open', resolve);
    stream.once('error', reject);
  });
  return stream;
}

async function remove(key) {
  try { await fs.unlink(await resolveKey(key)); } catch (error) { if (error.code !== 'ENOENT') throw error; }
}

module.exports = { put, open, remove };
