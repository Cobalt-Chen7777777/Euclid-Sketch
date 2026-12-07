/**
 * PNG 里塞文本：用 iTXt 块存一段 UTF-8，粘到别处再拿回来还能读出来。
 * 画布图形就存在这里——PNG 本身是图，元数据里带着能重建图形的 JSON。
 *
 * 只认 iTXt（国际文本块），不压缩；读的时候跳过压缩标志、语言标签和翻译后的关键字。
 */

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function readU32(b: Uint8Array, at: number): number {
  return ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
}

function u32(v: number): Uint8Array {
  return new Uint8Array([(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]);
}

export function isPng(bytes: Uint8Array): boolean {
  if (bytes.length < 8) return false;
  for (let i = 0; i < 8; i += 1) if (bytes[i] !== SIGNATURE[i]) return false;
  return true;
}

interface Chunk {
  type: string;
  /** 整块（长度 + 类型 + 数据 + CRC）在文件里的范围 */
  start: number;
  end: number;
  dataStart: number;
  dataEnd: number;
}

function readChunks(b: Uint8Array): Chunk[] | null {
  if (!isPng(b)) return null;
  const out: Chunk[] = [];
  let i = 8;
  while (i + 12 <= b.length) {
    const len = readU32(b, i);
    const dataStart = i + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > b.length) return null;
    const type = String.fromCharCode(b[i + 4]!, b[i + 5]!, b[i + 6]!, b[i + 7]!);
    out.push({ type, start: i, end: dataEnd + 4, dataStart, dataEnd });
    i = dataEnd + 4;
    if (type === "IEND") return out;
  }
  return null;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function itxtChunk(keyword: string, text: string): Uint8Array {
  const enc = new TextEncoder();
  const head = enc.encode(keyword);
  const body = enc.encode(text);
  // 关键字\0 压缩标志\0 压缩方法\0 语言标签\0 翻译后的关键字\0 文本
  const data = new Uint8Array(head.length + 1 + 2 + 2 + body.length);
  let at = 0;
  data.set(head, at); at += head.length;
  data[at] = 0; at += 1;
  data[at] = 0; at += 1;   // 不压缩
  data[at] = 0; at += 1;   // 压缩方法
  data[at] = 0; at += 1;   // 语言标签
  data[at] = 0; at += 1;   // 翻译后的关键字
  data.set(body, at);
  const typed = concat([new TextEncoder().encode("iTXt"), data]);
  return concat([u32(data.length), typed, u32(crc32(typed))]);
}

/** 这个 iTXt 块的关键字是不是 keyword */
function keywordOf(b: Uint8Array, c: Chunk): string | null {
  if (c.type !== "iTXt") return null;
  let end = c.dataStart;
  while (end < c.dataEnd && b[end] !== 0) end += 1;
  if (end >= c.dataEnd) return null;
  return new TextDecoder().decode(b.subarray(c.dataStart, end));
}

/** 写入文本块；已有同名关键字就先去掉，不是 PNG 就原样返回 */
export function embedText(png: Uint8Array, keyword: string, text: string): Uint8Array {
  const list = readChunks(png);
  if (!list) return png;
  const chunk = itxtChunk(keyword, text);
  const parts: Uint8Array[] = [png.subarray(0, 8)];
  for (const c of list) {
    if (c.type === "IEND") parts.push(chunk);
    if (c.type === "iTXt" && keywordOf(png, c) === keyword) continue;
    parts.push(png.subarray(c.start, c.end));
  }
  return concat(parts);
}

/** 读出文本；没有这个关键字返回 null */
export function extractText(png: Uint8Array, keyword: string): string | null {
  const list = readChunks(png);
  if (!list) return null;
  for (const c of list) {
    if (c.type !== "iTXt" || keywordOf(png, c) !== keyword) continue;
    let i = c.dataStart + keyword.length + 1;
    // 压缩标志、压缩方法各一字节；压缩过的块（标志非 0）本工具不写，也不解
    if (i + 2 > c.dataEnd || png[i] !== 0) continue;
    i += 2;
    for (let k = 0; k < 2 && i < c.dataEnd; k += 1) {
      while (i < c.dataEnd && png[i] !== 0) i += 1;
      i += 1;
    }
    if (i > c.dataEnd) continue;
    return new TextDecoder().decode(png.subarray(i, c.dataEnd));
  }
  return null;
}
