/*
 * 生成扩展图标（无依赖，纯 node）
 *   node tools/pokecatch-underground/extension/make-icons.mjs
 *
 * 画一个 ∞（无限）符号：两个圆环，深青蓝渐变底。
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, 'icons');
mkdirSync(outDir, { recursive: true });

/* ---------- 最小 PNG 编码器 ---------- */
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePNG(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;   // bit depth
  ihdr[9] = 6;   // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------- ∞ 造型 ---------- */
const RINGS = [
  { cx: 0.345, cy: 0.5, r: 0.215 },
  { cx: 0.655, cy: 0.5, r: 0.215 },
];
const THICK = 0.088;

function inShape(x, y) {
  for (const g of RINGS) {
    const d = Math.hypot(x - g.cx, y - g.cy);
    if (d <= g.r && d >= g.r - THICK) return true;
  }
  return false;
}

function roundRect(x, y, r) {
  const cx = Math.min(Math.max(x, r), 1 - r);
  const cy = Math.min(Math.max(y, r), 1 - r);
  if (x < 0 || x > 1 || y < 0 || y > 1) return false;
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r + 1e-9;
}

function makeIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const S = 4; // 每个像素 4×4 采样，抗锯齿
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let bg = 0, mark = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const x = (px + (sx + 0.5) / S) / size;
          const y = (py + (sy + 0.5) / S) / size;
          if (roundRect(x, y, 0.22)) bg++;
          if (inShape(x, y)) mark++;
        }
      }
      const n = S * S;
      const bgA = bg / n, markA = mark / n;
      // 背景渐变：#0e1c30 → #142a46
      const t = (py + 0.5) / size;
      let r = Math.round(0x0e + (0x14 - 0x0e) * t);
      let g = Math.round(0x1c + (0x2a - 0x1c) * t);
      let b = Math.round(0x30 + (0x46 - 0x30) * t);
      let a = bgA;
      if (markA > 0) {
        // ∞：#6ff0f0 → #3ca9d6
        const bt = (px + py) / (2 * size);
        const mr = Math.round(0x6f - (0x6f - 0x3c) * bt);
        const mg = Math.round(0xf0 + (0xa9 - 0xf0) * bt);
        const mb = Math.round(0x8a + (0xd6 - 0x8a) * bt);
        r = Math.round(r * (1 - markA) + mr * markA);
        g = Math.round(g * (1 - markA) + mg * markA);
        b = Math.round(b * (1 - markA) + mb * markA);
        a = Math.max(a, markA);
      }
      const o = (py * size + px) * 4;
      buf[o] = r; buf[o + 1] = g; buf[o + 2] = b; buf[o + 3] = Math.round(a * 255);
    }
  }
  return encodePNG(size, size, buf);
}

for (const size of [16, 32, 48, 128]) {
  const p = join(outDir, `icon${size}.png`);
  writeFileSync(p, makeIcon(size));
  console.log('wrote', p);
}
