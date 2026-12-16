/* ============================================================================
 * Poke'Catch Online — 自由倍速 ×100 / ×1000 / ×10000 / 任意（免安装版）
 *
 * 用法：打开 https://pokecatch-online.app/ ，按 F12 打开控制台，粘贴本段代码回车。
 *       然后点“继续”进入游戏，右下角会多出 ×100 / ×1000 / ×10000 / ×? 四个按钮，
 *       并自动切到默认档位（×10000）。点 “×?” 可以输入任意倍数。
 *
 * 效果：战斗动画按所选倍数加速。
 * 限制：这段代码是在页面加载之后才注入的，改不了游戏已经算好的“每帧最多推进一步”
 *       令牌桶限速，所以遭遇频率不会真的跟着倍数飙上去。
 *       想要限速也一起放开，请用 Tampermonkey 脚本版 pokecatch-speed.user.js。
 * ========================================================================== */
(() => {
  'use strict';

  const TIERS = [100, 1000, 10000];
  const DEFAULT_TIER = 10000;
  const MAX_TIER = 100000;

  // 1) 让 SPEEDS.includes(任意正整数) 返回 true —— 倍数可自由指定
  const origIncludes = Array.prototype.includes;
  if (!origIncludes.__pcSpeed) {
    const patched = function (value, ...rest) {
      if (typeof value === 'number' && value >= 1 &&
          this && this.length === 2 && this[0] === 1 && this[1] === 4) {
        return true;
      }
      return origIncludes.call(this, value, ...rest);
    };
    patched.__pcSpeed = true;
    Array.prototype.includes = patched;
  }

  // 2) 注入档位按钮
  //    注意：游戏的速度处理器闭包捕获了它自己那个按钮
  //    （`Ne => Ne.onclick = () => ... +Ne.dataset.speed ...`），
  //    直接复制处理器会永远写回 4 —— 所以要尽早注入，让游戏初始化时自己绑。
  function swapHandler(proto, tier) {
    return function () {
      const old = proto.dataset.speed;
      proto.dataset.speed = String(tier);
      try { proto.click(); } finally {
        proto.dataset.speed = old;
        proto.classList.remove('on');
      }
    };
  }

  function ensureButtons() {
    const host = document.querySelector('#speed-btns');
    if (!host) return false;

    const proto = host.querySelector('button[data-speed="4"]') ||
                  host.querySelector('button[data-speed="1"]');
    if (!proto) return false;

    for (const tier of TIERS) {
      let btn = host.querySelector('button[data-speed="' + tier + '"]');
      if (!btn) {
        btn = proto.cloneNode(true);
        btn.dataset.speed = String(tier);
        btn.textContent = '×' + tier;
        btn.title = tier + ' 倍速（脚本注入）';
        host.appendChild(btn);
        btn.onclick = proto.onclick;   // 早期注入时这里是 null，游戏稍后会自己绑正确的
      }
      if (typeof btn.onclick !== 'function' && typeof proto.onclick === 'function') {
        btn.onclick = swapHandler(proto, tier);
      }
    }
    return true;
  }

  // 3) 任意倍数：走 addEventListener，游戏重新初始化也顶不掉我们
  function applyCustom(n) {
    const host = document.querySelector('#speed-btns');
    const proto = host?.querySelector('button[data-speed="4"]');
    if (!proto || typeof proto.onclick !== 'function') return;

    // 先把自定义按钮的档位改好：游戏随后的重绘会把它标成 “on”
    const btn = host.querySelector('button[data-custom]');
    if (btn) {
      btn.dataset.speed = String(n);
      btn.textContent = '×' + n;
      btn.title = n + ' 倍速（自定义）· 点击可改';
    }

    const old = proto.dataset.speed;
    proto.dataset.speed = String(n);
    try { proto.click(); } finally {
      proto.dataset.speed = old;
      proto.classList.remove('on');
    }
  }

  function ensureCustomButton() {
    const host = document.querySelector('#speed-btns');
    if (!host) return false;
    const proto = host.querySelector('button[data-speed="4"]');
    if (!proto || typeof proto.onclick !== 'function') return false;

    let btn = host.querySelector('button[data-custom]');
    if (!btn) {
      btn = proto.cloneNode(true);
      btn.dataset.custom = '1';
      btn.dataset.speed = '0';       // 不会误触游戏自己的速度写入
      btn.textContent = '×?';
      btn.title = '点击输入任意倍数（1 - ' + MAX_TIER + '）';
      host.appendChild(btn);
      btn.addEventListener('click', () => {
        const cur = +(btn.dataset.speed || 0) || DEFAULT_TIER;
        const ans = window.prompt('速度倍数（1 - ' + MAX_TIER + '）', String(cur));
        if (ans == null) return;
        const n = Math.floor(Number(ans));
        if (!Number.isFinite(n) || n < 1) return;
        applyCustom(Math.min(n, MAX_TIER));
      });
    }
    return true;
  }

  let activated = false;
  setInterval(() => {
    if (!ensureButtons()) return;
    ensureCustomButton();
    if (activated) return;
    const btn = document.querySelector('#speed-btns button[data-speed="' + DEFAULT_TIER + '"]');
    if (!btn || typeof btn.onclick !== 'function') return;
    btn.click();       // 游戏自己的处理器会写 state.speed 并存档
    activated = true;  // 只自动切一次，之后各档随便点
  }, 250);

  console.log('[Poke\'Catch] 已注入 ×100 / ×1000 / ×10000 / ×?，进入冒险画面后会自动启用 ×' + DEFAULT_TIER + '。');
})();
