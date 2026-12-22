// ==UserScript==
// @name         Poke'Catch Online — 蛋 10000 倍速孵化 + 自动孵化
// @namespace    https://github.com/Ostkakah/hb-Poke-tool
// @version      1.2.0
// @description  把孕育屋的孵化时间与下蛋冷却加速 10000 倍（4 小时 → 约 1.4 秒），并自动点掉已就绪的蛋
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
 *   是否可孵化：  now >= egg.hatchAt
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

  // 加速倍数。10000 倍 = 原 240 分钟 ÷ 10000 = 0.024 分钟 ≈ 1.44 秒。
  const HATCH_SPEED = 10000;  // 孵化时间
  const EGG_SPEED = 10000;    // 下蛋冷却（想保持原样就填 1；想让下蛋不那么频繁就填 1000）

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

  /* ---------- 自动孵化：点掉已就绪的蛋 ---------- */
  //
  // 孕育屋（pension）的蛋是这样渲染的：
  //
  //   <button class="pen-egg ready" data-egg="{uid}">…</button>   ← 已就绪，可点
  //   <button class="pen-egg "      data-egg="{uid}" disabled>…</button>  ← 没到时间
  //
  // 点了「已就绪」的蛋 = 孵化（游戏内部函数 si(uid)：生成宝可梦、蛋从列表移除、
  // 统计 hatched++），然后弹一张图鉴卡让你点「太棒了！」。
  //
  // ⚠️ **只点蛋，不碰「Récupérer」**：
  //   孕育屋里的住户（拿来配种的那几只）旁边有一个「Récupérer」按钮 ——
  //   点了会把它们从孕育屋收回电脑，等于拆了你的配种队伍。
  //   下面的选择器只匹配 .pen-egg.ready，不会碰到它。
  const AUTO_HATCH = true;
  const AUTO_HATCH_MS = 150;

  if (AUTO_HATCH) {
    setInterval(() => {
      try {
        document.querySelectorAll('#pen-eggs .pen-egg.ready').forEach((b) => {
          if (!b.disabled) b.click();
        });
      } catch (e) {
        // 忽略
      }
    }, AUTO_HATCH_MS);
  }
})();
