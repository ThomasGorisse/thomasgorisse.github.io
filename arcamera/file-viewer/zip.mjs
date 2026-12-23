import { check, MiB, MAX_FILE, text } from './model.mjs';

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
  for (const b of bytes) crc = crcTable[(crc ^ b) & 255] ^ (crc >>> 8);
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
      const path = resolvePath('', name);
      check(path && !this.entries.has(path), 'archive');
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
    const reader = new Blob([input])
      .stream()
      .pipeThrough(new DecompressionStream('deflate-raw'))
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
      check(pos === e.length && crc32(output) === e.crc, 'archive');
      return output;
    } catch (error) {
      await reader.cancel().catch(() => {});
      throw error;
    } finally {
      reader.releaseLock();
    }
  }
}
