/**
 * UTF-8 文本与 base64 互转。
 * 不用 btoa/atob：它们只认 latin1，中文会直接抛错；批注里的图形数据一定含中文。
 */

const TABLE = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

const LOOKUP = (() => {
  const map = new Int16Array(128).fill(-1);
  for (let i = 0; i < TABLE.length; i += 1) map[TABLE.charCodeAt(i)] = i;
  return map;
})();

export function encodeBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = i + 1 < bytes.length ? bytes[i + 1]! : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2]! : 0;
    const n = (a << 16) | (b << 8) | c;
    out += TABLE[(n >>> 18) & 63]! + TABLE[(n >>> 12) & 63]!;
    out += i + 1 < bytes.length ? TABLE[(n >>> 6) & 63]! : "=";
    out += i + 2 < bytes.length ? TABLE[n & 63]! : "=";
  }
  return out;
}

/** 解码失败返回 null（不抛错，调用方按「没有数据」处理） */
export function decodeBase64(b64: string): string | null {
  const clean = b64.replace(/[\s=]+/g, "");
  const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let at = 0;
  let acc = 0;
  let bits = 0;
  for (const ch of clean) {
    const v = ch.charCodeAt(0) < 128 ? LOOKUP[ch.charCodeAt(0)]! : -1;
    if (v < 0) return null;
    acc = (acc << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[at] = (acc >>> bits) & 0xff;
      at += 1;
    }
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, at));
  } catch {
    return null;
  }
}
