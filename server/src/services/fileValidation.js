const path = require('path');

const definitions = {
  '.jpg': { mime: 'image/jpeg', detect: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  '.jpeg': { mime: 'image/jpeg', detect: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  '.png': { mime: 'image/png', detect: (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
  '.webp': { mime: 'image/webp', detect: (b) => b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' },
  '.pdf': { mime: 'application/pdf', detect: (b) => b.subarray(0, 5).toString('ascii') === '%PDF-' },
  '.doc': { mime: 'application/msword', detect: (b) => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) },
  '.docx': { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', detect: (b) => {
    if (b.length < 30 || b[0] !== 0x50 || b[1] !== 0x4b || ![0x03, 0x05, 0x07].includes(b[2])) return false;
    const names = new Set();
    for (let offset = 0; offset <= b.length - 46;) {
      const header = b.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), offset);
      if (header < 0 || header + 46 > b.length) break;
      const nameLength = b.readUInt16LE(header + 28); const extraLength = b.readUInt16LE(header + 30); const commentLength = b.readUInt16LE(header + 32);
      if (header + 46 + nameLength + extraLength + commentLength > b.length) return false;
      names.add(b.toString('utf8', header + 46, header + 46 + nameLength));
      offset = header + 46 + nameLength + extraLength + commentLength;
    }
    return names.has('[Content_Types].xml') && names.has('word/document.xml');
  } },
  '.webm': { mime: 'audio/webm', detect: (b) => b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 },
  '.ogg': { mime: 'audio/ogg', detect: (b) => b.length >= 4 && b.toString('ascii', 0, 4) === 'OggS' },
  '.m4a': { mime: 'audio/mp4', detect: (b) => b.length >= 12 && b.toString('ascii', 4, 8) === 'ftyp' },
  '.mp4': { mime: 'audio/mp4', detect: (b) => b.length >= 12 && b.toString('ascii', 4, 8) === 'ftyp' },
  '.wav': { mime: 'audio/wav', detect: (b) => b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WAVE' },
  '.mp3': { mime: 'audio/mpeg', detect: (b) => b.length >= 3 && ((b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) }
};

function inspect(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || !file.buffer.length) return { error: 'Choose a non-empty file.' };
  const originalName = String(file.originalname || '').replace(/\\/g, '/').split('/').pop().replace(/[\u0000-\u001f\u007f]/g, '').trim();
  const extension = path.extname(originalName).toLowerCase();
  const definition = definitions[extension];
  if (!definition) return { error: 'Unsupported file type. Choose JPG, JPEG, PNG, WEBP, PDF, DOC, DOCX, WEBM, OGG, M4A, MP4, WAV or MP3.' };
  if (!definition.detect(file.buffer)) return { error: 'The file content does not match its file extension.' };
  return {
    originalName: originalName.slice(0, 255) || `attachment${extension}`,
    extension: extension === '.jpeg' ? '.jpg' : extension,
    mimeType: definition.mime,
    size: file.buffer.length
  };
}

module.exports = { inspect, definitions };
