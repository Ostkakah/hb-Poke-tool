/*
 * 从 pokecatch-underground.user.js 生成 Chrome 扩展用的 under.js
 *
 *   node tools/pokecatch-underground/extension/build.mjs
 *
 * 单一真相源是 pokecatch-underground.user.js；扩展只是把它去掉油猴头、加上防重复
 * 执行的守卫之后，另存一份到 extension/under.js。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const srcPath = join(here, '..', 'pokecatch-underground.user.js');
const outPath = join(here, 'under.js');

const src = readFileSync(srcPath, 'utf8');

// 去掉 ====UserScript==== 头（包含 ====）和它后面那行注释块
const body = src.replace(/^\/\/ ==UserScript==[\s\S]*?\/\/ ==\/UserScript==\s*/, '');

// 顺便把版本号同步进扩展的 manifest
const ver = (src.match(/@version\s+([\d.]+)/) || [])[1] || '0.0.0';
const manPath = join(here, 'manifest.json');
const man = JSON.parse(readFileSync(manPath, 'utf8'));
if (man.version !== ver) {
  man.version = ver;
  writeFileSync(manPath, JSON.stringify(man, null, 2) + '\n');
}

const guard = `/* 由 build.mjs 从 pokecatch-underground.user.js 自动生成，请不要手改。
 * 源文件：tools/pokecatch-underground/pokecatch-underground.user.js  (v${ver})
 */
if (!window.__PC_UNDER_INSTALLED__) {
  window.__PC_UNDER_INSTALLED__ = true;
`;

const out = guard + body.trimEnd() + '\n}\n';
writeFileSync(outPath, out);
console.log('wrote', outPath, `(${out.length} bytes, v${ver})`);
