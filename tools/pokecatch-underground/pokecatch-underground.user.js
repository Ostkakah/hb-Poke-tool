// ==UserScript==
// @name         Poke'Catch Online — 地下通道无限次数
// @namespace    https://github.com/Ostkakah/hb-Poke-tool
// @version      1.4.2
// @description  解除地下通道（Souterrain）每天 8 次的次数限制，打完自动重置剩余次数，可以一直打
// @author       Ostkakah
// @homepageURL  https://github.com/Ostkakah/hb-Poke-tool
// @supportURL   https://github.com/Ostkakah/hb-Poke-tool/issues
// @downloadURL  https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-underground/pokecatch-underground.user.js
// @updateURL    https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-underground/pokecatch-underground.user.js
// @match        https://pokecatch-online.app/*
// @match        https://*.pokecatch-online.app/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

/*
 * 原理（来自 app.9c5cbb99cb.js 的反查，2026-12-23）：
 *
 * 地下通道（Souterrain）的每日次数限制有**两处**，缺一不可：
 *
 * ── 1. 客户端：存档里的两个字段 ────────────────────────────────────────────
 *
 *   CONFIG.UNDERGROUND.PER_DAY = 8          // 每天 8 次（买位置可以 +1，PER_BOUGHT:[1,1,0]）
 *
 *   Z  = () => t.S.under                     // 存档里的 save.under
 *   oa = () => {                             // 取「今天」的配额对象
 *     const Je = Z(), $a = Ce();            // Ce() = 今天的日期串（Europe/Paris）
 *     return Je.day !== $a && Object.assign(Je, { day: $a, sent: 0, used: {} }), Je;
 *   }
 *   Be = () => PER_BOUGHT.reduce(...) + PER_DAY     // 今天允许几次
 *   de = () => Math.max(0, Be() - oa().sent)        // 还剩几次
 *
 *   出征时：  const ys = oa(); ys.sent++; for (const ss of Je) ys.used[ss] = 1;
 *   出发前的预检 N() 里：  if (!de()) return "Plus d'expédition aujourd'hui."
 *                          for (const $a of Je) { const lt = L(t.getMon($a)); if (lt) return lt }
 *                          ↑ L() 检查 used[uid]：同一只宝可梦每天只能去一次
 *
 *   所以只要一直把 save.under.sent 清零、save.under.used 清空，
 *   界面就一直显示满额，队伍也能重复用。
 *
 * ── 2. 服务端：under_seed 这一个 RPC ──────────────────────────────────────
 *
 *   async function Ha(...) {                  // 发起远征
 *     ...
 *     if (a.Cloud?.underSeed) {
 *       const ss = await a.Cloud.underSeed({ n: Rs, t: `${hs.key}|${lt}|${[...Je].sort().join(",")}` });
 *       if (!ss?.local) {                    // ← 只要 local 为真，整个服务端校验就跳过
 *         if (!ss || ss.wait || !Number.isInteger(ss.n) || ss.n < 0 || typeof ss.s !== "string" || !ss.s) {
 *           const Os = ss?.wait;
 *           if (Os === "day") { const Fs = oa(); Fs.sent < Be() && (Fs.sent = Be(), t.save()); }
 *           return { error: "Toutes les expéditions du jour sont parties : reviens demain." };
 *         }
 *         Rs = ss.n, $s = `${ss.n}.${ss.s.slice(0,32)}`;
 *       }
 *     }
 *     const Us = await U(Ws, hs, lt, $s);    // 本地模拟这一趟
 *     ...
 *     const ys = oa(); ys.sent++; Z().n = Rs + 1; for (const ss of Je) ys.used[ss] = 1;
 *   }
 *
 *   underSeed() 的实现（vendor-supabase 里）：
 *
 *     async underSeed(J) {
 *       if (se().SOLO) return { local: true };              // ← 单机模式：直接本地
 *       ...
 *       const { data: sa, error: da } = await ae.rpc("under_seed", J);
 *       return da ? (da.code === "PGRST202" ? { local: true } : { wait: "net" })
 *                  : (sa && typeof sa == "object" ? sa : { wait: "net" });
 *     }
 *
 *   服务端超限时返回 { wait: "day" }，客户端就弹「今天的远征都出完了，明天再来」。
 *
 *   **出口**：只要让 underSeed 返回 { local: true }，客户端就会走它自带的
 *   「本地/离线」路径 —— 服务端校验整段被跳过，战斗结果由本地 Math.random 决定
 *   （跟单机模式、离线模式完全一样）。
 *
 *   怎么拦：underSeed 最终走的是 Supabase SDK 的 this.fetch，而这个 fetch 是
 *   **构造客户端时捕获的全局 fetch**（const u = e => e || fetch; this.fetch = u(s)）。
 *   所以只要在 document-start 打补丁（比游戏建客户端早），就能拦到它的请求。
 *
 *   拦截方式：包一层 window.fetch，只对 URL 里带 /rpc/under_seed 的请求，
 *   把响应体里的 { wait: "day" } 换成 { local: true }，其它一律原样放行。
 *
 * ── 3. 怎么拿到「活的」存档对象 ───────────────────────────────────────────
 *
 *   游戏保存时： localStorage.setItem(t.SAVE_KEY, JSON.stringify(b))  ← b 就是活的状态
 *   所以包一层 JSON.stringify，把传进来的、长得像存档的那个对象留下来就行
 *   （存档里 save.under 是同一个对象引用，游戏是就地改的 sent++/used[uid]=1）。
 *
 * 全程没有改动 Date / performance.now / setTimeout / requestAnimationFrame，
 * 游戏的防篡改自检不会记录到任何东西。
 */

(() => {
  'use strict';

  /* ═══════════ 开关 ═══════════ */

  // 客户端：一直把「今天已用次数」和「今天用过的宝可梦」清零
  const UNLIMITED_RUNS = true;

  // 服务端：把 under_seed 超限的 { wait: "day" } 换成 { local: true }
  const BYPASS_SERVER_LIMIT = true;

  // 清零的间隔（毫秒）。游戏每次出征才 +1，250ms 足够快，也不至于太频繁。
  const RESET_MS = 250;

  /* ═══════════ 1. 服务端：拦 under_seed ═══════════ */

  if (BYPASS_SERVER_LIMIT) {
    const origFetch = window.fetch;
    if (!origFetch.__pcUnder) {
      const patched = async function (input, init) {
        const res = await origFetch.call(this, input, init);
        try {
          const url = typeof input === 'string' ? input : (input && input.url) || '';
          // 云存档回来的数据如果带着坏 link，同样会在载入时崩 —— 在这里先修好再交出去
          if (/\/rpc\/cloud_load(\?|$)/.test(url)) {
            try {
              const txt = await res.clone().text();
              const data = origParse.call(JSON, txt);
              if (dropBrokenLinks(data, 0)) {
                const h2 = new Headers(res.headers);
                h2.set('content-type', 'application/json');
                return new Response(JSON.stringify(data), { status: 200, statusText: 'OK', headers: h2 });
              }
            } catch (e) { /* 忽略 */ }
            return res;
          }
          if (!/\/rpc\/under_seed(\?|$)/.test(url)) return res;

          const text = await res.clone().text();
          let data;
          try { data = JSON.parse(text); } catch (e) { return res; }
          if (!data || data.wait !== 'day') return res;

          // 换成游戏自带的「本地模式」，服务端校验整段会被跳过
          const headers = new Headers(res.headers);
          headers.set('content-type', 'application/json');
          return new Response(JSON.stringify({ local: true }), {
            status: 200, statusText: 'OK', headers,
          });
        } catch (e) {
          return res;
        }
      };
      patched.__pcUnder = true;
      window.fetch = patched;
    }
  }

  /* ═══════════ 2. 客户端：把每日配额清零 ═══════════ */

  // 活着的存档对象。放在 window 上共享 —— 脚本被重复注入时（扩展和油猴同时装、
  // 或者手动再跑一次）后一个实例也能拿到同一个 state，不会出现「状态是 null」的情况。
  let state = window.__PC_UNDER_STATE__ || null;
  let resets = +(window.__PC_UNDER_RESETS__ || 0);

  // 游戏保存时会把活状态整个 JSON.stringify 出来 —— 顺手把它留下来
  //
  // 识别方式：存档形状 = 一堆顶层字段（adv / mons / items / stats / …），命中 3 个以上
  // 才算。不能拿 `under` 字段来判断 —— 没用过地下通道的号存档里根本没有 under，
  // 那样会永远抓不到活状态。
  const SAVE_KEYS = ['adv', 'mons', 'items', 'stats', 'dex', 'under', 'pension', 'trainer', 'team', 'seen'];

  const origStringify = JSON.stringify;
  if (!origStringify.__pcUnder) {
    const patched = function (value, replacer, space) {
      try {
        if (!state && value && typeof value === 'object' && !Array.isArray(value)) {
          let hits = 0;
          for (const k of SAVE_KEYS) {
            if (k in value) { hits++; if (hits >= 3) break; }
          }
          if (hits >= 3) { state = value; window.__PC_UNDER_STATE__ = value; }
        }
        // 存档时把 link 还原（本地存档 + 云存档的 wire 载荷都覆盖到）：
        // 先看序列化结果里有没有哨兵，有才去对象树里回填 —— 平时零开销。
        if (linkHeld && value && typeof value === 'object') {
          const out = origStringify.call(JSON, value, replacer, space);
          if (typeof out === 'string' && out.indexOf(LINK_MASK) !== -1) {
            const copy = value === state ? Object.assign({}, value) : value;
            if (restoreLinksIn(copy, 0)) {
              return origStringify.call(JSON, copy, replacer, space);
            }
          }
          return out;
        }
      } catch (e) {
        // 忽略
      }
      return origStringify.call(JSON, value, replacer, space);
    };
    patched.__pcUnder = true;
    JSON.stringify = patched;
  }

  let needRefresh = false;   // 清完 used 之后要让选队面板重渲染

  function resetDailyQuota() {
    const u = state && state.under;
    if (!u || typeof u !== 'object') return false;
    let touched = false;
    if (u.sent) { u.sent = 0; touched = true; }
    if (u.used && typeof u.used === 'object' && Object.keys(u.used).length) {
      u.used = {};
      touched = true;
      needRefresh = true;
    }
    if (touched) { resets++; window.__PC_UNDER_RESETS__ = resets; }
    return touched;
  }

  /* ---------- 2b. 让选队面板重渲染 ---------- */
  //
  // 选队面板是「打开时渲染一次」的：锁定过的格子会带上 evt-lock 类，
  // 而点击时游戏**直接看这个类**决定要不要拒绝（EventTeam 的 Ct()）：
  //
  //     if (G.classList.contains("evt-lock")) { ...提示...; return }
  //
  // 所以光把 used 表清空是不够的 —— 图标和点击都还是「锁着」。
  // 这里在清完之后触发一次面板重渲染：给搜索框派一个 input 事件，
  // 游戏会重算所有格子的锁定状态（输入框内容没变，筛选条件不变）。
  let lastRefresh = 0;
  function refreshPicker() {
    if (!needRefresh) return;
    if (Date.now() - lastRefresh < 2000) return;   // 最多 2 秒刷一次，别把面板刷爆
    lastRefresh = Date.now();
    const search = document.querySelector('#evt-search');
    if (!search) return;              // 面板没开，下次再说
    needRefresh = false;
    try { search.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { /* 忽略 */ }
  }

  if (UNLIMITED_RUNS) {
    setInterval(refreshPicker, 300);
  }

  if (UNLIMITED_RUNS) {
    setInterval(() => {
      try {
        resetDailyQuota();
      } catch (e) {
        // 忽略
      }
    }, RESET_MS);
  }

  /* ═══════════ 3. 调试钩子 ═══════════ */
  //
  // 想自己查当前状态的话，在游戏页面控制台执行：
  //     __PC_UNDER__.state.under        // { day, sent, used, ... }
  //     __PC_UNDER__.resets             // 已经帮你重置了几次
  //     __PC_UNDER__.fetchPatched       // 服务端拦截有没有装上
  window.__PC_UNDER__ = {
    get state() { return state; },
    get resets() { return resets; },
    get fetchPatched() { return !!(window.fetch && window.fetch.__pcUnder); },
    get anyRegion() { return ANY_REGION; },
    set anyRegion(v) { ANY_REGION = !!v; syncRegionBypass(); showBadge(); },
    get linkMasked() { return !!linkHeld; },
    // 诊断：在游戏页面控制台执行 __PC_UNDER__.lockInfo()
    // 会直接告诉你：哪些宝可梦被锁、锁定理由是什么、存档里的 link 长什么样
    lockInfo() {
      const cells = Array.from(document.querySelectorAll('#evt-pc .pc-cell'));
      const locked = cells.filter((c) => c.classList.contains('evt-lock'));
      // 「队伍/电脑」页面：被 can() 判定的宝可梦会被单独分组（.pc-sep 分区行）
      const seps = Array.from(document.querySelectorAll('#pc-grid .pc-sep')).map((e) => ({
        分组: (e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60),
        原因: e.getAttribute('title'),
      }));
      const u = state && state.under;
      return {
        选队面板开着: !!document.querySelector('#evt-pick.open'),
        面板宝可梦数: cells.length,
        锁定数: locked.length,
        锁定理由: locked.slice(0, 8).map((c) => c.getAttribute('title')),
        PC页面锁定分组: seps,
        存档link: state && state.link ? JSON.stringify(state.link) : '(无)',
        link被遮罩: !!linkHeld,
        used数量: u ? Object.keys(u.used || {}).length : null,
        sent: u ? u.sent : null,
        已重置次数: resets,
        修复过坏link: healed,
      };
    },
    get pilotEnabled() { return PILOT.enabled; },
    set pilotEnabled(v) { PILOT.enabled = !!v; showBadge(); renderToggle(); },
    get pilotState() { return PILOT.state; },
    resetDailyQuota,
  };

  /* ═══════════ 3b. 修复坏掉的 link（v1.4.1）═══════════ */
  //
  // ⚠️ 这是 v1.3.0 留下的坑，也是「登录不了游戏」的真凶：
  //
  //   v1.3.0 的遮罩用 Object.create(link) —— 新对象、原型指向原 link。
  //   而 JSON.stringify 只序列化**自有属性**，于是存进存档的 link 变成
  //       {"to":"kanto"}        ← from / side / at / stash 全没了
  //
  //   游戏载入时会执行（tower 商店的跨边物品搬运）：
  //       k.money = ha.stash.money || 0;
  //       k.items = ha.stash.items || (ha.stash.items = {});
  //   stash 是 undefined → **TypeError → 每次载入都崩 → 表现为「登录不了」**。
  //
  // 修法：载入的时候（本地存档的 JSON.parse、云存档 cloud_load 的响应）
  // 发现 link 缺字段就直接**删掉它**。游戏会当成「没有联机链接」：
  //   · 不会再崩；
  //   · 而且 can() 里 !k.link 直接放行 → **地区限制顺带也没了**。
  const LINK_FIELDS_OK = (l) => l && typeof l === 'object' && !Array.isArray(l) &&
    typeof l.from === 'string' && !!l.from &&
    (l.side === 'from' || l.side === 'to') &&
    typeof l.at === 'number' &&
    !!l.stash && typeof l.stash === 'object';

  let healed = 0;

  function dropBrokenLinks(obj, depth) {
    if (!obj || typeof obj !== 'object' || depth > 4) return false;
    let changed = false;
    if (obj.link && !LINK_FIELDS_OK(obj.link)) {
      delete obj.link;
      healed++;
      changed = true;
    }
    for (const k of Object.keys(obj)) {
      const v = obj[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) changed = dropBrokenLinks(v, depth + 1) || changed;
    }
    return changed;
  }

  // 本地存档：JSON.parse 出来就是游戏要用的状态，在它被读之前先修好
  const origParse = JSON.parse;
  if (!origParse.__pcUnder) {
    const patched = function (txt, rev) {
      const v = origParse.call(JSON, txt, rev);
      try { dropBrokenLinks(v, 0); } catch (e) { /* 忽略 */ }
      return v;
    };
    patched.__pcUnder = true;
    JSON.parse = patched;
  }

  /* ═══════════ 4. 地区限制：地下通道可以用任意地区的宝可梦 ═══════════ */
  //
  // 地下通道在 Sinnoh，按游戏规则，**只有和目标「同一侧」的宝可梦能去**。
  // 哪边算同一侧，是按存档里的 link 字段（交易 / 联机链接）分的：
  //
  //     vr = g => Io(g?.reg)                                     // 宝可梦的「本家」key
  //     Lr = (g, Pe) => !b.link || Io(Pe)===b.link.to == (vr(g)===b.link.to)
  //                          ↑ 没有 link 的话直接放行
  //
  // 也就是说：link 把地区分成两半（link.to 那一半 / 另一半），
  // 目标区（Sinnoh）在哪一半，就只能派那一半的宝可梦。
  // 全是关都地区的宝可梦、而 link.to 恰好是关都 → 一只都派不出去。
  //
  // 做法：**地下通道开着的时候把 link 暂时拿走**（can() 里的 !b.link 就成立 → 一律放行），
  // 关掉地下通道再还回去。
  //
  // ⚠️ 必须保证「存回去的时候 link 是原样的」：
  //    上面那个 JSON.stringify 钩子在序列化存档时会把它换回去，
  //    所以云存档里的 link 不会被写坏 —— 这一步千万别删。
  let ANY_REGION = true;            // 关掉就填 false（也可以在控制台 __PC_UNDER__.anyRegion = false）
  const LINK_MASK = '__pc_link_mask__';
  let linkHeld = null;              // { link }  —— 原件

  function maskLink() {
    const st = state;
    if (!st) return;
    if (!ANY_REGION) {
      if (linkHeld && st.link && st.link.to === LINK_MASK) st.link = linkHeld.link;
      linkHeld = null;
      return;
    }
    if (!st.link) return;                                  // 本来就没有 link
    if (linkHeld && st.link.to === LINK_MASK) return;       // 已经遮罩
    if (!linkHeld) linkHeld = { link: st.link };           // 第一次遮罩，记下原件
    // 用一个谁都不可能等于的哨兵当 to：两边比较都是 false → 判定成「同一侧」→ 放行
    // side 固定成 from：can() 的默认分支（队伍/电脑页面用的那个）走的是
    //     side==="from" ? sr(g)!==link.to : sr(g)===link.to
    // side 为 from 时条件恒成立 → 那个分支也放行。
    // 存档时整个 link 对象会换回原件，side 也一起还原。
    st.link = Object.assign({}, linkHeld.link, { to: LINK_MASK, side: 'from' });
  }

  // 把对象树里被遮罩的 link 换回原件（就地改）
  function restoreLinksIn(obj, depth) {
    if (!obj || typeof obj !== 'object' || depth > 5) return false;
    if (!Array.isArray(obj) && obj.link && typeof obj.link === 'object' && obj.link.to === LINK_MASK) {
      if (linkHeld) obj.link = linkHeld.link;
      return true;
    }
    let changed = false;
    for (const k of Object.keys(obj)) {
      const v = obj[k];
      if (v && typeof v === 'object') changed = restoreLinksIn(v, depth + 1) || changed;
    }
    return changed;
  }

  function syncRegionBypass() {
    maskLink();
  }

  if (ANY_REGION) {
    setInterval(syncRegionBypass, 150);
    syncRegionBypass();
  }

  /* ═══════════ 5. 自动航行 ═══════════ */
  //
  // 一次完整的地下通道远征，UI 上要手动点五个地方：
  //
  //   1) 点舱位里的空格子  [data-ug-slot="0.0"]   → 打开选队伍面板（#evt-pick）
  //   2) 点「一键优化」      #evt-opt             → 自动按属性挑 3 只最强的宝可梦
  //   3) 关闭选队面板       #evt-pick [evtClose]
  //   4) 点「出发」         [data-ug-go="0"]     → 可能弹「仍然派出？」，要再点一次
  //   5) 跑完点「领回」     [data-ug-take="0"]
  //
  // 远征结束后舱位会回到 idle，但队伍被清空了（Js() 里 ne(xe).length = 0），
  // 所以「出发」按钮是禁用的 → 必须重新走 1~2 步。一轮大约 3 秒。
  //
  // 每天 8 次的限制由上面的配额清零顶着，所以这个循环可以一直转。
  //
  // 关键选择器（2026-12-23 的 bundle 实测）：
  //   .ug-bay[data-bay]        舱位格子
  //   [data-ug-slot="0.0"]     队伍槽位（空的带 .plus）
  //   [data-ug-go="0"]         出发
  //   [data-ug-stop="0"]       召回（正在跑的时候）
  //   [data-ug-take="0"]       领回（跑完之后）
  //   #evt-pick.open           选队伍面板
  //   #evt-opt                 面板里的「一键优化」
  //   #evt-go .mp-go           面板里的「出发」= 提交队伍 + 出发（会自己关面板）
  //   #evt-pick [data-evt-close] 面板的关闭键（注意是 data-evt-close，不是 evtClose）
  const AUTO_PILOT = true;         // 关掉就填 false
  // 默认**关**：自动切屏幕如果切不过去（被弹窗挡住/选择器对不上），会一直点导航把页面刷死。
  // 想让它自己切，把这个改成 true（v1.4.2 起有看门狗兜底，但仍然建议手动开一次地下通道）。
  const AUTO_OPEN_SCREEN = false;
  const AUTO_PILOT_MS = 600;
  const PILOT_BAY = '0';

  // enabled 可以用左下角的开关随时切换（只影响自动航行，不影响别的加速）
  const PILOT = {
    runs: 0, state: '待命', optimized: false, enabled: AUTO_PILOT,
    lastAction: '', lastActionAt: 0, sig: '', sigAt: Date.now(), stall: 0,
  };
  // 同一种点击的最小间隔（毫秒）—— 防止「点了没反应」时疯狂重复点
  const ACTION_COOLDOWN = 1500;
  // 多久没有任何进展就自动停手（毫秒）
  const STALL_LIMIT = 8000;

  // 页面状态指纹：变了就算有进展
  function stateSig() {
    const bay = document.querySelector('.ug-bay[data-bay="' + PILOT_BAY + '"]');
    return [
      bay ? bay.className : '-',
      document.querySelector('#evt-pick.open') ? 'picker' : '-',
      document.querySelector('#modal-root.open') ? 'modal' : '-',
      PILOT.runs,
    ].join('|');
  }

  // 要点某个东西之前先过一下保险丝
  function mayAct(action) {
    const now = Date.now();
    if (PILOT.lastAction === action && now - PILOT.lastActionAt < ACTION_COOLDOWN) return false;
    PILOT.lastAction = action;
    PILOT.lastActionAt = now;
    return true;
  }

  function pilotTick() {
    // ── 挡路的弹窗 ──
    //   · 「仍然派出？」   —— 队伍里有宝可梦正在冒险画面里战斗时，出发前会问
    //   · 「太棒了！」     —— 远征结算（从地下通道归来）/ 新捕获的提示框
    const modal = document.querySelector('#modal-root.open');
    if (modal) {
      const btns = Array.from(modal.querySelectorAll('button'));
      const send = btns.find((b) => /仍然派出|Envoyer quand même/.test(b.textContent || ''));
      if (send && mayAct('确认派出')) { send.click(); PILOT.state = '确认派出'; return; }
      const ok = btns.find((b) => /太棒了|Compris/i.test(b.textContent || ''));
      if (ok && mayAct('关闭结算')) { ok.click(); PILOT.state = '关闭结算'; return; }
      PILOT.state = '等弹窗';
      return;
    }

    const picker = document.querySelector('#evt-pick.open');

    // ── 跑完了 → 领回 ──
    const take = document.querySelector('[data-ug-take="' + PILOT_BAY + '"]');
    if (take && mayAct('领回')) {
      take.click();
      PILOT.runs++;
      PILOT.optimized = false;
      PILOT.state = '领回';
      return;
    }

    // ── 选队伍面板开着 ──
    //   面板里的「一键优化」(#evt-opt) 按属性挑最强的 3 只；
    //   面板里的「出发」(#evt-go .mp-go) = 提交队伍 + 直接出发（它自己会关掉面板，
    //   关闭时回调 y.done() 把队伍写回舱位）—— 所以不需要单独去点关闭。
    if (picker) {
      if (!PILOT.optimized) {
        const opt = picker.querySelector('#evt-opt');
        if (opt && mayAct('一键优化')) { opt.click(); PILOT.optimized = true; PILOT.state = '一键优化'; return; }
      }
      const go = picker.querySelector('#evt-go .mp-go');
      if (go && !go.disabled && mayAct('面板出发')) {
        go.click();
        PILOT.optimized = false;
        PILOT.state = '面板出发';
        return;
      }
      PILOT.state = '选队面板里没出发键';
      return;
    }

    // ── 正在跑 → 等 ──
    if (document.querySelector('[data-ug-stop="' + PILOT_BAY + '"]')) {
      PILOT.state = '进行中';
      return;
    }

    // ── 空闲 → 出发（队伍空着就先选队伍） ──
    const go = document.querySelector('[data-ug-go="' + PILOT_BAY + '"]');
    if (!go) { PILOT.state = '无舱位'; return; }
    if (go.disabled) {
      const slot = document.querySelector('[data-ug-slot="' + PILOT_BAY + '.0"]');
      if (slot && mayAct('打开选队')) { slot.click(); PILOT.state = '打开选队'; return; }
      PILOT.state = '出发按钮不可用';
      return;
    }
    if (!mayAct('出发')) return;
    go.click();
    PILOT.state = '出发';
  }

  function pilotLoop() {
    if (!PILOT.enabled) { PILOT.state = '已暂停'; return; }
    try {
      // ── 看门狗：页面状态一直没变 → 说明点了没用 → 自动停手，别把页面刷死 ──
      const sig = stateSig();
      const now = Date.now();
      if (sig !== PILOT.sig) {
        PILOT.sig = sig;
        PILOT.sigAt = now;
        PILOT.stall = 0;
      } else if (now - PILOT.sigAt > STALL_LIMIT) {
        PILOT.enabled = false;
        // 把最近的提示文案带出来，方便一眼看出是哪一步卡住了
        const toasts = (document.querySelector('#toasts') || {}).innerText || '';
        const why = toasts.replace(/\s+/g, ' ').trim().slice(-40);
        PILOT.state = '已暂停(8秒无进展)' + (why ? ':' + why : '');
        showBadge();
        return;
      }

      // 地下画面没开 → 先切过去（战斗中的时候不动，免得打断战斗）
      if (AUTO_OPEN_SCREEN && !document.querySelector('.screen.active#screen-underground')) {
        const adv = state && state.adv;
        const busy = adv && (adv.battle || adv.pending);
        const nav = document.querySelector('[data-screen="underground"]');
        // 切不过去就别一直点（可能是被弹窗挡住了）
        if (!busy && nav && !nav.disabled && mayAct('打开地下')) {
          nav.click();
          PILOT.state = '打开地下';
        }
        return;
      }
      if (!document.querySelector('.screen.active#screen-underground')) return;
      pilotTick();
    } catch (e) {
      PILOT.state = '出错';
    }
  }

  if (AUTO_PILOT) {
    setInterval(pilotLoop, AUTO_PILOT_MS);
  }


  /* ═══════════ 6. 左下角的开关 ═══════════ */
  //
  // 「自动航行」开关：点一下开 / 关，**只管自动航行这一件事**，
  // 速度倍率、时间扭曲、自动继续、蛋加速、配额清零全都照常跑。
  //
  // 单独做成一个元素（不塞进 #pc-tools-badge）——那个角标是三个脚本共用的，
  // 每个人都会重写它的 textContent，塞进去会被别的脚本冲掉。

  function renderToggle() {
    const el = document.getElementById('pc-auto-toggle');
    if (!el) return;
    const on = PILOT.enabled;
    el.textContent = on ? '■ 自动航行：开' : '□ 自动航行：关';
    el.title = '点一下切换自动刷地下通道（不影响其它加速功能）';
    el.style.color = on ? '#9fe8ff' : '#7b8798';
    el.style.borderColor = on ? 'rgba(150,230,255,.45)' : 'rgba(150,230,255,.18)';
    el.style.background = on ? 'rgba(8,12,22,.82)' : 'rgba(8,12,22,.5)';
    // 共享角标往上挪一点，别被这个开关挡住
    const badge = document.getElementById('pc-tools-badge');
    if (badge) badge.style.bottom = '32px';
  }

  function ensureToggle() {
    let el = document.getElementById('pc-auto-toggle');
    if (!el) {
      el = document.createElement('button');
      el.id = 'pc-auto-toggle';
      el.type = 'button';
      el.style.cssText = [
        'position:fixed', 'left:6px', 'bottom:6px', 'z-index:2147483001',
        'font:11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace',
        'color:#9fe8ff', 'background:rgba(8,12,22,.72)',
        'border:1px solid rgba(150,230,255,.22)', 'border-radius:6px',
        'padding:3px 7px', 'cursor:pointer', 'opacity:.7',
        'white-space:pre', 'user-select:none',
      ].join(';');
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        PILOT.enabled = !PILOT.enabled;
        PILOT.state = PILOT.enabled ? '待命' : '已暂停';
        renderToggle();
        showBadge();
      });
      (document.body || document.documentElement).appendChild(el);
    }
    renderToggle();
  }

  /* ═══════════ 7. 版本角标 ═══════════ */
  //
  // 扩展和油猴都要手动更新/重新加载，光看「次数有没有变」分不清是「没生效」
  // 还是「跑的是旧版」。这个角标直接告诉你**这个页面实际跑的是哪一版**，
  // 外加已经帮你重置了几次。

  const TOOL_LABEL = '地下通道';
  const TOOL_VERSION = '1.4.2';

  function showBadge() {
    try {
      const reg = (window.__PC_TOOLS__ = window.__PC_TOOLS__ || {});
      const bits = ['v' + TOOL_VERSION];
      if (UNLIMITED_RUNS) bits.push('已重置 ' + resets + ' 次');
      if (BYPASS_SERVER_LIMIT) bits.push('服务端已绕');
      if (ANY_REGION) bits.push('全地区可用' + (linkHeld ? '·已放开' : ''));
      if (healed) bits.push('已修好坏link ×' + healed);
      if (AUTO_PILOT) bits.push('自动航行 ' + (PILOT.enabled ? '开' : '关') + ' · ' + PILOT.runs + ' 趟 · ' + PILOT.state);
      reg[TOOL_LABEL] = bits.join(' · ');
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
        el.addEventListener('click', () => {
          el.remove();
          const t = document.getElementById('pc-auto-toggle');
          if (t) t.remove();
        });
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

  setInterval(showBadge, 1000);
  setInterval(ensureToggle, 1000);

})();
