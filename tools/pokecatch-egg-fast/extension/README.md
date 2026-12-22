# Poke'Catch 蛋快速孵化 — Chrome 扩展版

不想装 Tampermonkey？直接把这个文件夹当扩展装进 Chrome 就行。

和油猴版是同一份代码（`egg.js` 由 `build.mjs` 从
[`../pokecatch-egg-fast.user.js`](../pokecatch-egg-fast.user.js) 生成），效果一致，
而且**不依赖油猴的更新机制**，装一次就一直生效。

---

## 安装（Chrome / Edge 都可以）

1. 打开 `chrome://extensions/`（Edge 是 `edge://extensions/`）；
2. 右上角打开 **「开发者模式 / Developer mode」** 开关；
3. 点左上角 **「加载已解压的扩展程序 / Load unpacked」**；
4. 选中这个文件夹：

   ```
   C:\Users\fjhb\.zcode\workspace\d86cafb6-c00d-4c5a-ae4e-9367dae8dab9\tools\pokecatch-egg-fast\extension
   ```

   > 只要选到 `extension` 这一层就行（里面有 `manifest.json`）。

5. 装好后扩展列表里会出现一个蛋图标的 **「Poke'Catch 蛋快速孵化」**；
6. **刷新** <https://pokecatch-online.app/>，进「孕育屋」——之前下的蛋会立刻变成可孵化状态。

> 装完记得**刷新游戏页面**：扩展在 `document_start` 注入，页面已经打开的话不会补跑。

### 验证装上了没有

在游戏页面的 `F12` 控制台里执行：

```js
// CONFIG 被冻结后拿不到，但可以看存档里蛋的孵化时刻：
const s = JSON.parse(localStorage.getItem('gachamon-save-v1') || '{}');
(s.pension?.eggs || []).map(e => ({ id: e.id, 还差多少分钟可孵化: Math.round((e.hatchAt - Date.now()) / 60000) }))
```

- 返回的「还差多少分钟」是负数或 0 → 蛋已经可以孵了；
- 还是 200 多分钟 → 脚本没生效（检查扩展是否被停用、页面是否刷新过）。

---

## 卸载 / 改时长

- **卸载**：回到 `chrome://extensions/`，点这个扩展卡片上的「移除」；
- **改倍数**：编辑 `../pokecatch-egg-fast.user.js` 里的 `HATCH_SPEED` / `EGG_SPEED`（默认 100000）与 `AUTO_HATCH`（自动孵化开关），
  然后在这个文件夹里跑 `node build.mjs`（会重新生成 `egg.js` 并同步 `manifest.json` 的版本号），
  回到 `chrome://extensions/` 点这个扩展卡片上的 **「重新加载 / Reload」** 即可。

---

## 这个扩展是怎么工作的

| 文件 | 作用 |
|---|---|
| `manifest.json` | MV3 清单：只匹配 `pokecatch-online.app`，`document_start` 注入 |
| `egg.js` | 真正的加速逻辑（自动生成，**不要手改**） |
| `inject.js` | 兜底：万一老版本 Chrome 不支持 `world: "MAIN"`，就往页面里插 `<script>` 让代码跑在页面主世界 |
| `build.mjs` | 从 `../pokecatch-egg-fast.user.js` 重新生成 `egg.js` |
| `make-icons.mjs` | 重新生成图标 PNG |
| `icons/` | 扩展图标 |

### 为什么必须跑在页面的「主世界」、而且必须 document_start

- **主世界**：要生效就得改 `Object.freeze` —— 而 Chrome 的 content script 默认跑在
  **隔离世界（isolated world）**里，那里改的不是页面 JS 看到的那一份，改了也白改。
  所以主入口用了 `"world": "MAIN"`（Chrome 111+ 支持），再用 `inject.js` 插 `<script>` 兜底。
  `egg.js` 顶部有 `window.__PC_EGG_INSTALLED__` 守卫，两条路都跑也不会重复安装。
- **document_start**：游戏在启动时会深度冻结 `CONFIG`，封禁动作发生在 bundle 脚本执行的那一刻，
  晚一步就来不及了。

### 权限说明

- `content_scripts.matches` 只写 `https://pokecatch-online.app/*` 和 `https://*.pokecatch-online.app/*`；
- **没有** `host_permissions: <all_urls>`，**没有** `permissions`（不申请 `tabs` / `storage` / `debugger`）；
- 扩展不发任何网络请求，也不读写你的存档 —— 只是让游戏自己按更短的时间算孵化。
