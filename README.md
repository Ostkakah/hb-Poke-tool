<div align="center">

# hb-Poke-tool

**宝可梦网页小工具箱**

把浏览器里的小游戏改得更顺手一点 —— 目前收录 Poke'Catch Online 的加速脚本。

[工具列表](#工具列表) · [快速开始](#快速开始) · [目录结构](#目录结构)

</div>

---

## 工具列表

| 工具 | 一句话说明 | 效果 | 详情 |
| :-- | :-- | :-- | :-- |
| **Poke'Catch 加速** | 把游戏自带的 `×1 / ×3` 速度上限提到 **×1000000**，1 – 1000000 倍任意可调；另含**地下通道 1w 倍** | 战斗动画、探索节奏与地下通道同步加速 | [查看文档 →](tools/pokecatch-speed/README.md) |
| **Poke'Catch 蛋快速孵化** | 把孕育屋的孵化时间与下蛋冷却加速 **100000 倍**（4 小时 → 约 0.14 秒），并自动孵化 | 蛋秒孵，下蛋不再排队 | [查看文档 →](tools/pokecatch-egg-fast/README.md) |
| **Poke'Catch 地下通道无限次数** | 解除地下通道**每天 8 次**的次数限制，打完自动重置 | 地下通道可以一直打 | [查看文档 →](tools/pokecatch-underground/README.md) |

> 每个工具都是独立目录，互不影响，可以单独取用。

---

## 快速开始

### Poke'Catch 加速

游戏原生的速度开关最高只有 `×3`，这个脚本把它提到 **×1000000**，
默认直接给你开到 **×1000**；点 `×?` 还能自己填 1 – 1000000 之间的任意倍数（上限可到 `×1M`）。

**方式一：Chrome 扩展（推荐，不想装油猴就选这个）**

仓库里带了打包好的扩展，`chrome://extensions/` → 开「开发者模式」→ 「加载已解压的扩展程序」→
选中 [`tools/pokecatch-speed/extension`](tools/pokecatch-speed/extension) 文件夹即可。

**方式二：油猴脚本（效果一样）**

1. 浏览器安装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)；
2. 打开下面这个链接，点「安装」：

   ```
   https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-speed/pokecatch-speed.user.js
   ```

3. 刷新 [pokecatch-online.app](https://pokecatch-online.app/)，进入冒险画面。

右下角会多出 **`×100` / `×1k` / `×10k` / `×100k` / `×1M` / `×?`** 几个按钮并自动启用 `×1000`；
另外还带 **全局时间扭曲 ×10**（把游戏里没走倍率的那批延时也加速）、**自动点掉「点击继续」**
和 **地下通道 1w 倍加速**（地下有派遣队伍与矿坑交互两套计时，都跟冒险画面的倍率无关，单独处理）。
点回 `×1` / `×3` 即可降速。

**方式三：免安装（不想装扩展就用这个）**

打开游戏 → `F12` → 「控制台 / Console」→ 粘贴 [`console-snippet.js`](tools/pokecatch-speed/console-snippet.js) 的全部内容 → 回车 → 点「继续」进游戏。

> 免安装版是在页面加载之后才注入的，**战斗动画同样是完整倍数**，但游戏自带的「每帧最多推进一步」限速来不及放开，
> 所以**遭遇频率**会明显低于油猴版。想要完整体验请用方式一。

想换默认档位或加减预设档位：改脚本里的 `TIERS` 与 `DEFAULT_TIER` 两个常量即可。

> **v1.5.0 修复**：v1.4.0 的档位按钮其实一直把速度写回 `4`（×3），所以看着像完全没生效。
> 原因是复制了游戏的速度处理器，而那个处理器的闭包捕获的是它自己那个按钮。
> 细节见 [详细文档 →](tools/pokecatch-speed/README.md#️-v150修掉脚本点了没反应的真凶2026-12-19)。

---

### Poke'Catch 蛋快速孵化

孕育屋的四个小时来自 `CONFIG.PENSION` 里的两个常量：`HATCH_MIN: 240`（孵化时间）和
`EGG_MIN: 240`（下蛋冷却）。这个工具把两个都**加速 100000 倍** → 约 0.14 秒，
并**自动点掉已就绪的蛋**（只点蛋，不会碰住户旁边的「Récupérer」）。

**方式一：Chrome 扩展（推荐）**

`chrome://extensions/` → 开「开发者模式」→ 「加载已解压的扩展程序」→ 选中
[`tools/pokecatch-egg-fast/extension`](tools/pokecatch-egg-fast/extension) 文件夹。

**方式二：油猴脚本**

```
https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-egg-fast/pokecatch-egg-fast.user.js
```

装好后**刷新**游戏页面进孕育屋：之前下的蛋会立刻变成可孵化状态，脚本会自动点掉；
新下的蛋 0.14 秒就孵好，下蛋冷却也只剩 0.14 秒。
倍数在脚本开头的 `HATCH_SPEED` / `EGG_SPEED` 里改。

> ⚠️ 这个工具**必须 `document-start` 运行**（扩展和油猴脚本都满足）——
> 游戏在启动时会深度冻结配置，加载完再注入就来不及了，所以没有免安装版。

---

### Poke'Catch 地下通道无限次数

地下通道（Souterrain）默认每天只能出发 8 次（买位置可以 +1），打完就得等第二天。
这个工具把每日配额一直清零，并且拦掉服务端的「今天已经满了」判定，可以一直打。

**方式一：Chrome 扩展（推荐）**

`chrome://extensions/` → 开「开发者模式」→ 「加载已解压的扩展程序」→
选中 [`tools/pokecatch-underground/extension`](tools/pokecatch-underground/extension) 文件夹。

**方式二：油猴脚本**

```
https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-underground/pokecatch-underground.user.js
```

装完刷新游戏页面。页面左下角的角标会显示
`地下通道 v1.0.0 · 已重置 N 次 · 服务端已绕`。

> ⚠️ 这是**在客户端绕过服务端的次数判定**：服务端并不知道你超了，存档照常上传。
> 理论上官方能从别的信号发现异常使用，**建议别拿主号去干这个**。
> 详细说明见 [详细文档 →](tools/pokecatch-underground/README.md)。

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
    └── pokecatch-egg-fast/         # Poke'Catch 蛋快速孵化
        ├── README.md               # 详细文档：原理、安装、验证、坑
        ├── pokecatch-egg-fast.user.js # 油猴脚本（主交付物）
        └── extension/              # Chrome 扩展版（同一份逻辑）
            ├── manifest.json
            ├── egg.js               # 由 build.mjs 自动生成，勿手改
            ├── inject.js            # 兜底注入
            ├── build.mjs            # 从 .user.js 重新生成 egg.js
            ├── make-icons.mjs       # 重新生成图标
            └── icons/
```

---

## 怎么确认「装的是哪一版」

扩展和油猴都需要**手动更新**（扩展要点「重新加载 / Reload」，油猴要等它自己检查更新），
光看「有没有变快」分不清是「没生效」还是「跑的是旧版」。

所以两个脚本都会在**页面左下角挂一个角标**，直接写出这个页面实际加载的版本：

```
加速 v1.11.0
蛋加速 v1.5.0 · 自动点12
```

蛋加速那行后面的「自动点 N」是自动孵化点了多少下 —— 数字不动就说明它在跑但没点到东西。

点一下角标可以把它隐藏。角标上的版本对不上，就是没更新成功。

## 共同约定

- **不改动任何原生计时函数。** 加速脚本只碰 `Array.prototype` 上的两个方法，外加
  `Element.prototype.animate`（把写死的动画时长也按倍数缩放），
  不动 `Date` / `Date.now` / `performance.now` / `setTimeout` / `setInterval` /
  `requestAnimationFrame`，因此目标站点内建的防篡改自检不会记录到任何痕迹。
- **蛋加速脚本只包了一层 `Object.freeze`**（在游戏冻结配置的那一刻把孵化时长改小），
  同样不碰任何计时函数，也不直接改存档里的时间戳。
- **不碰目标站点的数据。** 所有改动都发生在浏览器本地，不读写站点的存档、不伪造任何请求。
- **版本号写在脚本头部**（`@version`），油猴会自动检查更新（仓库里已配好 `@updateURL`）。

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
