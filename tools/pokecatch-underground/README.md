# Poke'Catch Online — 地下通道无限次数

站点：https://pokecatch-online.app/
目标：解除地下通道（Souterrain）**每天 8 次**的次数限制，打完自动重置，并且**全自动航行**
（选队 → 一键优化 → 出发 → 领回），可以一直挂机打。

- 开关（全在脚本顶部）：
  - `UNLIMITED_RUNS` —— 客户端每日配额清零
  - `BYPASS_SERVER_LIMIT` —— 服务端超限拦截
  - `AUTO_PILOT` —— 自动航行
  - `AUTO_OPEN_SCREEN` —— 地下画面没开时自动切过去
  - `ANY_REGION` —— 解除「只能用同一地区宝可梦」的限制（全局生效）

> 返回工具箱索引：[hb-Poke-tool](../../README.md)

---

## 每日次数限制在哪（来自 app.9c5cbb99cb.js 的反查，2026-12-23）

限制有**两处**，缺一不可 —— 只改一处是没用的。

### 1. 客户端：存档里的两个字段

```js
CONFIG.UNDERGROUND.PER_DAY = 8            // 每天 8 次（买位置可以 +1，PER_BOUGHT:[1,1,0]）

Z  = () => t.S.under                      // 存档里的 save.under
oa = () => {                              // 取「今天」的配额对象
  const Je = Z(), $a = Ce();               // Ce() = 今天的日期串（Europe/Paris）
  return Je.day !== $a && Object.assign(Je, { day: $a, sent: 0, used: {} }), Je;
}
Be = () => PER_BOUGHT.reduce(...) + PER_DAY   // 今天允许几次
de = () => Math.max(0, Be() - oa().sent)      // 还剩几次
```

出征时客户端会自己加：

```js
const ys = oa(); ys.sent++; for (const ss of Je) ys.used[ss] = 1;
```

出发前的预检里也会拦：

```js
if (!de()) return "Plus d'expédition aujourd'hui.";        // 次数用完
for (const $a of Je) { const lt = L(t.getMon($a)); if (lt) return lt }   // 同一只今天用过了
```

所以只要一直把 `save.under.sent` 清零、`save.under.used` 清空，
界面就一直显示满额，同一支队伍也能反复用。

### 2. 服务端：`under_seed` 这一个 RPC

```js
if (a.Cloud?.underSeed) {
  const ss = await a.Cloud.underSeed({ n: Rs, t: `${hs.key}|${lt}|${[...Je].sort().join(",")}` });
  if (!ss?.local) {                       // ← 只要 local 为真，整段服务端校验就跳过
    if (!ss || ss.wait || !Number.isInteger(ss.n) || ss.n < 0 || typeof ss.s !== "string" || !ss.s) {
      const Os = ss?.wait;
      if (Os === "day") { const Fs = oa(); Fs.sent < Be() && (Fs.sent = Be(), t.save()); }
      return { error: "Toutes les expéditions du jour sont parties : reviens demain." };
    }
    Rs = ss.n, $s = `${ss.n}.${ss.s.slice(0,32)}`;
  }
}
const Us = await U(Ws, hs, lt, $s);       // 本地模拟这一趟
```

服务端超限时返回 `{ wait: "day" }`，客户端就弹「今天的远征都出完了，明天再来」。

**出口**：让 `underSeed` 返回 `{ local: true }`，客户端就会走它**自带的本地/离线路径**
（单机模式、离线模式也是这条路）—— 服务端校验整段被跳过，战斗结果由本地
`Math.random` 决定，跟单机模式完全一样。

### 怎么拦

`underSeed` 最终走的是 Supabase SDK 的 `this.fetch`，而这个 fetch 是
**客户端构造时捕获的全局 fetch**：

```js
// vendor-supabase 里
this.fetch = (e => { let t; return t = e || ("undefined" == typeof fetch ? ... : fetch), (...e) => t(...e) })(r)
```

所以**必须在 document-start 打补丁**（比游戏建 Supabase 客户端早）才拦得到。
油猴脚本和 Chrome 扩展都是 document-start ✓；控制台粘贴是页面加载之后才注入的，
**拦不到服务端这一半**（客户端那半仍然有效）。

拦截方式：包一层 `window.fetch`，只对 URL 里带 `/rpc/under_seed` 的请求，
把响应体里的 `{ wait: "day" }` 换成 `{ local: true }`，其它一律原样放行。

### 怎么拿到「活的」存档对象

游戏保存时：`localStorage.setItem(t.SAVE_KEY, JSON.stringify(b))` —— `b` 就是活的状态。
所以包一层 `JSON.stringify`，把传进来的、长得像存档的那个对象留下来即可
（存档里的 `save.under` 是同一个对象引用，游戏是就地改的）。


---

## 自动航行（v1.1.0）

手动打一次地下通道要点五个地方，很烦：

| 步骤 | 元素 | 说明 |
| :-- | :-- | :-- |
| 1 | `[data-ug-slot="0.0"]` | 点舱位里的空格子 → 打开选队伍面板 `#evt-pick` |
| 2 | `#evt-opt` | 「一键优化」→ 按主题属性自动挑 3 只最强的宝可梦 |
| 3 | `#evt-go .mp-go` | 面板里的「出发」→ **提交队伍 + 出发**（它会自己关掉面板） |
| 4 | `#evt-go .mp-go` 之后可能弹的确认框 | 「仍然派出？」→ 队伍里有宝可梦正在冒险画面战斗时会问 |
| 5 | `[data-ug-take="0"]` | 跑完点「领回」 |

远征结束后舱位回到 idle，但**队伍被清空了**（`Js()` 里 `ne(xe).length = 0`），
所以「出发」按钮是禁用的 → 必须重新走 1~2 步。一轮大约 3 秒。

脚本每 400ms 走一步状态机：

```
确认框(仍然派出 / 太棒了！) → 领回 → 一键优化 → 面板出发 → 打开选队 → 出发 → 进行中 → …
```

### 踩过的坑

- **面板的关闭键是 `[data-evt-close]`**，不是 `[evtClose]`（那是 `dataset` 里的键名，
  当 CSS 选择器用匹配不到任何东西）。
- **面板里的「出发」就是提交动作**，不需要先点关闭再点舱位的「出发」：
  它的点击处理是 `() => { const rt = y.go; G(), rt.run() }` —— `G()` 关闭面板时
  会回调 `y.done()` 把队伍写回舱位，然后 `run()` 出发。
- 队伍里的宝可梦**正在冒险画面里战斗**时，出发前会弹「仍然派出？」，
  自动航行要一并点掉。

### 左下角的开关

页面左下角有个独立的小开关（**不是**那个共用的版本角标）：

```
■ 自动航行：开      ← 点一下变成「□ 自动航行：关」
```

- **只管自动航行这一件事**：关掉之后，速度倍率、全局时间扭曲、自动继续、
  蛋加速、配额清零、服务端拦截**全都照常跑**；
- 关掉时状态机会停在当前那一步，重新打开会接着往下走；
- 也可以在控制台里切：`__PC_UNDER__.pilotEnabled = false / true`。

那个开关做成了**独立元素**（`#pc-auto-toggle`），没塞进 `#pc-tools-badge` ——
版本角标是三个脚本共用的，每个人都会重写它的 `textContent`，塞进去会被别的脚本冲掉。

### 诊断命令

在游戏页面控制台执行：

```js
__PC_UNDER__.lockInfo()
```

会给出：地下选队面板里哪些被锁 + 锁定理由、**「队伍/电脑」页面里的锁定分区**（`.pc-sep`，
标题里就写着原因）、存档里的 link、used 数量、sent、已重置次数。

### 实测

真实站点上跑通：26 秒完成 12 趟，舱位状态在 `idle → run → ko → idle` 之间正常循环，
控制台无报错。角标会显示 `自动航行 开 · N 趟 · <当前状态>`。

开关也验过：关掉之后 6 秒内趟数停在 2（服务端拦截和配额清零照常），
再打开立刻接着跑（7 秒内到 4 趟）。


---

## 地区限制：地下通道可以用任意地区的宝可梦（v1.3.0）

地下通道在 Sinnoh，游戏默认**只收和目标「同一侧」的宝可梦**。哪边算同一侧，
是按存档里的 `link` 字段（交易 / 联机链接）分的：

```js
kr = g => ...                                   // 地区 key → 本家 key
sr = g => kr(g?.reg)                            // 宝可梦的本家 key
wr = (g, Pe) => !k.link || kr(Pe)===k.link.to == (sr(g)===k.link.to)
//                            ↑ 没有 link 的话一律放行
```

也就是说 `link` 把地区分成两半（`link.to` 那一半 / 另一半），
**目标区（Sinnoh）在哪一半，就只能派那一半的宝可梦**。
如果你的宝可梦全是关都的、而 `link.to` 恰好是关都 —— 那就一只都派不出去。

### 做法（v1.4.0 改成全局生效）

把 `link.to` 换成一个谁都不可能等于的哨兵字符串（`__pc_link_mask__`）：
两边的比较都是 false → 判定成「同一侧」→ `can()` 一律放行。

> v1.3.0 只在**地下通道开着的时候**遮罩，所以「队伍/电脑」页面里还是锁着的；
> v1.4.0 改成**全局生效**，两个页面一起解锁。

`can()` 有两个分支，都会被这一招放行：

```js
can(g,"adventure") → Rr(g) = !k.link || ar(g)     // 「队伍/电脑」页面用的
can(g,"region","sinnoh") → wr(g,Ce)                 // 地下通道选队用的
```

### 为什么「队伍/电脑」里看到的是分区而不是格子

被 `can()` 判定的宝可梦**不会渲染成格子**，而是被单独归到一个 `.pc-sep` 分区行里
（标题写着地区名和原因）。所以看起来是「有一批宝可梦不见了/上锁了」。

实测（造一个 `link={from:"kanto",to:"kanto",side:"from"}`，宝可梦全是关都的）：

| | 「队伍/电脑」里的锁定分组 |
| :-- | :-- |
| 遮罩关闭 | **「关都79」** ← 就是你看到的症状 |
| 遮罩开启 | 无 ✓ |

### ⚠️ 存档保护（这步千万别删）

`link` 不只进本地存档，云存档（`SaveWire` 打包）也是从活状态浅拷贝出来的，
所以遮罩值会一起被推上去。v1.4.0 用「字符串哨兵 + 对象回填」两段解决：

1. `JSON.stringify` 之后先看结果里有没有哨兵 —— **平时零开销**；
2. 有才去对象树里把被遮罩的 link 换回原件，再序列化一次。

实测：

```
内存里的 link      : to = "__pc_link_mask__"   ← 临时遮罩
本地存档里的 link  : to = "kanto"               ← 原样
云载荷里的 link    : to = "kanto"               ← 原样，哨兵没漏进去
```

### 诊断命令

在游戏页面控制台执行：

```js
__PC_UNDER__.lockInfo()
```

会给出：地下选队面板里哪些被锁 + 锁定理由、**「队伍/电脑」页面里的锁定分区**（`.pc-sep`，
标题里就写着原因）、存档里的 link、used 数量、sent、已重置次数。

### 实测

造一个 `link = {side:"from", to:"kanto"}`（宝可梦全是关都的），打开选队伍面板：

| | 面板里可选的宝可梦 |
| :-- | :-- |
| 关闭绕过（`ANY_REGION = false`） | **0 只** |
| 开启绕过 | **86 只** |

关掉绕过用的方式：控制台 `__PC_UNDER__.anyRegion = false / true`，或者改脚本里的
`ANY_REGION` 常量。角标里也会显示 `全地区可用·已放开`。


---

## v1.4.1：修掉「登录不了游戏」—— 坏 link 会让游戏载入就崩

### 出了什么事

v1.3.0 的遮罩用的是 `Object.create(link)`：新对象、原型指向原 link。
但 **`JSON.stringify` 只序列化自有属性**，于是存进存档的 link 变成了：

```json
{"to":"kanto"}          ← from / side / at / stash 全没了
```

而游戏载入时（tower 商店的跨边物品搬运）会执行：

```js
k.money = ha.stash.money || 0;
k.items = ha.stash.items || (ha.stash.items = {});   // ← stash 是 undefined → TypeError
```

**每次载入都崩** —— 表现就是「登录不了游戏」（游戏起不来，只能停在登录页）。

### 怎么修

1. **v1.4.0 的遮罩写法本身是对的**（`Object.assign({}, link, ...)` 会把全部字段拷过来），
   所以以后不会再写坏存档；
2. **v1.4.1 加了「坏 link 自动清理」**：载入的时候
   （本地存档的 `JSON.parse`、云存档 `cloud_load` 的响应），
   一旦发现 link 缺 `from`/`side`/`at`/`stash` 里的任何一项，就**直接删掉整个 link**。

   游戏会当成「没有联机链接」：

   - 不会再崩；
   - 而且 `can()` 里 `!k.link` 直接放行 → **地区限制顺带也一起没了**
     （不用再遮罩 `link.to` 了）。

3. 遮罩仍然保留（给 link 健康的号用），并且把 `side` 也固定成 `from`，
   这样 `can()` 的两个分支（地下通道用的 `region` 分支、队伍/电脑用的默认分支）都能放行。
   存档时整个 link 对象会被换回原件，`side` 也一起还原。

### 手动急救（脚本还没装好时用）

游戏页面控制台执行：

```js
const s = JSON.parse(localStorage.getItem('gachamon-save-v1'));
if (s.link && (!s.link.from || !s.link.side || !s.link.at || !s.link.stash)) {
  delete s.link;
  localStorage.setItem('gachamon-save-v1', JSON.stringify(s));
  location.reload();
}
```


---

## v1.4.2：给自动航行加保险丝（修「进副本就卡住」）

用户反馈：装完进入地下通道就卡住。查下来最可能是**自动航行在空转点击**：

- 「自动切到地下通道」如果切不过去（被弹窗挡住、选择器对不上），
  它会每 400ms 点一次导航 → 页面被刷死；
- 点「出发」如果失败（服务端拒绝、队伍有问题），面板一直开着，
  它会一直点「出发」。

v1.4.2 加了四道保险丝：

| 保险丝 | 作用 |
| :-- | :-- |
| `AUTO_OPEN_SCREEN` 默认改成 **false** | 不再自动切屏幕 —— 地下通道你自己开一次就行，自动航行只在里面跑 |
| 同一种点击的最小间隔 1.5 秒 | 「点了没反应」时不会疯狂重复点 |
| **停滞看门狗**：8 秒内页面状态没变化就自动停手 | 死循环的兜底，角标会显示 `已暂停(8秒无进展)` |
| 角标带出最近的提示文案 | 停手时能直接看出是哪一步被游戏拒绝了 |

角标长这样：

```
地下通道 v1.4.2 · 已重置 12 次 · 服务端已绕 · 全地区可用 · 自动航行 开 · 7 趟 · 进行中
```

想恢复自动切屏幕，把脚本里的 `AUTO_OPEN_SCREEN` 改成 `true` 就行（有看门狗兜底）。

---

## 用法

### A. Chrome 扩展（推荐）

仓库里带了一个打包好的 Chrome 扩展（MV3）：

```
tools/pokecatch-underground/extension/
```

1. 打开 `chrome://extensions/` → 右上角开 **「开发者模式」**；
2. 点 **「加载已解压的扩展程序」**；
3. 选中 `tools/pokecatch-underground/extension` 这个文件夹；
4. 打开 <https://pokecatch-online.app/>，进地下通道看看。

### B. Tampermonkey / Violentmonkey

1. 装扩展（Tampermonkey 或 Violentmonkey）；
2. 打开下面这个链接，点「安装」：

   ```
   https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-underground/pokecatch-underground.user.js
   ```

3. 刷新 https://pokecatch-online.app/ 。

### 怎么确认生效了

页面左下角有个版本角标，会显示：

```
地下通道 v1.3.0 · 已重置 N 次 · 服务端已绕 · 全地区可用·已放开 · 自动航行 开 · N 趟 · 出发
```

也可以在控制台执行：

```js
__PC_UNDER__.state.under      // { day, sent, used, ... }  ← sent 一直是 0
__PC_UNDER__.resets           // 已经帮你重置了几次
__PC_UNDER__.fetchPatched     // 服务端拦截有没有装上（true 才是对的）
```

---

## ⚠️ 你需要知道的事

- **这是在客户端绕过服务端的次数判定。** 服务端并不知道你超了，
  存档照常上传。理论上官方可以通过别的信号发现异常使用，
  所以：**别拿主号去干这个**，或者至少别把「一天打几百趟」当成常态。
- 走 `{ local: true }` 之后，战斗结果由**本地 `Math.random`** 决定
  （和单机/离线模式一样），不再是服务端出种子的那条路。
- 游戏本身是留了正路的：地下通道的「位置」可以用**Éclats** 买，
  每买一个位置 `PER_BOUGHT` 就 +1，三位置全买 = 每天 11 次。
  想稳一点的话，正路比这个省心。
- 本工具**没有改动** `Date` / `performance.now` / `setTimeout` / `requestAnimationFrame`，
  游戏的防篡改自检不会记录到任何东西。

---

## 已验证（真实站点实测，2026-12-23）

- 工具装上后无报错；`__PC_UNDER__.fetchPatched === true`；
- 客户端配额清零：手动把 `under.sent = 8`、`under.used = {m1,m2,m3}` 写进去，
  600ms 后变成 `sent = 0`、`used = {}`（重置计数同步 +1）；
- 服务端拦截：用一个假的 fetch 模拟 `{ wait: "day" }` 响应，
  走一遍 `/rpc/under_seed` 拿回来的是 `{ local: true }`（状态码 200）；
  同一个假 fetch 上的**其它 RPC 和普通请求都原样放行**，没有误伤。

> 完整跑通一次「8 次打满 → 服务端拒绝 → 绕过后继续打」，
> 需要一个已登录、有「森林徽章」和空余位置的号 —— 测试环境里没有这样的号，
> 所以这一段留给装上之后自己确认。

---

## 文件

| 文件 | 说明 |
|---|---|
| `pokecatch-underground.user.js` | Tampermonkey / Violentmonkey 脚本 |
| `extension/` | Chrome 扩展版（同一份逻辑） |
