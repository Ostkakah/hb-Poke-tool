/*
 * 生成扩展图标（无依赖，纯 node）
 *   node tools/pokecatch-speed/extension/make-icons.mjs
 *
 * 画一个圆角深色底 + 黄色闪电。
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
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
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

/* ---------- 画一个闪电 ---------- */
const BOLT = [
  [0.60, 0.06], [0.27, 0.55], [0.47, 0.55],
  [0.40, 0.94], [0.73, 0.45], [0.53, 0.45],
];

function inPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function roundRect(x, y, w, h, r) {
  // 0..1 归一化坐标下判断是否在圆角矩形内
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
      let bg = 0, bolt = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const x = (px + (sx + 0.5) / S) / size;
          const y = (py + (sy + 0.5) / S) / size;
          if (roundRect(x, y, 1, 1, 0.22)) bg++;
          if (inPoly(x, y, BOLT)) bolt++;
        }
      }
      const n = S * S;
      const bgA = bg / n, boltA = bolt / n;
      // 背景渐变：#1b2440 → #35204f
      const t = (py + 0.5) / size;
      const br = Math.round(0x1b + (0x35 - 0x1b) * t);
      const bgc = Math.round(0x24 + (0x20 - 0x24) * t);
      const bb = Math.round(0x40 + (0x4f - 0x40) * t);
      // 闪电：#ffd23a → #ffb01f
      let r = br, g = bgc, b = bb, a = bgA;
      if (boltA > 0) {
        const bt = (px + py) / (2 * size);
        const lr = Math.round(0xff - (0xff - 0xff) * bt);
        const lg = Math.round(0xd2 + (0xb0 - 0xd2) * bt);
        const lb = Math.round(0x3a + (0x1f - 0x3a) * bt);
        r = Math.round(r * (1 - boltA) + lr * boltA);
        g = Math.round(g * (1 - boltA) + lg * boltA);
        b = Math.round(b * (1 - boltA) + lb * boltA);
        a = Math.max(a, boltA);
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
