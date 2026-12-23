import { check, MiB, MAX_FILE, text, ViewerError } from './model.mjs';

// Central directory first: enforce quotas before inflating anything. Never
// resolve an entry against the network or the device filesystem.
export function resolvePath(base, relative) {
  check(typeof relative === 'string' && !/[:\0]/.test(relative), 'archive');
  relative = relative.replaceAll('\\', '/');
  const path = relative.startsWith('/')
    ? relative.slice(1)
    : base.slice(0, base.lastIndexOf('/') + 1) + relative;
  const parts = [];
  for (const part of path.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      check(parts.length, 'archive');
      parts.pop();
    } else parts.push(part);
  }
  return parts.join('/');
}

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
export function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++)
    crc = crcTable[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
export class Zip {
  constructor(bytes) {
    this.bytes = bytes;
    this.entries = new Map();
    this.expanded = 0;
    const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const u16 = (i) => d.getUint16(i, true),
      u32 = (i) => d.getUint32(i, true);
    let end = bytes.length - 22;
    while (
      end >= Math.max(0, bytes.length - 65557) &&
      !(u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === bytes.length)
    )
      end--;
    check(end >= Math.max(0, bytes.length - 65557), 'archive');
    const count = u16(end + 10),
      offset = u32(end + 16),
      size = u32(end + 12);
    check(
      !u16(end + 4) &&
        !u16(end + 6) &&
        count === u16(end + 8) &&
        count <= 2048 &&
        offset + size <= end,
      'archive',
    );
    let cursor = offset;
    for (let i = 0; i < count; i++) {
      check(cursor + 46 <= end && u32(cursor) === 0x02014b50, 'archive');
      const flag = u16(cursor + 8),
        method = u16(cursor + 10),
        crc = u32(cursor + 16);
      const compressed = u32(cursor + 20),
        length = u32(cursor + 24);
      const nameLength = u16(cursor + 28),
        extra = u16(cursor + 30),
        comment = u16(cursor + 32);
      const local = u32(cursor + 42);
      check(
        cursor + 46 + nameLength + extra + comment <= end && nameLength <= 1024,
        'archive',
      );
      const name = text(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
      cursor += 46 + nameLength + extra + comment;
      check(
        !(flag & 1) && (method === 0 || method === 8) && local + 30 <= offset,
        'archive',
      );
      check(
        u32(local) === 0x04034b50 &&
          u16(local + 8) === method &&
          !(u16(local + 6) & 1),
        'archive',
      );
      const start = local + 30 + u16(local + 26) + u16(local + 28);
      check(
        start + compressed <= offset && (method !== 0 || compressed === length),
        'archive',
      );
      if (name.endsWith('/')) continue;
      let path = resolvePath('', name.replace(/[:\0]/g, '_'));
      check(path, 'archive');
      // Names in an old encoding may read alike: keep both files.
      for (let n = 2; this.entries.has(path); n++)
        path = resolvePath('', name.replace(/[:\0]/g, '_')).replace(
          /(\.[^./]*)?$/,
          ` (${n})$1`,
        );
      this.entries.set(path, { start, compressed, length, method, crc });
    }
    check(cursor === offset + size, 'archive');
  }
  async read(name, max = MAX_FILE) {
    const e = this.entries.get(name);
    check(e, 'missing-resource');
    // Quotas apply to what is read: a sliced project carries G-code we never open.
    check(e.length <= max, 'limit');
    check(e.length <= Math.max(4 * MiB, e.compressed * 1000), 'limit');
    check((this.expanded += e.length) <= 400 * MiB, 'limit');
    const input = this.bytes.subarray(e.start, e.start + e.compressed);
    if (e.method === 0) {
      check(crc32(input) === e.crc, 'archive');
      return input;
    }
    // Presented as gzip, the entry has its checksum and length verified natively.
    const trailer = new DataView(new ArrayBuffer(8));
    trailer.setUint32(0, e.crc, true);
    trailer.setUint32(4, e.length, true);
    const header = new Uint8Array([31, 139, 8, 0, 0, 0, 0, 0, 0, 255]);
    const reader = new Blob([header, input, trailer.buffer])
      .stream()
      .pipeThrough(new DecompressionStream('gzip'))
      .getReader();
    const output = new Uint8Array(e.length);
    let pos = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        check(pos + value.length <= output.length, 'archive');
        output.set(value, pos);
        pos += value.length;
      }
      check(pos === e.length, 'archive');
      return output;
    } catch (error) {
      await reader.cancel().catch(() => {});
      throw error instanceof ViewerError ? error : new ViewerError('archive');
    } finally {
      reader.releaseLock();
    }
  }
}
