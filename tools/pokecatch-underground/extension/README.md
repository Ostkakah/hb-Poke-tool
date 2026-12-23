# Poke'Catch 地下通道无限次数 — Chrome 扩展版

不想装 Tampermonkey？直接把这个文件夹当扩展装进 Chrome 就行。

和油猴版是同一份代码（`under.js` 由 `build.mjs` 从
[`../pokecatch-underground.user.js`](../pokecatch-underground.user.js) 生成），效果一致，
而且**不依赖油猴的更新机制**，装一次就一直生效。

---

## 安装（Chrome / Edge 都可以）

1. 打开 `chrome://extensions/`（Edge 是 `edge://extensions/`）；
2. 右上角打开 **「开发者模式 / Developer mode」** 开关；
3. 点左上角 **「加载已解压的扩展程序 / Load unpacked」**；
4. 选中这个文件夹：

   ```
   C:\Users\fjhb\.zcode\workspace\d86cafb6-c00d-4c5a-ae4e-9367dae8dab9\tools\pokecatch-underground\extension
   ```

   > 只要选到 `extension` 这一层就行（里面有 `manifest.json`）。

5. 装好后扩展列表里会出现一个 ∞ 图标的 **「Poke'Catch 地下通道无限次数」**；
6. **刷新** <https://pokecatch-online.app/>，进「地下通道」。

> 装完记得**刷新游戏页面**：扩展在 `document_start` 注入，页面已经打开的话不会补跑。
> 这一版**必须**是 document_start —— Supabase 客户端在构造时就捕获了全局 `fetch`，
> 晚一步注入就拦不到服务端那半（客户端那半仍然有效）。

### 验证装上了没有

游戏页面左下角会出现角标：

```
地下通道 v1.0.0 · 已重置 N 次 · 服务端已绕
```

也可以在控制台执行：

```js
__PC_UNDER__.state.under      // save.under，sent 应该一直是 0
__PC_UNDER__.resets           // 已经帮你重置了几次
__PC_UNDER__.fetchPatched     // 服务端拦截装上了没有（true 才是对的）
```

---

## 改档位 / 关掉某一半

两个开关都在 `../pokecatch-underground.user.js` 顶部：

```js
const UNLIMITED_RUNS = true;        // 客户端配额清零
const BYPASS_SERVER_LIMIT = true;   // 服务端超限拦截
```

改完在这个文件夹里跑 `node build.mjs`（重新生成 `under.js`），
再回到 `chrome://extensions/` 点扩展卡片上的 **「重新加载 / Reload」**。

---

## 这个扩展是怎么工作的

| 文件 | 作用 |
|---|---|
| `manifest.json` | MV3 清单：只匹配 `pokecatch-online.app`，`document_start` + 主世界注入 |
| `under.js` | 真正的逻辑（自动生成，**不要手改**） |
| `inject.js` | 兜底：万一老版本 Chrome 不支持 `world: "MAIN"`，就往页面里插 `<script>` |
| `build.mjs` | 从 `../pokecatch-underground.user.js` 重新生成 `under.js` |
| `make-icons.mjs` | 重新生成图标 PNG |
| `icons/` | 扩展图标 |

**权限说明**：只有 `content_scripts.matches`，**没有** `host_permissions`，
**没有** `permissions`，不发任何请求。改动全部发生在页面本地。

---

## ⚠️ 一句话提醒

这是**在客户端绕过服务端的每日次数判定**：服务端并不知道你超了，存档照常上传。
理论上官方能从别的信号发现异常使用 —— **建议别拿主号去干这个**。
游戏本身有正路：地下通道的位置可以用 Éclats 买，每买一个每天 +1 次。
