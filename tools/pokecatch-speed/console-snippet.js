/* ============================================================================
 * Poke'Catch Online — 自由倍速 ×100 / ×1k / ×10k / ×100k / ×1M / 任意（免安装版）
 *
 * 用法：打开 https://pokecatch-online.app/ ，按 F12 打开控制台，粘贴本段代码回车。
 *       然后点“继续”进入游戏，右下角会多出 ×100 / ×1k / ×10k / ×100k / ×1M / ×? 几个按钮，
 *       并自动切到默认档位（×1000）。点 “×?” 可以输入任意倍数。
 *
 * 效果：战斗动画按所选倍数加速。
 * 限制：这段代码是在页面加载之后才注入的，改不了游戏已经算好的“每帧最多推进一步”
 *       令牌桶限速，所以遭遇频率不会真的跟着倍数飙上去（上限约 9.6 步/秒）。
 *       想要限速也一起放开，请用 Tampermonkey 脚本版 pokecatch-speed.user.js。
 *
 * v1.5.0 修掉的坑：游戏的速度处理器闭包捕获的是它自己那个按钮
 *       （`Ne => Ne.onclick = () => ... +Ne.dataset.speed ...`），
 *       把这个处理器复制到新按钮上，点 ×50 也只会写回 4（×3），等于没反应。
 *       这里改成：自己挂监听器，触发时临时把游戏自己的按钮的 data-speed 改成
 *       目标值再点它，让游戏自己的处理器去写 state.speed。
 * ========================================================================== */
(() => {
  'use strict';

  const TIERS = [100, 1000, 10000, 100000, 1000000];
  const DEFAULT_TIER = 1000;
  const MAX_TIER = 1000000;

  // 按钮上显示紧凑写法：×100 / ×1k / ×10k / ×100k / ×1M
  // 只有整千/整百万才用紧凑写法（999999 这种就老老实实显示原数），完整数值放在 title 里。
  function fmtSpeed(n) {
    if (n >= 1000000 && n % 1000000 === 0) return (n / 1000000) + 'M';
    if (n >= 1000 && n % 1000 === 0) return (n / 1000) + 'k';
    return String(n);
  }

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

  // 2) 把写死时长的 WAAPI 动画（横幅进场 300ms / 退场 200ms 等）也按倍数缩放。
  //    战斗里大部分延时本来就跟速度走（`sleep(base / speed())`），但横幅这类是写死的，
  //    一场战斗 4~6 个横幅就够拖上 2~3 秒 —— 那才是真正的瓶颈。
  const PACE = { 1: 1, 4: 2.5 };
  let paceCache = 1, paceAt = 0;
  function currentPace() {
    const now = performance.now();
    if (now - paceAt < 100) return paceCache;
    paceAt = now;
    let raw = activeSpeed();
    if (!raw) {
      try {
        const save = JSON.parse(localStorage.getItem('gachamon-save-v1'));
        raw = +save?.adv?.speed || 1;
      } catch { raw = 1; }
    }
    paceCache = PACE[raw] ?? Math.max(1, raw);
    return paceCache;
  }

  // 当前生效的速度：画面上带 'on' 高亮的那个按钮就是它
  function activeSpeed() {
    const on = document.querySelector('#speed-btns button.on');
    const v = on ? +on.dataset.speed : 0;
    return Number.isFinite(v) && v > 0 ? v : 0;
  }

  const origAnimate = Element.prototype.animate;
  if (!origAnimate.__pcSpeed) {
    const patched = function (keyframes, options) {
      const k = currentPace();
      if (k <= 1) return origAnimate.call(this, keyframes, options);
      if (typeof options === 'number') return origAnimate.call(this, keyframes, Math.max(0, options / k));
      if (options && options.duration) {
        const o = Object.assign({}, options);
        o.duration = Array.isArray(options.duration)
          ? options.duration.map(d => Math.max(0, d / k))
          : Math.max(0, options.duration / k);
        return origAnimate.call(this, keyframes, o);
      }
      return origAnimate.call(this, keyframes, options);
    };
    patched.__pcSpeed = true;
    Element.prototype.animate = patched;
  }

  // 3) setTimeout / setInterval 时间扭曲
  //    ⚠️ 控制台粘贴版是**页面加载之后**才注入的，而 bundle 在加载时就把原生定时器
  //    捕获绑定了（const ds = Ei.setTimeout.bind(Ei)），所以这一项对游戏**无效**。
  //    要时间扭曲请用油猴脚本版 / Chrome 扩展版（document-start 注入）。
  const TIME_WARP = 10;                 // 1 = 关闭
  if (TIME_WARP > 1) {
    const origST = window.setTimeout.bind(window);
    const origSI = window.setInterval.bind(window);
    window.setTimeout = function (fn, delay, ...args) {
      if (typeof delay === 'number' && delay > 0) delay = delay / TIME_WARP;
      return origST(fn, delay, ...args);
    };
    window.setInterval = function (fn, delay, ...args) {
      if (typeof delay === 'number' && delay > 0) delay = delay / TIME_WARP;
      return origSI(fn, delay, ...args);
    };
  }

  const host = () => document.querySelector('#speed-btns');

  // 原型按钮：优先挑一个已经绑了游戏处理器的
  function protoBtn() {
    const h = host();
    if (!h) return null;
    const b4 = h.querySelector('button[data-speed="4"]');
    const b1 = h.querySelector('button[data-speed="1"]');
    if (b4 && typeof b4.onclick === 'function') return b4;
    if (b1 && typeof b1.onclick === 'function') return b1;
    return b4 || b1;
  }

  // 借游戏自己的处理器把 state.speed 写成 n
  function applySpeed(n) {
    const proto = protoBtn();
    if (!proto || typeof proto.onclick !== 'function') return false;

    const prev = proto.dataset.speed;
    proto.dataset.speed = String(n);
    try {
      proto.click();
    } finally {
      proto.dataset.speed = prev;
    }
    const h = host();
    if (h) h.querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.speed === n));
    return true;
  }

  function ensureButtons() {
    const h = host();
    if (!h) return false;

    const proto = protoBtn();
    if (!proto) return false;

    for (const tier of TIERS) {
      let btn = h.querySelector('button[data-speed="' + tier + '"]');
      if (!btn) {
        btn = proto.cloneNode(true);
        btn.dataset.speed = String(tier);
        btn.textContent = '×' + fmtSpeed(tier);
        btn.title = tier + ' 倍速（脚本注入）';
        h.appendChild(btn);
      }
      // 绝不复用 proto.onclick（它的闭包写死了 proto 的 data-speed = 4）
      if (!btn.__pcBound) {
        btn.__pcBound = true;
        btn.addEventListener('click', () => { applySpeed(tier); });
      }
    }
    return true;
  }

  // 4) 自动点掉「点击继续」和「太棒了！」弹窗
  const AUTO_CONTINUE = true;
  if (AUTO_CONTINUE) {
    const TAP_SEL = '.rc-tap, .hx-tap, .gift-tap';
    setInterval(() => {
      document.querySelectorAll(TAP_SEL).forEach((el) => {
        if (el.offsetParent !== null) el.click();
      });
      document.querySelectorAll('#modal-root button').forEach((b) => {
        const t = (b.textContent || '').trim();
        if (t === '太棒了！' || t === '太棒了!') b.click();
      });
    }, 120);
  }

  // 3) 任意倍数：走 addEventListener，游戏重新初始化也顶不掉我们
  //
  //    ⚠️ 2 是这个游戏的保留值：状态读取里写死了 `+u.speed == 2 && (u.speed = 4)`，
  //    2 倍每次读状态都会被悄悄改回 4（= 游戏的 ×3），所以输入里要拦下来。
  const RESERVED = 2;

  function askSpeed(cur) {
    // 不用 window.prompt —— 有些浏览器直接禁用它（应用内浏览器就会报
    // “prompt() is not supported.”），Chrome 连着弹几次还会问「阻止此页面创建更多对话框」。
    // 改成页面里自己画一个小输入框：回车确定，Esc 或点外面取消。
    return new Promise((resolve) => {
      const btn = host()?.querySelector('button[data-custom]');
      if (!btn) return resolve(null);

      const r = btn.getBoundingClientRect();
      const panel = document.createElement('div');
      panel.id = 'pc-speed-panel';
      panel.style.cssText =
        'position:fixed;z-index:2147483647;display:flex;gap:8px;align-items:center;' +
        'left:' + Math.round(r.left) + 'px;top:' + Math.round(Math.max(8, r.top - 44)) + 'px;' +
        'padding:8px 10px;background:#151a2b;border:1px solid #3a4468;border-radius:9px;' +
        'box-shadow:0 8px 24px rgba(0,0,0,.5);color:#e8ecff;font:12px/1.4 system-ui,sans-serif;';

      const input = document.createElement('input');
      input.type = 'number';
      input.min = '1';
      input.max = String(MAX_TIER);
      input.step = '1';
      input.value = String(cur);
      input.style.cssText =
        'width:68px;background:#0e1220;color:#e8ecff;border:1px solid #3a4468;border-radius:6px;padding:4px 7px;font:inherit;';

      const ok = document.createElement('button');
      ok.type = 'button';
      ok.textContent = '确定';
      ok.style.cssText =
        'background:#ffd23a;color:#241a00;border:0;border-radius:6px;padding:5px 12px;cursor:pointer;font:inherit;font-weight:600;';

      const err = document.createElement('span');
      err.style.cssText = 'color:#ff9a9a;font-size:11px;max-width:200px;';

      panel.append(input, ok, err);
      document.body.appendChild(panel);

      let closed = false;
      const close = (v) => {
        if (closed) return;
        closed = true;
        document.removeEventListener('mousedown', onAway, true);
        panel.remove();
        resolve(v);
      };
      const onAway = (e) => { if (!panel.contains(e.target)) close(null); };

      ok.addEventListener('click', () => {
        const raw = input.value.trim();
        const n = Math.floor(Number(raw));
        if (!raw || !Number.isFinite(n)) { err.textContent = '请填数字'; return; }
        if (n < 1) { err.textContent = '至少 1 倍'; return; }
        if (n === RESERVED) { err.textContent = '2 是游戏保留值，会变回 ×3'; input.value = '3'; return; }
        close(Math.min(n, MAX_TIER));
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); ok.click(); }
        else if (e.key === 'Escape') { e.preventDefault(); close(null); }
        e.stopPropagation();
      });
      panel.addEventListener('keydown', (e) => e.stopPropagation());
      panel.addEventListener('mousedown', (e) => e.stopPropagation());
      panel.addEventListener('click', (e) => e.stopPropagation());

      setTimeout(() => document.addEventListener('mousedown', onAway, true), 0);
      input.focus();
      input.select();
    });
  }

  function setCustom(n) {
    const btn = host()?.querySelector('button[data-custom]');
    if (btn) {
      btn.dataset.speed = String(n);
      btn.textContent = '×' + fmtSpeed(n);
      btn.title = n + ' 倍速（自定义）· 点击可改';
    }
    applySpeed(n);
  }

  function ensureCustomButton() {
    const h = host();
    if (!h) return false;
    const proto = protoBtn();
    if (!proto) return false;

    let btn = h.querySelector('button[data-custom]');
    if (!btn) {
      btn = proto.cloneNode(true);
      btn.dataset.custom = '1';
      btn.dataset.speed = '0';       // 不会误触游戏自己的速度写入
      btn.textContent = '×?';
      btn.title = '点击输入任意倍数（1 - ' + MAX_TIER + '）';
      h.appendChild(btn);
      btn.addEventListener('click', () => {
        askSpeed(activeSpeed() || DEFAULT_TIER).then((n) => {
          if (n == null) return;
          setCustom(n);
        });
      });
    }
    return true;
  }

  let activated = false;
  setInterval(() => {
    if (!ensureButtons()) return;
    ensureCustomButton();
    if (activated) return;
    if (applySpeed(DEFAULT_TIER)) activated = true;  // 只自动切一次，之后各档随便点
  }, 250);

  console.log('[Poke\'Catch] 已注入 ×100 / ×1k / ×10k / ×100k / ×1M / ×?，进入冒险画面后会自动启用 ×' + DEFAULT_TIER + '。');
})();
