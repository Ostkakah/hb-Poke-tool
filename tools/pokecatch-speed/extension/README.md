# Poke'Catch 加速 — Chrome 扩展版

不想装 Tampermonkey？直接把这个文件夹当扩展装进 Chrome 就行。

和油猴版是同一份代码（`speed.js` 由 `build.mjs` 从
[`../pokecatch-speed.user.js`](../pokecatch-speed.user.js) 生成），效果一致，
而且**不依赖油猴的更新机制**，装一次就一直生效。

---

## 安装（Chrome / Edge 都可以）

1. 打开 `chrome://extensions/`（Edge 是 `edge://extensions/`）；
2. 右上角打开 **「开发者模式 / Developer mode」** 开关；
3. 点左上角 **「加载已解压的扩展程序 / Load unpacked」**；
4. 选中这个文件夹：

   ```
   C:\Users\fjhb\.zcode\workspace\d86cafb6-c00d-4c5a-ae4e-9367dae8dab9\tools\pokecatch-speed\extension
   ```

   > 只要选到 `extension` 这一层就行（里面有 `manifest.json`）。
   > 仓库里没有这个文件夹的话，先跑一遍 `node build.mjs` 生成 `speed.js`。

5. 装好后扩展列表里会出现一个黄色闪电图标的 **「Poke'Catch 加速」**；
6. 打开 <https://pokecatch-online.app/>，进冒险画面，
   右下角应该多出 `×100` / `×1k` / `×10k` / `×100k` / `×1M` / `×?`，并自动切到 `×1000`。

### 验证装上了没有

在游戏页面的 `F12` 控制台里执行：

```js
JSON.parse(localStorage.getItem('gachamon-save-v1')).adv.speed
```

- 返回 `1000` → 装上了，正在以 ×1000 跑；
- 返回 `4` → 还是 ×3，脚本没生效（检查扩展是否被停用、页面是否需要刷新）。

---

## 卸载 / 改档位

- **卸载**：回到 `chrome://extensions/`，点这个扩展卡片上的「移除」；
- **改默认档位**：编辑 `../pokecatch-speed.user.js` 里的 `TIERS` 和 `DEFAULT_TIER`，
  然后在这个文件夹里跑 `node build.mjs`（会重新生成 `speed.js` 并同步 `manifest.json` 的版本号），
  回到 `chrome://extensions/` 点这个扩展卡片上的 **「重新加载 / Reload」** 即可；
- **只关掉动画加速**：把 `pokecatch-speed.user.js` 里的 `SCALE_WAAPI` 改成 `false`，重新 build + reload。

---

## 这个扩展是怎么工作的

| 文件 | 作用 |
|---|---|
| `manifest.json` | MV3 清单：只匹配 `pokecatch-online.app`，`document_start` 注入 |
| `speed.js` | 真正的加速逻辑（自动生成，**不要手改**） |
| `inject.js` | 兜底：万一老版本 Chrome 不支持 `world: "MAIN"`，就往页面里插 `<script>` 让代码跑在页面主世界 |
| `build.mjs` | 从 `../pokecatch-speed.user.js` 重新生成 `speed.js` |
| `make-icons.mjs` | 重新生成图标 PNG |
| `icons/` | 扩展图标 |

### 为什么必须跑在页面的「主世界」

要生效就得改 `Array.prototype.includes` / `map` / `Element.prototype.animate` ——
而 Chrome 的 content script 默认跑在**隔离世界（isolated world）**里，
那里改的原型**不是**页面 JS 看到的那一份，改了也白改。

所以主入口用了 `"world": "MAIN"`（Chrome 111+ 支持），直接跑在页面主世界；
再用 `inject.js` 插 `<script>` 作为老版本 Chrome 的兜底。
`speed.js` 顶部有 `window.__PC_SPEED_INSTALLED__` 守卫，两条路都跑也不会重复安装。

### 权限说明

- `content_scripts.matches` 只写 `https://pokecatch-online.app/*` 和 `https://*.pokecatch-online.app/*`；
- **没有** `host_permissions: <all_urls>`，**没有** `permissions`（不申请 `tabs` / `storage` / `debugger`）；
- 扩展不发任何网络请求，也不读写你的存档 —— 只在页面里改节奏系数和动画时长。

---

## 顺带一提：怎么让 ZCode 接管你的 Chrome

这个扩展和 ZCode 的浏览器控制是**两件事**：

- **上面这个**是给游戏加速用的；
- **ZCode Browser Bridge** 是让我（ZCode）能直接操作你 Chrome 的桥接扩展，它在：

  ```
  C:\Program Files\ZCode\resources\chrome-extension
  ```

  把它也用同样方式「加载已解压的扩展程序」装进 Chrome，
  再到 ZCode 的 **设置 → 浏览器控制 → 默认浏览器** 选成 **Chrome**，
  我就能在你已登录的 Chrome 里直接打开你的游戏、跑测试、截图了。
