// A ZIP of files as they are (PNGs are compressed already), so several pictures leave the Gallery as one download.
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** Names must be different from each other. */
export async function zip(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const out: BlobPart[] = [], list: BlobPart[] = [];
  let at = 0, listSize = 0;
  for (const f of files) {
    const data = new Uint8Array(await f.blob.arrayBuffer()), name = new TextEncoder().encode(f.name), sum = crc(data);
    // what both headers share: version, flags (names are UTF-8), stored, date (1980-01-01), checksum, sizes, name length
    const shared = (v: DataView, o: number) => {
      v.setUint16(o, 20, true); v.setUint16(o + 2, 0x800, true); v.setUint16(o + 4, 0, true); v.setUint16(o + 6, 0, true); v.setUint16(o + 8, 33, true);
      v.setUint32(o + 10, sum, true); v.setUint32(o + 14, data.length, true); v.setUint32(o + 18, data.length, true); v.setUint16(o + 22, name.length, true);
    };
    const head = new DataView(new ArrayBuffer(30)), entry = new DataView(new ArrayBuffer(46));
    head.setUint32(0, 0x04034b50, true); shared(head, 4);
    entry.setUint32(0, 0x02014b50, true); entry.setUint16(4, 20, true); shared(entry, 6); entry.setUint32(42, at, true);
    out.push(head.buffer as ArrayBuffer, name, data);
    list.push(entry.buffer as ArrayBuffer, name);
    at += 30 + name.length + data.length;
    listSize += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, listSize, true); end.setUint32(16, at, true);
  return new Blob([...out, ...list, end.buffer as ArrayBuffer], { type: "application/zip" });
}
