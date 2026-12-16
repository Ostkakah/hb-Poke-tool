// ==UserScript==
// @name         Poke'Catch Online — 100x 速度
// @namespace    https://github.com/Ostkakah/hb-Poke-tool
// @version      1.2.0
// @description  把 Poke'Catch 的速度上限从 ×3 提到 ×100（战斗动画与探索节奏同步加速）
// @author       Ostkakah
// @homepageURL  https://github.com/Ostkakah/hb-Poke-tool
// @supportURL   https://github.com/Ostkakah/hb-Poke-tool/issues
// @downloadURL  https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-speed/pokecatch-speed100.user.js
// @updateURL    https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-speed/pokecatch-speed100.user.js
// @match        https://pokecatch-online.app/*
// @match        https://*.pokecatch-online.app/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

/*
 * 原理（来自 app.c76e4027d8.js 的反查）：
 *
 *   CONFIG.SPEEDS     = [1, 4]        // 允许的速度
 *   CONFIG.SPEED_PACE = {4: 2.5}      // 速度 4 → 实际节奏 2.5（所以按钮显示 ×3）
 *
 *   function kr(state){               // = Adventure.speed()
 *     const v = +state?.speed || 1;
 *     return SPEED_PACE[Sr || SPEEDS.includes(v) ? max(1,v)
 *                                              : max(1,...SPEEDS.filter(w=>w<=v))] ?? ...;
 *   }
 *
 *   kr() 就是动画节奏系数：战斗动画的每个延时都除以它（`T(s) => G(s / speed())`），
 *   探索循环的等待也除以它（`await ke(STEP_MS * .5 / speed())`），
 *   游戏时钟也按它推进（`r.addTime(dt * speed())`）。
 *
 *   生产环境下 CONFIG 被 Object.freeze 深度冻结，kr() 又会把不在 SPEEDS 里的速度
 *   夹到最大的合法值 —— 所以 speed=20 会被夹成 4（节奏 2.5）。
 *
 * 这个脚本做三件事：
 *   1) 让 SPEEDS.includes(20) 返回 true  → kr() 直接返回 20，整套动画变 20 倍；
 *      同时游戏自己的速度按钮处理器也会接受 20。
 *   2) 让 MAX(SPEEDS.map(pace)) 变成 20  → 放宽游戏自带的“每帧最多推进一步”的令牌桶
 *      限速（Jo = 1.25 * max(pace) / (STEP_MS/2)），否则探索节奏会被卡在约 9.6 步/秒。
 *   3) 注入一个 ×20 按钮。注意：游戏的速度处理器闭包捕获了它自己那个按钮
 *      （`Ne => Ne.onclick = () => ... +Ne.dataset.speed ...`），所以**不能**直接复制
 *      处理器——那会永远写回 4。正确做法是尽早注入按钮，让游戏初始化时自己给每个
 *      按钮绑定处理器（这样闭包里的 Ne 就是我们的 ×20 按钮）；万一来晚了没绑上，
 *      再退回“临时改写 data-speed 再点击”的兜底方案。
 *
 * 全程没有改动任何原生函数（Date / performance.now / setTimeout / requestAnimationFrame
 * 都原样），所以游戏内建的防篡改自检不会记录到任何痕迹。
 */

(() => {
  'use strict';

  const TARGET = 100; // 速度上限（×100）。改成别的数字即可换档位。

  /* ---------- 1. 放开 “speed 必须属于 SPEEDS” 的限制 ---------- */
  const origIncludes = Array.prototype.includes;
  if (!origIncludes.__pc20) {
    const patched = function (value, ...rest) {
      // CONFIG.SPEEDS 就是 [1, 4] 这个形状
      if (value === TARGET && this && this.length === 2 && this[0] === 1 && this[1] === 4) {
        return true;
      }
      return origIncludes.call(this, value, ...rest);
    };
    patched.__pc20 = true;
    Array.prototype.includes = patched;
  }

  /* ---------- 2. 同步抬高令牌桶的速率上限 ---------- */
  // 必须在游戏 bundle 执行之前生效（bundle 求值时就会算出 Jo）。
  const origMap = Array.prototype.map;
  if (!origMap.__pc20) {
    const patched = function (cb, thisArg) {
      const res = origMap.call(this, cb, thisArg);
      // SPEEDS.map(pace) => [1, 2.5]，只有这个形状才放行，误伤概率极低
      if (
        res.length === 2 && res[0] === 1 && res[1] === 2.5 &&
        this.length === 2 && this[0] === 1 && this[1] === 4
      ) {
        return res.concat(TARGET);
      }
      return res;
    };
    patched.__pc20 = true;
    Array.prototype.map = patched;
  }

  /* ---------- 3. 注入 ×20 按钮 ---------- */
  const host = () => document.querySelector('#speed-btns');

  // 兜底处理器：把原型按钮临时改成 20 再点，让游戏自己的处理器写入 speed=20
  function swapHandler(proto) {
    return function () {
      const old = proto.dataset.speed;
      proto.dataset.speed = String(TARGET);
      try {
        proto.click();
      } finally {
        proto.dataset.speed = old;
        proto.classList.remove('on'); // 清掉点击瞬间被误标的高亮
      }
    };
  }

  function ensureButton() {
    const h = host();
    if (!h) return false;

    let btn = h.querySelector('button[data-speed="' + TARGET + '"]');
    if (!btn) {
      const proto = h.querySelector('button[data-speed="4"]') ||
                    h.querySelector('button[data-speed="1"]');
      if (!proto) return false;

      btn = proto.cloneNode(true);
      btn.dataset.speed = String(TARGET);
      btn.textContent = '×' + TARGET;
      btn.title = TARGET + ' 倍速（脚本注入）';
      h.appendChild(btn);

      // 早期注入时 proto 还没处理器，这里复制到的会是 null；
      // 之后游戏初始化会给 #speed-btns 里的每个按钮各绑一个（闭包 Ne 就是本按钮）✔
      btn.onclick = proto.onclick;
    }

    // 只有在真的没有处理器时，才用兜底方案（绝不覆盖游戏自己绑的处理器）
    if (typeof btn.onclick !== 'function') {
      const proto = h.querySelector('button[data-speed="4"]');
      if (proto && typeof proto.onclick === 'function') btn.onclick = swapHandler(proto);
    }
    return true;
  }

  // 只自动切一次：之后用户可以自由点 ×1 / ×3 / ×20，脚本不会跟他抢。
  let activated = false;
  function install() {
    if (!ensureButton()) return;
    if (activated) return;
    const btn = host()?.querySelector('button[data-speed="' + TARGET + '"]');
    if (!btn || typeof btn.onclick !== 'function') return;
    btn.click(); // 游戏自己的处理器会写 state.speed=20 并存档
    activated = true;
  }

  // 冒险画面会重绘，#speed-btns 的内容可能被重建，所以持续检查
  const iv = setInterval(install, 250);
  const mo = new MutationObserver(() => { ensureButton(); });
  mo.observe(document.documentElement, { childList: true, subtree: true });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install, { once: true });
  } else {
    install();
  }
})();
