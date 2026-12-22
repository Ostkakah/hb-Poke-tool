// ==UserScript==
// @name         Poke'Catch Online — 蛋 100000 倍速孵化 + 自动孵化
// @namespace    https://github.com/Ostkakah/hb-Poke-tool
// @version      1.5.0
// @description  把孕育屋的孵化时间与下蛋冷却加速 100000 倍（4 小时 → 约 0.14 秒），并自动点掉已就绪的蛋
// @author       Ostkakah
// @homepageURL  https://github.com/Ostkakah/hb-Poke-tool
// @supportURL   https://github.com/Ostkakah/hb-Poke-tool/issues
// @downloadURL  https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-egg-fast/pokecatch-egg-fast.user.js
// @updateURL    https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-egg-fast/pokecatch-egg-fast.user.js
// @match        https://pokecatch-online.app/*
// @match        https://*.pokecatch-online.app/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

/*
 * 原理（来自 app.2c1dc664ea.js 的反查）：
 *
 *   CONFIG.PENSION.HATCH_MIN = 240          // 孵化时间：240 分钟 = 4 小时
 *   CONFIG.PENSION.EGG_MIN   = 240          // 下蛋冷却：240 分钟 = 4 小时
 *
 *   下蛋：  { laidAt: now, hatchAt: now + HATCH_MIN * 60_000 }
 *   是否可孵化：  a.Game.eggReady(egg, now)  →  now >= egg.hatchAt
 *   下蛋冷却：  ws = () => 有可下蛋的家长 ? EGG_MIN * 60_000 : 0
 *
 *   载入时的状态迁移（每次加载都会跑，没有版本门槛）：
 *     for (const egg of g.pension?.eggs || [])
 *       if (egg.laidAt != null)
 *         egg.hatchAt = Math.min(egg.hatchAt, egg.laidAt + PENSION.HATCH_MIN * 60_000)
 *
 *   也就是说：**孵化时刻永远等于 laidAt + HATCH_MIN**。
 *   把 HATCH_MIN 调小，之前下的蛋在下次加载时也会被拉回（甚至立刻变成可孵化状态）。
 *   EGG_MIN 则是下蛋冷却；不动它的话，蛋是孵得快了，但下一个蛋还得再等 4 小时。
 *
 * 障碍：CONFIG 在启动时被深度冻结
 *     const qa = ["CONFIG", "TYPES", ...];
 *     function zt() {
 *       if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;   // 本地不封
 *       const D = xe => { if (xe && typeof xe == "object" && !Object.isFrozen(xe)) {
 *                            Object.freeze(xe); for (const Le of Object.values(xe)) D(Le); } };
 *       for (const ve of qa) D(a[ve]);
 *       ...
 *     }
 *
 * 对策：抢在冻结之前改。包一层 Object.freeze —— 它被调用到 CONFIG 时，
 *       顺手把 PENSION 里的 HATCH_MIN / EGG_MIN 除以加速倍数，再交还原函数冻结。
 *       （写入发生在冻结之前，所以冻结不会把它们改回去；
 *         CONFIG.PENSION 被递归冻结时值已经改好了。）
 *       这里除的是「游戏当前的值」而不是写死 240，游戏哪天改了基准也照样对得上。
 *
 * 必须在 document-start 运行：封禁函数 zt() 是在 bundle 脚本执行时同步调用的
 *       （IIFE 末尾的 Xa() 里，Xa() 是 async，await 之前的部分同步执行），
 *       页面加载完再注入就来不及了 —— 所以本工具只提供油猴脚本版与扩展版。
 *
 * 没有改动任何原生计时函数（Date / performance.now / setTimeout / requestAnimationFrame
 * 都原样），也没有碰存档里的任何数据：只是让游戏自己按更短的时间算孵化。
 */

(() => {
  'use strict';

  // 加速倍数。100000 倍 = 原 240 分钟 ÷ 100000 = 0.0024 分钟 ≈ 0.144 秒。
  const HATCH_SPEED = 100000;  // 孵化时间
  const EGG_SPEED = 100000;    // 下蛋冷却（想保持原样就填 1；想慢一点就填 1000）

  const done = new WeakSet();
  const origFreeze = Object.freeze;
  if (!origFreeze.__pcEggFast) {
    const patched = function (obj) {
      try {
        // CONFIG 是唯一带 PENSION.HATCH_MIN 形状的对象
        const pen = obj && typeof obj === 'object' ? obj.PENSION : null;
        if (pen && typeof pen === 'object' && !done.has(pen)) {
          done.add(pen);
          if (typeof pen.HATCH_MIN === 'number') pen.HATCH_MIN = pen.HATCH_MIN / HATCH_SPEED;
          if (typeof pen.EGG_MIN === 'number') pen.EGG_MIN = pen.EGG_MIN / EGG_SPEED;
        }
      } catch (e) {
        // 忽略：识别不到就按原样冻结
      }
      return origFreeze.call(Object, obj);
    };
    patched.__pcEggFast = true;
    Object.freeze = patched;
  }

  /* ---------- 自动孵化 ---------- */
  //
  // 孕育屋（pension）的孵化器是这样工作的：
  //
  //   1) 界面重绘时（Ue()），每个蛋渲染成
  //        <button class="pen-egg ready" data-egg="{uid}">…</button>   ← 已就绪
  //        <button class="pen-egg "      data-egg="{uid}" disabled>…</button>  ← 没到时间
  //      并且**只给 .ready 的蛋**绑上 onclick：
  //        za.querySelectorAll(".pen-egg.ready").forEach(et => et.onclick = () => Te(et))
  //
  //   2) Te() 先问服务器：E.openEgg(uid) —— 服务器确认这蛋能孵了，才继续
  //      E.hatchEgg(uid)（客户端生成宝可梦、蛋出列表、stats.hatched++）。
  //      服务器说还早的话会弹「Encore un instant : réessaie dans quelques minutes.」
  //
  //   3) 界面重绘的节奏是 5 秒（app 框架 er(I, 5e3) → pensionTick() → 屏幕 tick() → Ue()），
  //      所以即使 HATCH_MIN 调到 0.14 秒，也要等下一次重绘，蛋才会被标成 ready、
  //      才会绑上 onclick。**这是这个机制的下限**：5 秒（装了加速脚本的 TIME_WARP ×10
  //      的话，那个 5 秒定时器会缩到 0.5 秒）。
  //
  // 所以这个脚本只做一件事：看到 ready 的蛋就点掉。
  //
  // ⚠️ **只点蛋，不碰「Récupérer」**：
  //   孕育屋里的住户（拿来配种的那几只）旁边有个「Récupérer」按钮 ——
  //   点了会把它们从孕育屋收回电脑，等于拆了你的配种队伍。
  //   下面的选择器只匹配 .pen-egg，不会碰到它。
  const AUTO_HATCH = true;
  const AUTO_HATCH_MS = 60;
  const RE_CLICK_MS = 1200;   // 同一颗蛋的最小重试间隔（服务器还没同步时会回错误提示）

  const lastClick = new Map();

  function autoHatch() {
    const now = Date.now();
    document.querySelectorAll('#pen-eggs .pen-egg.ready').forEach((b) => {
      const uid = b.dataset.egg;
      const last = lastClick.get(uid) || 0;
      if (b.disabled || now - last < RE_CLICK_MS) return;
      lastClick.set(uid, now);
      b.click();
      hatchCount++;
      updateBadge();
    });
  }

  if (AUTO_HATCH) {
    setInterval(() => {
      try {
        autoHatch();
      } catch (e) {
        // 忽略
      }
    }, AUTO_HATCH_MS);
  }

  /* ---------- 版本徽章 ---------- */
  //
  // 扩展和油猴都要手动更新/重新加载，光看「有没有变快」根本分不清
  // 是「没生效」还是「跑的是旧版」。这个角标直接告诉你**这个页面实际跑的是哪一版**，
  // 顺便告诉你自动孵化点了多少下 —— 一眼就能看出它在不在干活。
  const TOOL_LABEL = '蛋加速';
  const TOOL_VERSION = '1.5.0';

  let hatchCount = 0;

  function showBadge() {
    try {
      const reg = (window.__PC_TOOLS__ = window.__PC_TOOLS__ || {});
      reg[TOOL_LABEL] = 'v' + TOOL_VERSION + (hatchCount ? ' · 自动点' + hatchCount : '');
      let el = document.getElementById('pc-tools-badge');
      if (!el) {
        el = document.createElement('div');
        el.id = 'pc-tools-badge';
        el.style.cssText = [
          'position:fixed', 'left:6px', 'bottom:6px', 'z-index:2147483000',
          'font:11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace',
          'color:#9fe8ff', 'background:rgba(8,12,22,.72)',
          'border:1px solid rgba(150,230,255,.22)', 'border-radius:6px',
          'padding:3px 7px', 'cursor:pointer', 'opacity:.5',
          'white-space:pre', 'user-select:none',
        ].join(';');
        el.title = '点击隐藏；这是当前页面实际加载的脚本版本';
        el.addEventListener('click', () => el.remove());
        (document.body || document.documentElement).appendChild(el);
      }
      el.textContent = Object.keys(reg).sort().map((k) => k + ' ' + reg[k]).join('\n');
    } catch (e) {
      // 忽略
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', showBadge, { once: true });
  } else {
    showBadge();
  }

  // 自动孵化点了蛋之后刷新角标上的计数
  function updateBadge() {
    showBadge();
  }

})();
