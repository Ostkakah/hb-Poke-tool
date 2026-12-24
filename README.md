<div align="center">

# hb-Poke-tool

**宝可梦网页小工具箱**

把浏览器里的小游戏改得更顺手一点 —— 目前收录 Poke'Catch Online 的三个增强脚本。

[工具列表](#工具列表) · [一键安装](#一键安装三个脚本) · [每个脚本干什么](#每个脚本干什么) · [目录结构](#目录结构)

</div>

---

## 工具列表

| 工具 | 一句话说明 | 效果 | 详情 |
| :-- | :-- | :-- | :-- |
| **Poke'Catch 加速** | 把游戏自带的 `×1 / ×3` 速度上限提到 **×1000000**，1 – 1000000 倍任意可调；另含**地下通道 1w 倍** | 战斗动画、探索节奏与地下通道同步加速 | [查看文档 →](tools/pokecatch-speed/README.md) |
| **Poke'Catch 蛋快速孵化** | 把孕育屋的孵化时间与下蛋冷却加速 **100000 倍**（4 小时 → 约 0.14 秒），并自动孵化 | 蛋秒孵，下蛋不再排队 | [查看文档 →](tools/pokecatch-egg-fast/README.md) |
| **Poke'Catch 地下通道无限次数** | 解除地下通道**每天 8 次**的次数限制，打完自动重置；解除**只能用同一地区宝可梦**的限制；并可**全自动航行**（选队 → 一键优化 → 出发 → 领回） | 地下通道可以一直挂机打 | [查看文档 →](tools/pokecatch-underground/README.md) |

> 每个工具都是独立目录，互不影响，可以单独取用。
> **三个都要装的话，就装下面那三条**（少了哪个，哪个功能就没有）。

---

## 一键安装（三个脚本）

先装 [Tampermonkey](https://www.tampermonkey.net/) 或
[Violentmonkey](https://violentmonkey.github.io/)，然后**分别**点开下面三个链接，
每个都会弹出「安装」页面，装完一个再装下一个：

**① 加速（战斗动画 / 探索节奏 / 地下通道 1w 倍）**

```
https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-speed/pokecatch-speed.user.js
```

**② 蛋快速孵化（4 小时 → 0.14 秒，自动点蛋）**

```
https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-egg-fast/pokecatch-egg-fast.user.js
```

**③ 地下通道无限次数（解除每天 8 次的限制）**

```
https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-underground/pokecatch-underground.user.js
```

装完**刷新** [pokecatch-online.app](https://pokecatch-online.app/)，
页面左下角会出现角标，三个都在的话长这样：

```
加速 v1.12.0 · 地下 STEP_MS=0.28
蛋加速 v1.5.0 · 自动点12
地下通道 v1.4.0 · 已重置 3 次 · 服务端已绕 · 全地区可用 · 自动航行 开 · 12 趟 · 出发
```

角标下面还有一个独立的开关 `■ 自动航行：开`，点一下就暂停自动刷地下通道
（其它加速功能不受影响）。

**少了哪一行，就是那个脚本没装上 / 没更新成功。**

### 不想用油猴？用 Chrome 扩展

仓库里每个工具都带了一个打包好的 Chrome 扩展（MV3，不依赖油猴、不依赖 CDN，
装一次就一直生效）：

```
chrome://extensions/  →  右上角开「开发者模式」  →  「加载已解压的扩展程序」
```

分别选中这三个文件夹：

```
tools/pokecatch-speed/extension
tools/pokecatch-egg-fast/extension
tools/pokecatch-underground/extension
```

> 扩展改完源码后要回 `chrome://extensions/` 点一下「重新加载 / Reload」才生效。

---

## 每个脚本干什么

### ① Poke'Catch 加速

游戏原生的速度开关最高只有 `×3`，这个脚本把它提到 **×1000000**，
默认直接给你开到 **×1000**；点 `×?` 还能自己填 1 – 1000000 之间的任意倍数（上限可到 `×1M`）。

它一共做了四件事：

| 做什么 | 原理 | 效果 |
| :-- | :-- | :-- |
| **放开速度上限** | 游戏把合法速度写死在 `CONFIG.SPEEDS = [1, 4]`，`speed()` 会把超出的值夹回 4。脚本让 `SPEEDS.includes(N)` 对任意正整数都返回 true | 右下角多出 `×100 / ×1k / ×10k / ×100k / ×1M / ×?`，整场战斗与探索节奏按倍数走 |
| **全局时间扭曲 ×10** | 战斗序列里有一批延时**根本没走倍率**（`await G(500)`、`await G(1e3)`），倍率开到 10000 也照等不误。脚本把所有定时器延时除以 10 | 同样 9 秒里战斗消息从 23 条变成 89 条；最长空档 2687ms → 774ms |
| **自动继续** | 遭遇 / 传说动画结尾的「点击继续」和新捕获的「太棒了！」都要手动点 | 自动点掉（只点文案完全一致的，不碰选初始宝可梦、领礼物这些要做决定的弹窗） |
| **地下通道 1w 倍** | 地下是另一套计时：派遣队伍的推进按 `CONFIG.UNDERGROUND.STEP_MS = 2800`（每层 2.8 秒），矿坑交互又是写死的 sleep | 每层 0.28ms，地下秒回；地下面板开着时动画按 1w 倍缩放 |

**装法**：油猴点上面 ① 的链接，或扩展选 `tools/pokecatch-speed/extension`。
也有免安装版（控制台粘贴 `console-snippet.js`），但它注入得晚，
**令牌桶限速和地下那部分都吃不到**，要完整体验请用油猴或扩展。

想换默认档位或加减预设档位：改脚本里的 `TIERS` 与 `DEFAULT_TIER` 两个常量即可。

### ② Poke'Catch 蛋快速孵化

孕育屋的四个小时来自 `CONFIG.PENSION` 里的两个常量：`HATCH_MIN: 240`（孵化时间）和
`EGG_MIN: 240`（下蛋冷却）。这个工具把两个都**加速 100000 倍** → 约 0.14 秒，
并**自动点掉已就绪的蛋**（只点蛋，不会碰住户旁边的「Récupérer」）。

装完刷新游戏页面进孕育屋：之前下的蛋会立刻变成可孵化状态，脚本会自动点掉；
新下的蛋 0.14 秒就孵好，下蛋冷却也只剩 0.14 秒。
倍数在脚本开头的 `HATCH_SPEED` / `EGG_SPEED` 里改。

> ⚠️ 这个工具**必须 `document-start` 运行**（扩展和油猴脚本都满足）——
> 游戏在启动时会深度冻结配置，加载完再注入就来不及了，所以没有免安装版。

### ③ Poke'Catch 地下通道无限次数 + 自动航行

地下通道（Souterrain）默认每天只能出发 8 次（买位置可以 +1），打完就得等第二天。
这个工具做三件事：

1. **客户端**：每 250ms 把存档里的 `save.under.sent`（今天已用次数）和
   `save.under.used`（今天用过的宝可梦）清零 → 界面永远显示满额，同一支队伍能反复用；
2. **服务端**：拦下 `under_seed` 这个 RPC 的响应，把「今天已经满了」(`{wait:"day"}`)
   换成 `{local:true}` → 游戏走它自带的本地/离线路径，服务端校验整段跳过；
3. **地区限制解除**（v1.4.0）：地下通道和「队伍/电脑」页面默认只认「和目标同一侧」的宝可梦
   （按存档里的 `link` 字段分区），这个工具把 `link.to` 换成哨兵值 → 任意地区的宝可梦都能用；
   存档时会把 link 原样写回（本地存档和云存档都覆盖），不会写坏。
4. **自动航行**（v1.1.0）：一键完成
   `打开选队 → 一键优化 → 出发 → 确认派出 → 等跑完 → 领回`，
   每 400ms 走一步状态机，可以一直挂机。实测 26 秒跑完 12 趟。
   页面**左下角有个开关**（`■ 自动航行：开`）可以随时暂停 / 恢复 ——
   **只影响自动航行这一个功能**，速度倍率、时间扭曲、蛋加速那些照常跑。

装完刷新游戏页面。页面左下角的角标会显示
`地下通道 v1.0.0 · 已重置 N 次 · 服务端已绕`。

> ⚠️ 这是**在客户端绕过服务端的次数判定**：服务端并不知道你超了，存档照常上传。
> 理论上官方能从别的信号发现异常使用，**建议别拿主号去干这个**。
> 游戏本身有正路：地下通道的位置可以用 Éclats 买，每买一个每天 +1 次。
> 详细说明见 [详细文档 →](tools/pokecatch-underground/README.md)。

---

## 怎么确认「装的是哪一版」

扩展和油猴都需要**手动更新**（扩展要点「重新加载 / Reload」，油猴要等它自己检查更新），
光看「有没有变快」分不清是「没生效」还是「跑的是旧版」。

所以每个脚本都会在**页面左下角挂一个角标**，直接写出这个页面实际加载的版本：

```
加速 v1.12.0 · 地下 STEP_MS=0.28
蛋加速 v1.5.0 · 自动点12
地下通道 v1.4.0 · 已重置 3 次 · 服务端已绕 · 全地区可用 · 自动航行 开 · 12 趟 · 出发
```

角标下面还有一个独立的开关 `■ 自动航行：开`，点一下就暂停自动刷地下通道
（其它加速功能不受影响）。

- 蛋加速后面的「自动点 N」是自动孵化点了多少下 —— 数字不动就说明它在跑但没点到东西。
- 加速后面的「地下 STEP_MS=0.28」是地下 CONFIG 补丁的成果（每层 0.28ms）。
  显示「**地下 未生效**」说明那个补丁没触发（多半不是 document-start 注入的）。
- 点一下角标可以把它隐藏。角标上的版本对不上，就是没更新成功。

控制台里也能查状态：

```js
__PC_SPEED__          // 加速：{ patched, stepMs, wallMs, screenActive, scale }
__PC_UNDER__          // 地下通道：{ state, resets, fetchPatched }
```

---

## 目录结构

```
.
├── README.md                       # 你正在看的这份
├── .gitattributes / .gitignore
└── tools/
    ├── pokecatch-speed/            # Poke'Catch 加速
    │   ├── README.md               # 详细文档：原理、安装、验证、坑
    │   ├── pokecatch-speed.user.js # 油猴脚本（主交付物）
    │   ├── console-snippet.js      # 控制台粘贴版（免安装）
    │   └── extension/              # Chrome 扩展版（同一份逻辑）
    │       ├── manifest.json
    │       ├── speed.js            # 由 build.mjs 自动生成，勿手改
    │       ├── inject.js           # 兜底注入
    │       ├── build.mjs           # 从 .user.js 重新生成 speed.js
    │       ├── make-icons.mjs      # 重新生成图标
    │       └── icons/
    ├── pokecatch-egg-fast/         # Poke'Catch 蛋快速孵化
    │   ├── README.md               # 详细文档：原理、安装、验证、坑
    │   ├── pokecatch-egg-fast.user.js # 油猴脚本（主交付物）
    │   └── extension/              # Chrome 扩展版（同一份逻辑）
    │       ├── manifest.json
    │       ├── egg.js              # 由 build.mjs 自动生成，勿手改
    │       ├── inject.js           # 兜底注入
    │       ├── build.mjs           # 从 .user.js 重新生成 egg.js
    │       ├── make-icons.mjs      # 重新生成图标
    │       └── icons/
    └── pokecatch-underground/       # Poke'Catch 地下通道无限次数
        ├── README.md               # 详细文档：原理、安装、验证、坑
        ├── pokecatch-underground.user.js # 油猴脚本（主交付物）
        └── extension/              # Chrome 扩展版（同一份逻辑）
            ├── manifest.json
            ├── under.js            # 由 build.mjs 自动生成，勿手改
            ├── inject.js           # 兜底注入
            ├── build.mjs           # 从 .user.js 重新生成 under.js
            ├── make-icons.mjs      # 重新生成图标
            └── icons/
```

---

## 共同约定

- **加速脚本**改的是 `Array.prototype` 上的两个方法（`includes` / `map`）、
  `Element.prototype.animate`（把写死的动画时长也按倍数缩放）、
  以及 `window.setTimeout` / `setInterval`（时间扭曲）。
  **不动** `Date` / `Date.now` / `performance.now` / `requestAnimationFrame`，
  所以目标站点内建的防篡改自检不会记录到任何痕迹。
- **蛋加速脚本只包了一层 `Object.freeze`**（在游戏冻结配置的那一刻把孵化时长改小），
  同样不碰任何计时函数，也不直接改存档里的时间戳。
- **地下通道脚本**会读存档里的 `save.under` 并把每日计数清零，
  另外会拦截 `under_seed` 这一个 RPC 的响应 —— 它**不伪造请求，也不发任何请求**，
  只是把服务端返回的「今天满了」换成本地模式（游戏自带的离线路径）。
- **不碰目标站点的其它数据。** 所有改动都发生在浏览器本地。
- **版本号写在脚本头部**（`@version`），油猴会自动检查更新（仓库里已配好 `@updateURL`）。
- 三个脚本可以一起装：它们各自包一层 `Object.freeze`，链条是叠着的
  （蛋 → 加速 → 原函数），互不冲突。

---

## 免责声明

本仓库收录的是对第三方网页游戏客户端的本地增强脚本，**与 Poke'Catch 官方没有任何关系**，
Pokémon 及相关名称的商标属于 Nintendo / Game Freak / Creatures。

使用前请自行确认目标游戏的用户协议是否允许此类行为，并仅在你有权访问的账号上使用。
作者不对因使用本仓库内容导致的任何后果承担责任。

---

## License

尚未指定 License —— 如果你想开源使用，请先补一个 `LICENSE` 文件（MIT / GPL 等）。
在补上之前，默认保留所有权利。
