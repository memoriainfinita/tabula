// Reads a ZIP without loading it whole: each entry is a slice of the file on disk.

const text = new TextDecoder();
const read = async (b: Blob, from: number, to: number) => new DataView(await b.slice(from, to).arrayBuffer());

export async function unzip(file: Blob): Promise<Map<string, () => Promise<Blob>>> {
  const tail = await read(file, Math.max(0, file.size - 65557), file.size);
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a zip');
  let count = tail.getUint16(end + 10, true);
  let size = tail.getUint32(end + 12, true);
  let at = tail.getUint32(end + 16, true);
  if (end >= 20 && tail.getUint32(end - 20, true) === 0x07064b50) {
    const where = Number(tail.getBigUint64(end - 12, true));
    const z = await read(file, where, where + 56);
    if (z.byteLength < 56 || z.getUint32(0, true) !== 0x06064b50) throw new Error('broken zip');
    count = Number(z.getBigUint64(32, true));
    size = Number(z.getBigUint64(40, true));
    at = Number(z.getBigUint64(48, true));
  }
  if (at + size > file.size) throw new Error('broken zip');
  const dir = await read(file, at, at + size);
  const out = new Map<string, () => Promise<Blob>>();
  let i = 0;
  for (let n = 0; n < count; n++) {
    if (i + 46 > dir.byteLength || dir.getUint32(i, true) !== 0x02014b50) throw new Error('broken zip');
    const method = dir.getUint16(i + 10, true);
    let packed = dir.getUint32(i + 20, true);
    const full = dir.getUint32(i + 24, true);
    const nameLen = dir.getUint16(i + 28, true);
    const extraLen = dir.getUint16(i + 30, true);
    let local = dir.getUint32(i + 42, true);
    const name = text.decode(new Uint8Array(dir.buffer, i + 46, nameLen));
    // Sizes past 4 GB live in an extra field, only those that did not fit.
    const stop = i + 46 + nameLen + extraLen;
    for (let e = i + 46 + nameLen; e + 4 <= stop; e += 4 + dir.getUint16(e + 2, true)) {
      if (dir.getUint16(e, true) !== 1) continue;
      let f = e + 4;
      if (full === 0xffffffff) f += 8;
      if (packed === 0xffffffff) {
        packed = Number(dir.getBigUint64(f, true));
        f += 8;
      }
      if (local === 0xffffffff) local = Number(dir.getBigUint64(f, true));
    }
    i = stop + dir.getUint16(i + 32, true);
    out.set(name, async () => {
      const head = await read(file, local, local + 30);
      if (head.byteLength < 30 || head.getUint32(0, true) !== 0x04034b50) throw new Error('broken zip');
      const from = local + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      const data = file.slice(from, from + packed);
      if (data.size !== packed) throw new Error('broken zip');
      if (method === 0) return data;
      if (method === 8) return new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
      throw new Error('unknown compression');
    });
  }
  return out;
}
