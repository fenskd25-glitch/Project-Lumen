import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const TYPES = { '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.flac': 'audio/flac', '.ogg': 'audio/ogg' };
export function audioType(ext, b) {
  const text = b.toString('latin1');
  const valid = ext === '.wav' ? text.startsWith('RIFF') && text.slice(8, 12) === 'WAVE'
    : ext === '.flac' ? text.startsWith('fLaC')
    : ext === '.ogg' ? text.startsWith('OggS')
    : ext === '.mp3' ? text.startsWith('ID3') || (b[0] === 255 && (b[1] & 224) === 224) : false;
  if (!valid) throw Error('UNSUPPORTED_OR_INVALID_AUDIO');
  return TYPES[ext];
}
function within(root, file) { const r = path.relative(root, file); return r !== '' && !r.startsWith('..' + path.sep) && r !== '..' && !path.isAbsolute(r); }

// Only the native chooser / trusted catalog adapter may hold registerSelected.
// Model-facing tools receive opaque references, never filesystem paths.
export function createLocalFiles({ root, maxBytes = 512 * 1024 * 1024, ttlMs = 15 * 60 * 1000, now = Date.now }) {
  const base = fs.realpathSync.native(root), refs = new Map();
  function inspect(input) {
    const absolute = path.resolve(input);
    if (!within(base, absolute)) throw Error('PATH_OUTSIDE_LIBRARY');
    let cursor = base;
    for (const part of path.relative(base, absolute).split(path.sep)) {
      cursor = path.join(cursor, part);
      if (fs.lstatSync(cursor).isSymbolicLink()) throw Error('LINK_REFUSED');
    }
    const real = fs.realpathSync.native(absolute);
    if (!within(base, real)) throw Error('PATH_OUTSIDE_LIBRARY');
    const fd = fs.openSync(real, 'r');
    try {
      const stat = fs.fstatSync(fd);
      if (!stat.isFile() || stat.size <= 0 || stat.size > maxBytes) throw Error('FILE_SIZE_OR_TYPE');
      const header = Buffer.alloc(16); fs.readSync(fd, header, 0, 16, 0);
      const mime = audioType(path.extname(real).toLowerCase(), header);
      return { path: real, name: path.basename(real), mime, size: stat.size, mtimeMs: stat.mtimeMs, ino: stat.ino, dev: stat.dev };
    } finally { fs.closeSync(fd); }
  }
  function registerSelected(input, owner) {
    if (typeof owner !== 'string' || !owner) throw Error('OWNER_REQUIRED');
    for (const [ref, record] of refs) if (now() > record.expires) refs.delete(ref);
    if (refs.size >= 256) throw Error('REFERENCE_LIMIT');
    const file = inspect(input), ref = randomUUID();
    refs.set(ref, { ...file, owner, expires: now() + ttlMs });
    return { ref, name: file.name, mime: file.mime, size: file.size };
  }
  function resolve(ref, owner) {
    const record = refs.get(ref);
    if (!record || record.owner !== owner || now() > record.expires) throw Error('INVALID_FILE_REFERENCE');
    const actual = inspect(record.path);
    for (const key of ['path', 'size', 'mtimeMs', 'ino', 'dev', 'mime']) if (actual[key] !== record[key]) throw Error('FILE_CHANGED');
    return { ...record };
  }
  function open(ref, owner) {
    const record = resolve(ref, owner), fd = fs.openSync(record.path, 'r');
    const stat = fs.fstatSync(fd);
    if (stat.size !== record.size || stat.mtimeMs !== record.mtimeMs || stat.ino !== record.ino || stat.dev !== record.dev) {
      fs.closeSync(fd); throw Error('FILE_CHANGED');
    }
    return { ...record, fd };
  }
  function revoke(ref, owner) { if (refs.get(ref)?.owner !== owner) return false; return refs.delete(ref); }
  return { registerSelected, resolve, open, revoke };
}

export function byteRange(header, size) {
  if (!header) return { start: 0, end: size - 1, status: 200 };
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) throw Error('INVALID_RANGE');
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] ? (match[2] ? Math.min(Number(match[2]), size - 1) : size - 1) : size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= size) throw Error('INVALID_RANGE');
  return { start, end, status: 206 };
}
