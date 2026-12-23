// ==UserScript==
// @name         Poke'Catch Online — 自由倍速 ×100 / ×1k / ×10k / ×100k / ×1M / 任意 + 地下通道 1w 倍
// @namespace    https://github.com/Ostkakah/hb-Poke-tool
// @version      1.12.0
// @description  把 Poke'Catch 的速度上限从 ×3 提到 ×1000000（1 – 1000000 倍任意可调），另加全局时间扭曲、自动继续与地下通道 1w 倍加速（交互挖掘 + 派遣队伍）
// @author       Ostkakah
// @homepageURL  https://github.com/Ostkakah/hb-Poke-tool
// @supportURL   https://github.com/Ostkakah/hb-Poke-tool/issues
// @downloadURL  https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-speed/pokecatch-speed.user.js
// @updateURL    https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-speed/pokecatch-speed.user.js
// @match        https://pokecatch-online.app/*
// @match        https://*.pokecatch-online.app/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

/*
 * 原理（来自 app.2c1dc664ea.js 的反查，2026-12）：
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
 *   夹到最大的合法值 —— 所以 speed=100 也会被夹成 4（节奏 2.5）。
 *
 * 这个脚本做三件事：
 *   1) 让 SPEEDS.includes(任意正整数) 返回 true → kr() 直接返回该值，整套动画按此加速；
 *      同时游戏自己的速度按钮处理器也会接受这个值。
 *   2) 让 MAX(SPEEDS.map(pace)) 变成最高预设档 → 放宽游戏自带的“每帧最多推进一步”的
 *      令牌桶限速（Jo = 1.25 * max(pace) / (STEP_MS/2)），否则探索节奏会被卡在约 9.6 步/秒。
 *   3) 注入档位按钮。
 *
 * ── v1.6.0：速度范围收到 1 – 100 倍 ────────────────────────────────────────
 *
 *   预设档位改成 ×10 / ×25 / ×50 / ×100，自定义倍数（点 ×?）的上限也从 100000
 *   收到 100。整个区间 1 – 100 都能调。
 *   令牌桶的上限跟着预设档走：max(pace) = 100 → 约 385 步/秒，
 *   而 100 倍速下探索循环本身只需要约 154 步/秒 → 仍然不是瓶颈。
 *
 * ── v1.7.0：上限放到 1 000 000 倍 ───────────────────────────────────────────
 *
 *   预设档位改成 ×100 / ×1k / ×10k / ×100k / ×1M，自定义倍数 1 – 1000000 随便填。
 *   按钮上用紧凑写法（×1k / ×1M），完整数值放在 title 里。
 *   令牌桶：max(pace) = 1e6 → 约 384 万步/秒，永远不会是瓶颈；
 *   真正到顶的是浏览器定时器精度（setTimeout 的最小间隔 ~1ms，
 *   嵌套 5 层后 ~4ms），所以 1M 和 100k 的**探索节奏**几乎一样，
 *   但**动画时长**仍然按倍数线性缩放（300ms ÷ 1e6 = 0.0003ms，等于瞬闪）。
 *
 * ── v1.5.0 修掉的坑（v1.4.0 在线上「没有生效」的真凶）────────────────────────
 *
 *   游戏的按钮处理器是这么写的：
 *
 *     i("#speed-btns button").forEach(Ne => Ne.onclick = () => {
 *       na.SPEEDS.includes(+Ne.dataset.speed) && (r.state.speed = +Ne.dataset.speed, Be.save(), wa())
 *     })
 *
 *   闭包里的 `Ne` 是**它自己那个按钮**。所以 `newBtn.onclick = proto.onclick` 这种
 *   「复制处理器」的做法是错的：复制过去以后，无论点哪个档位，写回的都是
 *   proto 自己的 data-speed（= 4，也就是 ×3），看起来就是「点了没反应」。
 *
 *   v1.4.0 里有一行 `btn.onclick = proto.onclick;`，导致后面那句兜底
 *   （`if (typeof btn.onclick !== 'function') btn.onclick = swapHandler(...)`）
 *   永远走不到 —— 兜底逻辑是死代码。
 *
 *   而「让游戏自己给新按钮绑处理器」这条路只有在**注入早于游戏初始化**时才成立：
 *   游戏初始化时会把 #speed-btns 里现有的每个按钮各绑一个（闭包 Ne 就是本按钮，
 *   这样反而是对的）。但这是一场竞速：
 *     · bundle 未命中缓存 → 加载慢 → 我们 250ms 轮询时游戏还没初始化 → 绑定正确 ✅
 *     · bundle 命中缓存 → 加载很快 → 游戏先初始化并绑定 → 我们再注入时只能复制
 *       一个「写死 4」的处理器 → 点 ×50 也只写回 4 → 脚本看起来完全没生效 ❌
 *   玩家平时都是命中缓存的，所以 v1.4.0 基本必然踩中这个分支。
 *
 *   v1.5.0 的做法：不再复制任何处理器。自己挂一个监听器，触发时把**游戏自己的
 *   那个按钮**的 data-speed 临时改成目标值再点它，让游戏自己的处理器去写 state.speed。
 *   这样不管注入早晚都成立（游戏晚绑 → 我们点它；游戏早绑 → 我们直接调它）。
 *
 * 全程没有改动 Date / performance.now / requestAnimationFrame（都原样），
 * 所以游戏内建的防篡改自检不会记录到任何痕迹。
 * v1.8.0 起会改 setTimeout / setInterval（时间扭曲，见下面 TIME_WARP 的说明）。
 */

(() => {
  'use strict';

  const TIERS = [100, 1000, 10000, 100000, 1000000];  // 预设档位（按钮）
  const DEFAULT_TIER = 1000;            // 默认启用的档位
  const MAX_TIER = 1000000;             // 自定义倍数的上限（1 – 1000000）

  // 按钮上显示紧凑写法：×100 / ×1k / ×10k / ×100k / ×1M
  // 只有整千/整百万才用紧凑写法（999999 这种就老老实实显示原数），完整数值放在 title 里。
  function fmtSpeed(n) {
    if (n >= 1000000 && n % 1000000 === 0) return (n / 1000000) + 'M';
    if (n >= 1000 && n % 1000 === 0) return (n / 1000) + 'k';
    return String(n);
  }

  /* ---------- 0. 时间扭曲：setTimeout / setInterval 全局加速 ---------- */
  //
  // 为什么需要它：游戏的战斗序列里，**有一批延时没有走 speed() 缩放**：
  //
  //     await f(300)     ← f = s => G(s / speed())，跟着倍率走 ✅
  //     await G(500)     ← G 是裸 sleep，**固定 500ms 真实时间** ❌
  //     await G(1e3)     ← 同上，固定 1 秒 ❌
  //
  // 也就是说倍率开到 ×10000，战斗里仍然要实打实等 500ms + 1000ms。
  // 实测（真实站点，×10000）：战斗消息间隔 258ms，其中最长的空档 2687ms 就是这些裸延时。
  //
  // 怎么改：bundle 在加载时就把原生定时器捕获绑定了 ——
  //     const ds = Ei.setTimeout.bind(Ei), er = Ei.setInterval.bind(Ei);
  // 所以**必须在 document-start 打补丁**才有效（油猴 / Chrome 扩展都行，
  // 控制台粘贴版是页面加载之后才注入的，对这一项无效）。
  //
  // 效果：把页面里所有定时器的延时除以 TIME_WARP。
  // 已经按 speed() 缩放过的延时本来就已经在浏览器定时器精度下限（~1ms）上了，
  // 再除也还是 ~1ms，所以基本只有那批**没缩放**的延时会被真正加速。
  //
  // 实测：TIME_WARP = 10 时，同样 9 秒里战斗消息从 23 条变成 89 条，
  // 平均间隔 258ms → 97ms，最长空档 2687ms → 774ms。
  // 再往上（×50）就没用了 —— 瓶颈变成浏览器的绘制帧率（约 60fps）。
  //
  // 注意：这会被游戏的防篡改自检记录到 Game.S.patched，但存档上传前会被清洗掉。
  const TIME_WARP = 10;                 // 1 = 关闭

  //
  // ── 地下通道单独再放大（v1.10.0）────────────────────────────────────────
  //
  // 地下通道（Souterrains）的**交互挖掘**是另一套写死的延时，跟 speed() 和
  // CONFIG.UNDERGROUND 都没关系 —— 它就在地下画面的主循环里：
  //
  //     const { sleep: W, ... } = a.UI;
  //     for (;;) {
  //       ...
  //       if (!Ta.length || document.hidden) { await W(400); continue; }
  //       if (!Et(Ya) || ...) await W(900);
  //       else await rn(Ya);
  //       await W(Ya.dataset.state === "dig" || Ta.length > 1 ? 250 : 550);
  //     }
  //
  // a.UI.sleep 内部是 `ds(da, z)`，ds 就是 bundle 在加载时捕获的 setTimeout ——
  // 所以它吃得到 TIME_WARP，但只有 10 倍，矿坑动作依然是每 250~900ms 一次。
  //
  // 这里在**地下画面打开时**把延时再放大 UNDERGROUND_SPEED 倍。
  // 为什么要判断「地下画面打开」：
  //   · 全局放大 1w 倍的话，战斗、云存档的请求超时等等都会被一起压扁，
  //     云存档的防抖定时器可能提前触发 → 存档请求刷屏甚至被限流；
  //   · 只在地下画面开着的时候放大，影响面就只在地下。
  //
  // 判定方式：屏幕框架给当前屏幕的容器加 `.screen.active`
  //     i(".screen").forEach(Le => Le.classList.toggle("active", Le.id === "screen-" + I))
  // 地下通道的屏幕 key 是 `underground`（导航里 data-screen="underground"），
  // 所以容器 id 是 `screen-underground`。另外 `.ug` 是地下内容的根 class，
  // 两个条件一起用，兼容 id 变化的版本。
  //
  // 只放大 [50, 1000]ms 这一段：地下的 sleep 现在是 120 / 400 / 700 / 900
  // （2026-12-23 的 bundle 把原来的 250 / 550 换成了 120 / 700，
  //   v1.10.0 的 [200,1000] 窗口把新的 120ms 漏掉了 → 每次挖掘仍要等 120ms）。
  // 而网络超时、存档防抖那些通常是 1s 以上甚至几十秒，不会被误伤。
  const UNDERGROUND_SPEED = 10000;      // 1 = 关闭
  const UG_DELAY_MIN = 50;
  const UG_DELAY_MAX = 1000;

  // 诊断信息：角标和控制台都能看到，用来确认「地下到底有没有被加速」
  const UG_DIAG = {
    patched: false,        // CONFIG 冻结补丁有没有触发
    stepMs: null,         // 改完之后每层多少毫秒
    wallMs: null,
    screenActive: false,  // 地下画面当前是不是开着
    get scale() { return UNDERGROUND_SPEED; },
  };
  window.__PC_SPEED__ = UG_DIAG;

  const origST = window.setTimeout.bind(window);
  const origSI = window.setInterval.bind(window);

  // 地下画面是否打开 —— 用原始 setInterval 轮询（别用被扭曲过的那个）
  let ugActive = false;
  if (UNDERGROUND_SPEED > 1) {
    origSI(() => {
      try {
        ugActive = !!document.querySelector('.screen.active#screen-underground, .screen.active .ug');
      } catch (e) {
        ugActive = false;
      }
      UG_DIAG.screenActive = ugActive;
    }, 200);
  }

  if (TIME_WARP > 1 || UNDERGROUND_SPEED > 1) {
    window.setTimeout = function (fn, delay, ...args) {
      if (typeof delay === 'number' && delay > 0) {
        if (ugActive && delay >= UG_DELAY_MIN && delay <= UG_DELAY_MAX) {
          delay = delay / UNDERGROUND_SPEED;
        } else {
          delay = delay / TIME_WARP;
        }
      }
      return origST(fn, delay, ...args);
    };
    window.setInterval = function (fn, delay, ...args) {
      if (typeof delay === 'number' && delay > 0) {
        // 地下画面的刷新循环也是 setInterval（1000ms）→ 同样按地下倍数放大
        if (ugActive && delay >= UG_DELAY_MIN && delay <= UG_DELAY_MAX) {
          delay = delay / UNDERGROUND_SPEED;
        } else {
          delay = delay / TIME_WARP;
        }
      }
      return origSI(fn, delay, ...args);
    };
  }

  /* ---------- 1. 放开 “speed 必须属于 SPEEDS” 的限制 ---------- */
  const origIncludes = Array.prototype.includes;
  if (!origIncludes.__pcSpeed) {
    const patched = function (value, ...rest) {
      // CONFIG.SPEEDS 就是 [1, 4] 这个形状；这里对任何正整数都放行 → 倍数可自由指定
      if (typeof value === 'number' && value >= 1 &&
          this && this.length === 2 && this[0] === 1 && this[1] === 4) {
        return true;
      }
      return origIncludes.call(this, value, ...rest);
    };
    patched.__pcSpeed = true;
    Array.prototype.includes = patched;
  }

  /* ---------- 2. 同步抬高令牌桶的速率上限 ---------- */
  // 必须在游戏 bundle 执行之前生效（bundle 求值时就会算出 Jo）。
  const origMap = Array.prototype.map;
  if (!origMap.__pcSpeed) {
    const patched = function (cb, thisArg) {
      const res = origMap.call(this, cb, thisArg);
      // SPEEDS.map(pace) => [1, 2.5]，只有这个形状才放行，误伤概率极低
      if (
        res.length === 2 && res[0] === 1 && res[1] === 2.5 &&
        this.length === 2 && this[0] === 1 && this[1] === 4
      ) {
        return res.concat(...TIERS);
      }
      return res;
    };
    patched.__pcSpeed = true;
    Array.prototype.map = patched;
  }

  /* ---------- 3. 地下通道加速 ---------- */
  //
  // 地下通道（Souterrains）是**另一套计时**，和冒险画面的 speed() 完全无关：
  //
  //   CONFIG.UNDERGROUND.STEP_MS   = 2800                                  // 每推进一层 2800ms
  //   CONFIG.UNDERGROUND.WALL_MS   = 45e3                                   // 撞墙的默认停留
  //   CONFIG.UNDERGROUND.WALL_FROM = {25:4e4, 50:35e3, 75:3e4, 100:25e3, 150:1e4}
  //
  // 队伍派出去以后：
  //   结束时刻 = start + (层数 + 1) * STEP_MS
  //   当前进度 = (now - start) / STEP_MS                    ← 已经走了多少「步」
  //   撞墙时长 = (WALL_FROM[深度] ?? WALL_MS) * WALL_SLOW[墙型]
  //   每层步数 = FLOOR_EXTRA + 撞墙时长 / STEP_MS            ← 注意这里除的是 STEP_MS
  //
  // 关键：**层数是用「步」算的，而一步就是 STEP_MS 毫秒**。
  // 想让整个地下快 N 倍，就得把所有以毫秒计的时长一起除以 N：
  //   STEP_MS、WALL_MS、WALL_FROM 的每一个值。
  // 三者同时除 → 步数（层数）完全不变，真实耗时变成 1/N。
  // 只除 STEP_MS 的话，撞墙要花的步数会涨成 N 倍 —— 反而更慢。
  //
  // 障碍：CONFIG 在启动时被 Object.freeze 深度冻结（封禁动作在 bundle 脚本执行
  // 那一刻同步发生）。对策和蛋加速一样 —— 包一层 Object.freeze，在它冻结 CONFIG
  // 的瞬间改掉 UNDERGROUND 里的这三个常量，再交还原函数冻结。
  // 所以这一项**必须在 document-start 运行**才有效（油猴 / 扩展都行）。
  // 倍数复用第 0 节里的 UNDERGROUND_SPEED。
  if (UNDERGROUND_SPEED > 1) {
    const scaled = new WeakSet();
    const origFreeze = Object.freeze;
    if (!origFreeze.__pcUg) {
      const patched = function (obj) {
        try {
          // CONFIG 是唯一带 UNDERGROUND.STEP_MS 形状的对象
          const ug = obj && typeof obj === 'object' ? obj.UNDERGROUND : null;
          if (ug && typeof ug === 'object' && typeof ug.STEP_MS === 'number' && !scaled.has(ug)) {
            scaled.add(ug);
            ug.STEP_MS /= UNDERGROUND_SPEED;
            if (typeof ug.WALL_MS === 'number') ug.WALL_MS /= UNDERGROUND_SPEED;
            if (ug.WALL_FROM && typeof ug.WALL_FROM === 'object') {
              for (const k of Object.keys(ug.WALL_FROM)) {
                const v = ug.WALL_FROM[k];
                if (typeof v === 'number') ug.WALL_FROM[k] = v / UNDERGROUND_SPEED;
              }
            }
            // 记下改成了多少 —— 角标里能直接看到，出了事一眼就知道补丁有没有生效
            UG_DIAG.patched = true;
            UG_DIAG.stepMs = ug.STEP_MS;
            UG_DIAG.wallMs = ug.WALL_MS;
          }
        } catch (e) {
          // 识别不到就按原样冻结
        }
        return origFreeze.call(Object, obj);
      };
      patched.__pcUg = true;
      Object.freeze = patched;
    }
  }


  /* ---------- 4. 把 WAAPI 动画的时长也按倍数缩放 ---------- */
  // 战斗里大部分延时已经是按速度缩放的（`f = s => G(s / speed())`，
  // 闪光 `duration: 300 / speed()`），但还有一批**写死时长**的 WAAPI 动画：
  //   横幅（banner）：进场 300ms + 退场 200ms，跟速度无关；
  //   以及其它直接 `el.animate([...], {duration: N})` 的地方。
  // 这些写死的时长是「一场战斗要等多久」的真正瓶颈（一场战斗 4~6 个横幅，
  // 至少 2~3 秒跑不掉），所以把 Element.prototype.animate 的 duration 也除以倍数。
  //
  // 游戏自带的防篡改自检只查 Date / Date.now / performance.now / setTimeout /
  // setInterval / requestAnimationFrame，不查 Element.prototype.animate。
  const SCALE_WAAPI = true;

  // CONFIG.SPEED_PACE = {4: 2.5}：内部值 4 对应的真实节奏是 2.5（按钮显示 ×3）
  const PACE = { 1: 1, 4: 2.5 };

  let paceCache = 1;
  let paceAt = 0;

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

  // 动画的缩放系数：地下面板开着的时候用地下自己的倍数（1w），
  // 不管冒险画面的倍率是 ×3 还是 ×1000 —— 地下那套动画跟冒险倍率没关系，
  // 跟着冒险倍率走的话，倍率调低时地下就会显得很慢。
  function animScale() {
    if (ugActive && UNDERGROUND_SPEED > 1) return UNDERGROUND_SPEED;
    return currentPace();
  }

  // 当前生效的速度：画面上带 'on' 高亮的那个按钮就是它
  //（游戏重绘时会按 state.speed 给对应按钮打 'on'）
  function activeSpeed() {
    const on = document.querySelector('#speed-btns button.on');
    const v = on ? +on.dataset.speed : 0;
    return Number.isFinite(v) && v > 0 ? v : 0;
  }

  if (SCALE_WAAPI) {
    const origAnimate = Element.prototype.animate;
    if (!origAnimate.__pcSpeed) {
      const patched = function (keyframes, options) {
        if (typeof options === 'number') {
          const k = animScale();
          return origAnimate.call(this, keyframes, k > 1 ? Math.max(0, options / k) : options);
        }
        if (options && options.duration) {
          const k = animScale();
          if (k > 1) {
            const o = Object.assign({}, options);
            o.duration = Array.isArray(options.duration)
              ? options.duration.map(d => Math.max(0, d / k))
              : Math.max(0, options.duration / k);
            return origAnimate.call(this, keyframes, o);
          }
        }
        return origAnimate.call(this, keyframes, options);
      };
      patched.__pcSpeed = true;
      Element.prototype.animate = patched;
    }
  }

  /* ---------- 5. 档位 / 自定义按钮 ---------- */
  const host = () => document.querySelector('#speed-btns');

  // 原型按钮：优先挑一个**已经绑了游戏处理器**的（游戏初始化后才会有 onclick）
  function protoBtn() {
    const h = host();
    if (!h) return null;
    const b4 = h.querySelector('button[data-speed="4"]');
    const b1 = h.querySelector('button[data-speed="1"]');
    if (b4 && typeof b4.onclick === 'function') return b4;
    if (b1 && typeof b1.onclick === 'function') return b1;
    return b4 || b1;
  }

  // 让**游戏自己的处理器**把 state.speed 写成 n。
  // 做法：把原型按钮的 data-speed 临时改成 n，再点它 —— 处理器读的是自己按钮的
  // dataset.speed，所以这次点击就会写回 n。绝对不要把 proto.onclick 复制给别人。
  function applySpeed(n) {
    const proto = protoBtn();
    if (!proto) return false;
    if (typeof proto.onclick !== 'function') return false; // 游戏还没初始化，稍后重试

    const prev = proto.dataset.speed;
    proto.dataset.speed = String(n);
    try {
      proto.click();
    } finally {
      proto.dataset.speed = prev;
    }
    // 游戏重绘（wa()）会自己管高亮，这里只是兜底，避免原型按钮留下高亮
    syncHighlight(n);
    return true;
  }

  function syncHighlight(n) {
    const h = host();
    if (!h) return;
    h.querySelectorAll('button').forEach(b => {
      b.classList.toggle('on', +b.dataset.speed === n);
    });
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

      // 绝不复用 proto.onclick —— 那个处理器的闭包写死了 proto 的 data-speed（=4）。
      // 我们自己挂一个监听器，交给 applySpeed 去借游戏自己的处理器写档位。
      if (!btn.__pcBound) {
        btn.__pcBound = true;
        btn.addEventListener('click', () => { applySpeed(tier); });
      }
    }
    return true;
  }

  /* ---------- 7. 自动点掉「点击继续」 ---------- */
  //
  // 遭遇 / 传说 / 徽章 / 礼物这些全屏动画结束时，会弹一个「点击继续」
  // （游戏里的文案 key 是 "Touche pour continuer"，DOM 上是 .rc-tap / .hx-tap），
  // **必须手动点**才能往下走 —— 这一下点击的手速，往往比动画本身还费时间。
  //
  // 这里自动点两类：
  //   1) 全屏动画结尾的「点击继续」（.rc-tap / .hx-tap / .gift-tap）
  //   2) 新捕获 / 章节完成这类信息弹窗的「太棒了！」按钮
  // 不碰需要做决定的弹窗（选初始宝可梦、领礼物、道馆挑战等 —— 那些按钮文案是
  // 「确定 / Valider」，不是「太棒了！」）。
  const AUTO_CONTINUE = true;

  if (AUTO_CONTINUE) {
    const TAP_SEL = '.rc-tap, .hx-tap, .gift-tap';
    setInterval(() => {
      document.querySelectorAll(TAP_SEL).forEach((el) => {
        if (el.offsetParent !== null) el.click();
      });
      // 「太棒了！」/「太棒了!」——只认完全一致的文案，避免误点别的按钮
      document.querySelectorAll('#modal-root button').forEach((b) => {
        const t = (b.textContent || '').trim();
        if (t === '太棒了！' || t === '太棒了!') b.click();
      });
    }, 120);
  }

  /* ---------- 6. 任意倍数按钮 ---------- */
  // ⚠️ 2 是这个游戏的**保留值**：状态读取函数里写死了 `+u.speed == 2 && (u.speed = 4)`，
  // 也就是说 2 倍每次读状态都会被悄悄改回 4（= 游戏的 ×3）。
  // 所以自定义输入里要把 2 拦下来，不然按钮写着「×2」而游戏实际在跑 ×3。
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
        close(Math.min(n, MAX_TIER));          // 超过上限就钳到 MAX_TIER
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); ok.click(); }
        else if (e.key === 'Escape') { e.preventDefault(); close(null); }
        e.stopPropagation();                    // 别让游戏的热键抢走按键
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
      btn.dataset.speed = '0';       // 0 不会触发游戏自己的「写档位」逻辑
      btn.textContent = '×?';
      btn.title = '点击输入任意倍数（1 - ' + MAX_TIER + '）';
      h.appendChild(btn);

      // 用 addEventListener 而不是 onclick：游戏即使重新初始化、给所有按钮绑上
      // 自己的速度处理器，也不会把我们的弹窗逻辑顶掉。
      btn.addEventListener('click', () => {
        askSpeed(activeSpeed() || DEFAULT_TIER).then((n) => {
          if (n == null) return;
          setCustom(n);
        });
      });
    }
    return true;
  }

  // 只自动切一次：之后用户可以自由点各档位或自定义，脚本不会跟他抢。
  let activated = false;
  function install() {
    if (!ensureButtons()) return;
    ensureCustomButton();
    ensureObservedHost();
    if (activated) return;
    if (applySpeed(DEFAULT_TIER)) activated = true; // 借游戏自己的处理器写 state.speed 并存档
  }

  // 冒险画面会重绘，#speed-btns 的内容可能被重建，所以持续检查。
  // 只盯 #speed-btns 自己（而不是整篇 document）—— 高倍速下游戏每秒能改上千次 DOM，
  // 在 document 上挂 MutationObserver 会白白拖慢游戏。
  let hostObs = null;
  let observedHost = null;

  function ensureObservedHost() {
    const h = host();
    if (!h || observedHost === h) return;
    if (hostObs) { hostObs.disconnect(); hostObs = null; }
    observedHost = h;
    hostObs = new MutationObserver(() => { ensureButtons(); ensureCustomButton(); });
    hostObs.observe(h, { childList: true });
  }

  const iv = setInterval(install, 250);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install, { once: true });
  } else {
    install();
  }

  /* ---------- 版本徽章 ---------- */
  //
  // 扩展和油猴都要手动更新/重新加载，光看「有没有变快」根本分不清
  // 是「没生效」还是「跑的是旧版」。这个角标直接告诉你**这个页面实际跑的是哪一版**。
  const TOOL_LABEL = '加速';
  const TOOL_VERSION = '1.12.0';

  function showBadge() {
    try {
      const reg = (window.__PC_TOOLS__ = window.__PC_TOOLS__ || {});
      // 地下那一项顺便告诉你补丁到底生效没有：
      //   「地下 STEP_MS=0.28」= CONFIG 补丁生效了（每层 0.28ms，秒回）
      //   「地下 未生效」= 冻结补丁没触发（多半不是 document-start 注入的）
      const ug = UG_DIAG.patched
        ? ('地下 STEP_MS=' + (Math.round(UG_DIAG.stepMs * 1000) / 1000))
        : '地下 未生效';
      reg[TOOL_LABEL] = 'v' + TOOL_VERSION + ' · ' + ug;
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

})();
