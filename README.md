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
| **Poke'Catch 加速** | 把游戏自带的 `×1 / ×3` 速度上限提到 **×100 / ×1000 / ×10000**，还能自定义任意倍数 | 战斗动画与探索节奏同步加速 | [查看文档 →](tools/pokecatch-speed/README.md) |

> 每个工具都是独立目录，互不影响，可以单独取用。

---

## 快速开始

### Poke'Catch 加速

游戏原生的速度开关最高只有 `×3`，这个脚本把它提到 **×100 / ×1000 / ×10000**，
默认直接给你开到 **×10000（1w）**；点 `×?` 还能自己填任意倍数（1 – 100000）。

**方式一：油猴脚本（推荐，完整体验）**

1. 浏览器安装 [Tampermonkey](https://www.tampermonkey.net/) 或 [Violentmonkey](https://violentmonkey.github.io/)；
2. 打开下面这个链接，点「安装」：

   ```
   https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-speed/pokecatch-speed.user.js
   ```

3. 刷新 [pokecatch-online.app](https://pokecatch-online.app/)，进入冒险画面。

右下角会多出 **`×100` / `×1000` / `×10000` / `×?`** 四个按钮并自动启用 `×10000`；
点回 `×1` / `×3` 即可降速。

**方式二：免安装（不想装扩展就用这个）**

打开游戏 → `F12` → 「控制台 / Console」→ 粘贴 [`console-snippet.js`](tools/pokecatch-speed/console-snippet.js) 的全部内容 → 回车 → 点「继续」进游戏。

> 免安装版是在页面加载之后才注入的，**战斗动画同样是完整倍数**，但游戏自带的「每帧最多推进一步」限速来不及放开，
> 所以**遭遇频率**会明显低于油猴版。想要完整体验请用方式一。

想换默认档位或加减预设档位：改脚本里的 `TIERS` 与 `DEFAULT_TIER` 两个常量即可。

---

## 目录结构

```
.
├── README.md                       # 你正在看的这份
├── .gitattributes / .gitignore
└── tools/
    └── pokecatch-speed/            # Poke'Catch 加速
        ├── README.md               # 详细文档：原理、安装、验证、坑
        ├── pokecatch-speed.user.js # 油猴脚本（主交付物）
        └── console-snippet.js      # 控制台粘贴版（免安装）
```

---

## 共同约定

- **不改动任何原生函数。** 脚本只碰 `Array.prototype` 上两个方法，不动 `Date` / `performance.now` /
  `setTimeout` / `requestAnimationFrame`，因此目标站点内建的防篡改自检不会记录到任何痕迹。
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
