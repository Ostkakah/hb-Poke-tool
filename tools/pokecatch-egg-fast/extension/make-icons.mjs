/*
 * 生成扩展图标（无依赖，纯 node）
 *   node tools/pokecatch-egg-fast/extension/make-icons.mjs
 *
 * 画一个圆角深色底 + 一颗带斑点的蛋。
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

/* ---------- 画一颗蛋 ---------- */
const CX = 0.5, CY = 0.53;      // 蛋心
const RX = 0.29, RY = 0.40;     // 半宽 / 半高

// 蛋形：上窄下宽（用 (1 + 0.22t) 把上半个压窄）
function eggHalfWidth(t) {
  if (t <= -1 || t >= 1) return 0;
  return RX * Math.sqrt(1 - t * t) * (1 + 0.22 * t);
}

// 斑点（归一化坐标）
const SPOTS = [
  [0.41, 0.40, 0.085, 0.062],
  [0.60, 0.47, 0.062, 0.048],
  [0.47, 0.66, 0.105, 0.078],
  [0.63, 0.72, 0.045, 0.035],
];

function roundRect(x, y, r) {
  const cx = Math.min(Math.max(x, r), 1 - r);
  const cy = Math.min(Math.max(y, r), 1 - r);
  if (x < 0 || x > 1 || y < 0 || y > 1) return false;
  const dx = x - cx, dy = y - cy;
  return dx * dx + dy * dy <= r * r + 1e-9;
}

function inEllipse(x, y, ex, ey, rx, ry) {
  const dx = (x - ex) / rx, dy = (y - ey) / ry;
  return dx * dx + dy * dy <= 1;
}

function makeIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const S = 4; // 每个像素 4×4 采样，抗锯齿
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let bg = 0, egg = 0, spot = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const x = (px + (sx + 0.5) / S) / size;
          const y = (py + (sy + 0.5) / S) / size;
          if (roundRect(x, y, 0.22)) bg++;
          const t = (y - CY) / RY;
          if (Math.abs(x - CX) <= eggHalfWidth(t)) {
            egg++;
            for (const [sx2, sy2, rx, ry] of SPOTS) {
              if (inEllipse(x, y, sx2, sy2, rx, ry)) { spot++; break; }
            }
          }
        }
      }
      const n = S * S;
      const bgA = bg / n, eggA = egg / n, spotA = spot / n;
      // 背景渐变：#1b2440 → #35204f
      const t = (py + 0.5) / size;
      let r = Math.round(0x1b + (0x35 - 0x1b) * t);
      let g = Math.round(0x24 + (0x20 - 0x24) * t);
      let b = Math.round(0x40 + (0x4f - 0x40) * t);
      let a = bgA;
      if (eggA > 0) {
        // 蛋壳：#fdf3dd → #e9cfa2
        const et = (py + 0.5) / size;
        const er = Math.round(0xfd - (0xfd - 0xe9) * et);
        const eg = Math.round(0xf3 - (0xf3 - 0xcf) * et);
        const eb = Math.round(0xdd - (0xdd - 0xa2) * et);
        // 斑点：#b9863f
        const sr = 0xb9, sg = 0x86, sb = 0x3f;
        const fr = Math.round(er * (1 - spotA) + sr * spotA);
        const fg = Math.round(eg * (1 - spotA) + sg * spotA);
        const fb = Math.round(eb * (1 - spotA) + sb * spotA);
        r = Math.round(r * (1 - eggA) + fr * eggA);
        g = Math.round(g * (1 - eggA) + fg * eggA);
        b = Math.round(b * (1 - eggA) + fb * eggA);
        a = Math.max(a, eggA);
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
