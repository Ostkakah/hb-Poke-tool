/* ============================================================================
 * Poke'Catch Online — 100 倍速（免安装版）
 *
 * 用法：打开 https://pokecatch-online.app/ ，按 F12 打开控制台，粘贴本段代码回车。
 *       然后点“继续”进入游戏，右下角会多出 “×100” 并自动切到 100 倍速。
 *
 * 效果：战斗动画 100 倍速。
 * 限制：这段代码是在页面加载之后才注入的，改不了游戏已经算好的“每帧最多推进一步”
 *       令牌桶限速，所以遭遇频率不会真的到 100 倍。
 *       想要连限速一起放开，请用 Tampermonkey 脚本版 pokecatch-speed20.user.js。
 * ========================================================================== */
(() => {
  'use strict';

  const TARGET = 100; // 速度上限（×100），改成别的数字即可换档位

  // 1) 让 SPEEDS.includes(20) 返回 true —— 解锁 20 倍节奏，并让游戏自己的按钮接受 20
  const origIncludes = Array.prototype.includes;
  if (!origIncludes.__pc20) {
    const patched = function (value, ...rest) {
      if (value === TARGET && this && this.length === 2 && this[0] === 1 && this[1] === 4) {
        return true;
      }
      return origIncludes.call(this, value, ...rest);
    };
    patched.__pc20 = true;
    Array.prototype.includes = patched;
  }

  // 2) 注入 ×20 按钮
  //    注意：游戏的速度处理器闭包捕获了它自己那个按钮
  //    （`Ne => Ne.onclick = () => ... +Ne.dataset.speed ...`），
  //    直接复制处理器会永远写回 4 —— 所以要尽早注入，让游戏初始化时自己绑。
  function swapHandler(proto) {
    return function () {
      const old = proto.dataset.speed;
      proto.dataset.speed = String(TARGET);
      try { proto.click(); } finally {
        proto.dataset.speed = old;
        proto.classList.remove('on');
      }
    };
  }

  function ensure() {
    const host = document.querySelector('#speed-btns');
    if (!host) return false;

    let btn = host.querySelector('button[data-speed="' + TARGET + '"]');
    if (!btn) {
      const proto = host.querySelector('button[data-speed="4"]') ||
                    host.querySelector('button[data-speed="1"]');
      if (!proto) return false;
      btn = proto.cloneNode(true);
      btn.dataset.speed = String(TARGET);
      btn.textContent = '×' + TARGET;
      btn.title = TARGET + ' 倍速（脚本注入）';
      host.appendChild(btn);
      btn.onclick = proto.onclick;   // 早期注入时这里是 null，游戏稍后会自己绑正确的
    }
    if (typeof btn.onclick !== 'function') {
      const proto = host.querySelector('button[data-speed="4"]');
      if (proto && typeof proto.onclick === 'function') btn.onclick = swapHandler(proto);
    }
    return true;
  }

  let activated = false;
  setInterval(() => {
    if (!ensure() || activated) return;
    const btn = document.querySelector('#speed-btns button[data-speed="' + TARGET + '"]');
    if (!btn || typeof btn.onclick !== 'function') return;
    btn.click();       // 游戏自己的处理器会写 state.speed = 20 并存档
    activated = true;  // 只自动切一次，之后 ×1 / ×3 / ×20 随便点
  }, 250);

  console.log('[Poke\'Catch] ×20 已注入，进入冒险画面后会自动启用。');
})();
