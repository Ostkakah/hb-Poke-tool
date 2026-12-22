# Poke'Catch Online — 蛋快速孵化

站点：https://pokecatch-online.app/
目标：把孕育屋的**孵化时间**和**下蛋冷却**加速 **100000 倍**（4 小时 → 约 0.14 秒），并**自动点掉已就绪的蛋**。

> 返回工具箱索引：[hb-Poke-tool](../../README.md)

## 结论先说

孕育屋的四个小时其实来自 `CONFIG.PENSION` 里的两个常量：

| 常量 | 原值 | 含义 |
|---|---|---|
| `HATCH_MIN` | `240`（分钟） | **孵化时间** —— 蛋下好后多久能孵出来 |
| `EGG_MIN` | `240`（分钟） | **下蛋冷却** —— 两次下蛋之间要隔多久 |

游戏逻辑（`app.2c1dc664ea.js`）：

```js
// 下蛋
{ laidAt: now, hatchAt: now + HATCH_MIN * 60_000 }

// 是否可孵化
const ready = now >= egg.hatchAt;

// 下蛋冷却
const cool = 有可下蛋的家长 ? EGG_MIN * 60_000 : 0;

// 载入时的状态迁移（每次加载都会跑，没有版本门槛）
for (const egg of g.pension?.eggs || [])
  if (egg.laidAt != null)
    egg.hatchAt = Math.min(egg.hatchAt, egg.laidAt + PENSION.HATCH_MIN * 60_000);
```

最后那段迁移很关键：**孵化时刻永远等于 `laidAt + HATCH_MIN`**。
把 `HATCH_MIN` 调小，之前下的蛋在下次加载时也会被拉回 —— 4 小时前下的蛋会立刻变成可孵化状态。

## 障碍与对策

`CONFIG` 在启动时被**深度冻结**：

```js
const $a = ["CONFIG", "TYPES", ...];
function Bt() {
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return;   // 本地不封
  const D = xe => {
    if (xe && typeof xe == "object" && !Object.isFrozen(xe)) {
      Object.freeze(xe);
      for (const Se of Object.values(xe)) D(Se);
    }
  };
  for (const xe of $a) D(a[xe]);
  ...
}
```

对策是**抢在冻结之前改**：包一层 `Object.freeze`，它被调用到 `CONFIG` 时顺手把
`PENSION.HATCH_MIN` / `PENSION.EGG_MIN` 改掉，再交还原函数冻结。
写入发生在冻结之前，所以冻结不会把它们改回去；`CONFIG.PENSION` 被递归冻结时值已经改好了。

> ⚠️ **必须 `document-start` 运行。** 封禁函数 `Bt()` 是在 bundle 脚本执行时**同步**调用的
> （IIFE 末尾的 `Xa()` 里，`Xa()` 是 async，`await` 之前的部分同步执行）。
> 页面加载完之后再注入就来不及了 —— 所以本工具**只有油猴脚本版**，没有控制台粘贴版。

## 用法

### A. Chrome 扩展（推荐，不想装油猴就选这个）

仓库里带了打包好的扩展，`chrome://extensions/` → 开「开发者模式」→ 「加载已解压的扩展程序」→
选中 [`extension`](./extension) 文件夹即可。详见 [扩展版说明 →](extension/README.md)。

### B. Tampermonkey / Violentmonkey

1. 装扩展（Tampermonkey 或 Violentmonkey）。
2. 打开下面这个链接，点「安装」：

   ```
   https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-egg-fast/pokecatch-egg-fast.user.js
   ```

3. **刷新** https://pokecatch-online.app/ ，进孕育屋。

刷新那一刻，状态迁移会用新的 `HATCH_MIN` 重算每颗蛋的孵化时刻：
原来要 4 小时的蛋会立刻变成「可孵化」，点一下就出来。

### 调整数值

改脚本开头的常量：

```js
const HATCH_SPEED = 100000;  // 孵化时间加速倍数
const EGG_SPEED = 100000;    // 下蛋冷却加速倍数
const AUTO_HATCH = true;     // 自动点掉已就绪的蛋
```

脚本除的是**游戏当前的值**（不是写死 240），所以游戏哪天改了基准也照样对得上：

| 倍数 | 孵化 / 下蛋冷却实际时长 |
|---|---|
| 1（不加速） | 4 小时 |
| 100 | 约 2.4 分钟 |
| 1000 | 约 14.4 秒 |
| 10000 | 约 1.44 秒 |
| **100000（默认）** | **约 0.14 秒** |

想让下蛋冷却保持原样，把 `EGG_SPEED` 填 `1` 即可；
想让下蛋没那么频繁，把 `EGG_SPEED` 填 `1000`（14.4 秒）即可。

### 自动孵化

蛋就绪后，孕育屋里的按钮长这样：

```
<button class="pen-egg ready" data-egg="{uid}">…</button>          ← 已就绪，可点
<button class="pen-egg "      data-egg="{uid}" disabled>…</button>  ← 没到时间
```

**游戏只在重绘时给 `.ready` 的蛋绑 onclick**
（`za.querySelectorAll(".pen-egg.ready").forEach(et => et.onclick = () => Te(et))`），
而重绘的节奏是 5 秒（app 框架 `er(I, 5e3)` → `pensionTick()` → 屏幕 `tick()` → `Ue()`）。

所以脚本每 60ms 扫一遍 `#pen-eggs .pen-egg.ready` 并点掉 —— 点一下就是孵化
（`Te()` → 服务器 `openEgg` 确认 → 客户端 `hatchEgg`：生成宝可梦、蛋从列表移除、
`stats.hatched++`），随后弹的图鉴卡点「太棒了！」关掉即可（加速脚本的
`AUTO_CONTINUE` 会自动点）。

> ⏱ **节奏下限是那 5 秒重绘**：倍率调到多少都不影响它 —— 蛋会「已就绪」，但要等
> 下一次重绘才被标出来。装了**加速脚本**的话，它的 `TIME_WARP ×10` 会把那个 5 秒
> 定时器一起缩到 0.5 秒，孵化节奏就跟着上去了。

> 🌐 **孵化要服务器点头**：`Te()` 第一步是 `openEgg` 的服务器调用，服务器确认这蛋
> 能孵了才会真正孵化。如果服务器那边的存档还没同步（`hatchAt` 还是旧的 4 小时），
> 会弹「Encore un instant : réessaie dans quelques minutes.」——
> 看到这条就说明服务器还没同步，等几秒或手动存一次档即可。

> ⚠️ **只点蛋，不碰「Récupérer」**：
> 孕育屋的住户（拿来配种的那几只）旁边有个「Récupérer」按钮，点了会把它们从
> 孕育屋收回电脑 —— 等于拆了你的配种队伍。选择器只匹配 `.pen-egg.ready`，
> 不会碰到它。

```js
document.querySelectorAll('#pen-eggs .pen-egg.ready').forEach((b) => { if (!b.disabled) b.click(); });
```

## 怎么确认装的是哪一版

页面**左下角**有个角标，写着这个页面实际加载的版本：

```
蛋加速 v1.5.0 · 自动点12
```

后半段的「自动点 N」是**自动孵化点了多少下**（点 ≠ 一定孵成功，服务器可能拒绝，
那种情况会弹「Encore un instant…」并在下个周期重试）。数字不动说明自动孵化没在跑。

- 角标显示 `v1.4.0` → 跑的是最新版，孵化时间 0.144 秒；
- 显示更旧的版本 → 没更新成功：扩展要点「重新加载 / Reload」，油猴建议**删掉旧脚本重新装**
  （raw 链接：<https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-egg-fast/pokecatch-egg-fast.user.js>）。

## 已知副作用

- 蛋会很快孵出来，孕育屋基本变成「无限下蛋 → 秒孵」；原本 4 小时一颗的产出节奏没有了。
- 孵出来的宝可梦仍按游戏原本的规则随机（`SHINY_RATE: 1/512` 等），脚本没有改动任何抽卡概率。
- `EGG_MIN` 同时影响「下一颗蛋的进度条」（`egg / eggGoal`）：游戏在检测到目标值变化时会按比例
  重算进度（`y.egg = Math.min(y.egg * newGoal / oldGoal, newGoal)`），所以进度条不会卡住或错乱。
- 存档里的 `laidAt` / `hatchAt` 时间戳由游戏自己写，脚本没有直接改存档内容。

## 已验证

- 补丁逻辑在页面里实测：模拟游戏的深冻结流程后，`CONFIG.PENSION.HATCH_MIN` 变成 `1`，
  同时 `CONFIG` 与 `CONFIG.PENSION` 依旧被正常冻结（游戏的完整性假设不受影响）；
- 用同一条迁移公式推算（100000 倍时 `HATCH_MIN` = 240 ÷ 100000 = 0.0024 分钟 = 0.144 秒）：
  4 小时前下的蛋 → `hatchAt` 落在 14400 秒前 → **立刻可孵化**；
  新下的蛋 → 0.144 秒后可孵化；下蛋冷却同样缩到 0.144 秒；
- 自动孵化：在真实页面上用假的「就绪蛋」按钮验过 —— 就绪的会被点掉，没到时间的
  （`disabled`）不会被点，无报错；同一颗蛋 1.2 秒内不重复点（服务器没同步时会回错误提示）；
  不会碰住户旁边的「Récupérer」；
- 界面结构在真实站点上核对过：`[data-pen-tab="egg"]`（孵化器标签）与
  `#pen-eggs` 都存在，蛋按钮的 class 确实是 `pen-egg ready` / `pen-egg` + `disabled`；
- 重复触发冻结不会二次相除（`WeakSet` 去重），倍数不会被越除越小。

## 文件

| 文件 | 说明 |
|---|---|
| `pokecatch-egg-fast.user.js` | Tampermonkey / Violentmonkey 脚本（唯一可用的形式） |
