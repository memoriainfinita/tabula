// What cameras write inside a photo: read the date, and take everything else out of files that will be shared.
import { isDay } from './types.ts';

const ascii = (d: Uint8Array, at: number, n: number) => String.fromCharCode(...d.subarray(at, at + n));

interface Exif { taken?: string; orientation: number }

/** Reads the TIFF block that JPEG, PNG and WebP carry. */
function readTiff(d: Uint8Array): Exif {
  const out: Exif = { orientation: 1 };
  if (d.length < 8) return out;
  const view = new DataView(d.buffer, d.byteOffset, d.length);
  const little = ascii(d, 0, 2) === 'II';
  if (!little && ascii(d, 0, 2) !== 'MM') return out;
  const u16 = (o: number) => (o + 2 <= d.length ? view.getUint16(o, little) : 0);
  const u32 = (o: number) => (o + 4 <= d.length ? view.getUint32(o, little) : 0);
  const date = (entry: number) => {
    const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}:\d{2}:\d{2})/.exec(ascii(d, u32(entry + 8), 19));
    if (!m || m[1] === '0000') return undefined;
    const day = `${m[1]}-${m[2]}-${m[3]}`;
    return isDay(day) ? `${day}T${m[4]}` : undefined;
  };
  const walk = (ifd: number, visit: (tag: number, entry: number) => void) => {
    if (ifd < 8 || ifd + 2 > d.length) return;
    const n = Math.min(u16(ifd), 500);
    for (let i = 0; i < n; i++) visit(u16(ifd + 2 + i * 12), ifd + 2 + i * 12);
  };
  let changed: string | undefined;
  walk(u32(4), (tag, e) => {
    if (tag === 0x0112) {
      const o = u16(e + 8);
      if (o >= 1 && o <= 8) out.orientation = o;
    }
    if (tag === 0x0132) changed = date(e);
    if (tag === 0x8769) walk(u32(e + 8), (t, s) => { if (t === 0x9003) out.taken = date(s); });
  });
  out.taken ??= changed;
  return out;
}

const isJpeg = (d: Uint8Array) => d[0] === 0xff && d[1] === 0xd8;
const isPng = (d: Uint8Array) => d[0] === 0x89 && ascii(d, 1, 3) === 'PNG';
const isWebp = (d: Uint8Array) => ascii(d, 0, 4) === 'RIFF' && ascii(d, 8, 4) === 'WEBP';

interface Segment { marker: number; start: number; end: number }

/** The parts of the first picture in a JPEG; each scan goes inside the part that opens it. */
function* segments(d: Uint8Array): Generator<Segment> {
  let i = 2;
  while (i + 2 <= d.length && d[i] === 0xff) {
    const marker = d[i + 1];
    if (marker === 0xff) { i++; continue; }
    if (marker === 0xd9) { yield { marker, start: i, end: i + 2 }; return; }
    if (i + 4 > d.length) return;
    let end = i + 2 + ((d[i + 2] << 8) | d[i + 3]);
    if (marker === 0xda) {
      while (end + 1 < d.length && !(d[end] === 0xff && d[end + 1] !== 0 && !(d[end + 1] >= 0xd0 && d[end + 1] <= 0xd7))) end++;
      if (end + 1 >= d.length) end = d.length;
    }
    yield { marker, start: i, end: Math.min(end, d.length) };
    i = end;
  }
}

const isExif = (d: Uint8Array, s: Segment) => s.marker === 0xe1 && ascii(d, s.start + 4, 4) === 'Exif';

function* chunks(d: Uint8Array, webp: boolean): Generator<{ name: string; start: number; end: number; data: Uint8Array }> {
  const view = new DataView(d.buffer, d.byteOffset, d.length);
  let i = webp ? 12 : 8;
  while (i + 8 <= d.length) {
    const size = view.getUint32(webp ? i + 4 : i, webp);
    const name = ascii(d, webp ? i : i + 4, 4);
    const end = Math.min(d.length, i + 8 + size + (webp ? size % 2 : 4));
    yield { name, start: i, end, data: d.subarray(i + 8, Math.min(d.length, i + 8 + size)) };
    i = end;
  }
}

export function readExif(d: Uint8Array): Exif {
  if (isJpeg(d)) {
    for (const s of segments(d)) {
      if (s.marker === 0xda) break;
      if (isExif(d, s)) return readTiff(d.subarray(s.start + 10, s.end));
    }
  } else if (isPng(d)) {
    for (const c of chunks(d, false)) if (c.name === 'eXIf') return readTiff(c.data);
  } else if (isWebp(d)) {
    for (const c of chunks(d, true)) if (c.name === 'EXIF') return readTiff(ascii(c.data, 0, 4) === 'Exif' ? c.data.subarray(6) : c.data);
  }
  return { orientation: 1 };
}

/** A TIFF block that says which way up the photo goes, and nothing else. */
const orientationOnly = (o: number) => new Uint8Array([0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0]);
/** What goes before it in a JPEG: the marker, the length and the name. */
const APP1 = new Uint8Array([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0]);
const named = (name: string) => Uint8Array.from(name, (c) => c.charCodeAt(0));
const uint32 = (n: number, little = false) => {
  const d = new Uint8Array(4);
  new DataView(d.buffer).setUint32(0, n, little);
  return d;
};

/** The sum that closes each part of a PNG. */
function crc(d: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of d) {
    c ^= byte;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return ~c >>> 0;
}

function join(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/**
 * The same picture without where, when, or with what it was taken. The pixels are not touched.
 * Returns null for formats it cannot clean this way, and for files whose parts do not follow one another: browsers
 * put up with them, but what is left after the cleaning might not be a picture.
 */
export function stripMetadata(d: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (isJpeg(d)) {
    const { orientation } = readExif(d);
    const parts = [d.subarray(0, 2)];
    if (orientation > 1) parts.push(APP1, orientationOnly(orientation));
    let closed = false;
    let scanned = false;
    let end = 2;
    for (const s of segments(d)) {
      const app = s.marker >= 0xe0 && s.marker <= 0xef;
      // Kept: JFIF, the colour profile and Adobe's colour transform. What follows the end of the picture is
      // dropped: phones put videos and second photos there, with their own location.
      const keep = !app || s.marker === 0xe0 || s.marker === 0xee || (s.marker === 0xe2 && ascii(d, s.start + 4, 11) === 'ICC_PROFILE');
      if (keep && s.marker !== 0xfe) parts.push(d.subarray(s.start, s.end));
      closed ||= s.marker === 0xd9;
      scanned ||= s.marker === 0xda;
      ({ end } = s);
    }
    if (!scanned || (!closed && end < d.length)) return null;
    if (!closed) parts.push(new Uint8Array([0xff, 0xd9]));
    return join(parts);
  }
  if (isPng(d)) {
    const drop = new Set(['eXIf', 'tEXt', 'iTXt', 'zTXt', 'tIME']);
    const { orientation } = readExif(d);
    const parts = [d.subarray(0, 8)];
    for (const c of chunks(d, false)) {
      if (!drop.has(c.name)) parts.push(d.subarray(c.start, c.end));
      if (c.name === 'IHDR' && orientation > 1) {
        const block = join([named('eXIf'), orientationOnly(orientation)]);
        parts.push(uint32(block.length - 4), block, uint32(crc(block)));
      }
      if (c.name === 'IEND') return join(parts);
    }
    return null;
  }
  if (isWebp(d)) {
    const { orientation } = readExif(d);
    const parts: Uint8Array[] = [d.slice(0, 12)];
    let seen = false;
    for (const c of chunks(d, true)) {
      if (c.name === 'EXIF' || c.name === 'XMP ') continue;
      const part = d.slice(c.start, c.end);
      if (c.name === 'VP8X') part[8] = (part[8] & ~0b1100) | (orientation > 1 ? 0b1000 : 0);
      seen ||= ['VP8 ', 'VP8L', 'ANMF'].includes(c.name);
      parts.push(part);
    }
    if (!seen) return null;
    if (orientation > 1) {
      const block = orientationOnly(orientation);
      parts.push(named('EXIF'), uint32(block.length, true), block);
    }
    const out = join(parts);
    if (out.length >= 12) new DataView(out.buffer).setUint32(4, out.length - 8, true);
    return out;
  }
  return null;
}
