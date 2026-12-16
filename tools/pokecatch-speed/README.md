# Poke'Catch Online — 100 倍速

站点：https://pokecatch-online.app/
目标：把游戏的速度上限从 **×3** 提到 **×100**（最快 100 倍）。

> 想换别的档位：改脚本里的 `const TARGET = 100;` 即可（20、50、100 随便填），两个文件都改。

> 返回工具箱索引：[hb-Poke-tool](../../README.md)

## 结论先说

游戏本来就有速度开关（冒险画面右下角 `×1` / `×3`），但上限被写死在两处：

| 位置 | 内容 | 后果 |
|---|---|---|
| `CONFIG.SPEEDS` | `[1, 4]` | 合法速度只有 1 和 4 |
| `CONFIG.SPEED_PACE` | `{4: 2.5}` | 按钮写 `×3`，实际节奏是 2.5（4 是内部值） |

真正决定动画快慢的是 `Adventure.speed()`，也就是 `kr()`：

```js
function kr(state) {
  const v = +state?.speed || 1;
  return SPEED_PACE[
    Sr || SPEEDS.includes(v) ? Math.max(1, v)
                             : Math.max(1, ...SPEEDS.filter(w => w <= v))
  ] ?? ...;
}
```

这个节奏系数会被用来缩放**所有**动画延时：

- 战斗动画：`T(s) => G(s / speed())` —— 每次攻击/捕获/结算的间隔都除以它
- 探索循环：`await ke(STEP_MS * .5 / speed())` —— 走格子的间隔也除以它
- 游戏时钟：`r.addTime(dt * speed())` —— 游戏内时间按它加速

所以只要让 `SPEEDS.includes(100)` 为真、`state.speed = 100`，`kr()` 就返回 100，整套动画变成 100 倍。

生产环境下有三道门：

1. `CONFIG` 在 `Bt()` 里被 `Object.freeze` 深度冻结 → 改不了 `SPEEDS`；
2. `kr()` 会把不在 `SPEEDS` 里的速度**夹到最大的合法值** → `speed=100` 会被夹成 4（节奏 2.5）；
3. 还有一个令牌桶 `Jn()`：每 `1 / Jo` 秒才允许推进一步，`Jo = 1.25 * max(pace) / (STEP_MS / 2)`。
   按 ×3 的 pace 2.5 算上限约 9.6 步/秒；按 pace 100 算约 385 步/秒，
   而 100 倍速下探索循环本身只需要约 307 次/秒 → 不会成为瓶颈。

脚本绕开 1、2 的方式是**不碰 `CONFIG`**，而是让 `Array.prototype.includes` 在被问到 `SPEEDS.includes(100)` 时回答 true。
绕开 3 的方式是让 `SPEEDS.map(pace)` 多带一个 `100`，`Math.max` 自然变成 100，桶的速率随之放大。

**没有改动任何原生函数**（`Date` / `Date.now` / `performance.now` / `setTimeout` / `setInterval` /
`requestAnimationFrame` 全部原样），所以游戏内建的 `Game.S.patched` 自检不会记录到任何东西；
另外该自检结果在存档上传前本来就会被 `save` 的清洗函数剔除。

## 用法

### A. Tampermonkey / Violentmonkey（推荐，效果完整）

1. 装扩展（Tampermonkey 或 Violentmonkey）。
2. 二选一：
   - **点链接直接装**（推荐，脚本头已配好 `@updateURL`，以后会自动更新）：
     ```
     https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-speed/pokecatch-speed100.user.js
     ```
   - 或者新建脚本，粘贴 [`pokecatch-speed100.user.js`](./pokecatch-speed100.user.js) 的全部内容，保存。
3. 刷新 https://pokecatch-online.app/ ，进入冒险画面。

脚本以 `document-start` 运行，所以第 3 条的令牌桶限速也会被放开，遭遇频率能真正跟上 100 倍。
进入冒险画面后右下角会出现 `×100` 并自动启用。

### B. 免安装（控制台粘贴）

打开游戏 → F12 → 控制台 → 粘贴 [`console-snippet.js`](./console-snippet.js) → 回车 → 点「继续」进游戏。

右下角会多出 `×100` 并自动启用。想回到正常速度，点原来的 `×1` / `×3` 即可。

> 免安装版是在页面加载之后才注入的，改不了已经算好的令牌桶速率，
> 所以**战斗动画是完整 100 倍，但遭遇频率仍被卡在约 9.6 步/秒**（大约是 ×3 的 1.25 倍）。
> 要完整 100 倍请用 A 方案。

## 已知副作用

- `speed = 100` 会被写进云存档。去掉脚本后，`kr()` 会把 100 夹回 4，节奏自动变回 ×3，不会坏档。
- 100 倍速下“捕获到新种！”这类提示弹窗会**极其**频繁，弹窗会打断探索循环（游戏本身就会暂停），
  想要连贯的快节奏建议直接手动关掉弹窗，或者干脆先用 ×3 打一会儿。
- 章节内时间（`chTime`）按 100 倍消耗，一章很快就走完 —— 这是速度本身的语义，不是 bug。
- 极端情况下会有“一瞬间连续多次遭遇”的观感，同样是速度带来的。

## 已验证（真实站点实测）

- 脚本在页面加载前注入后，`×100` 按钮出现，并且**由游戏自己绑定了处理器**
  （与 `×3` 的处理器不是同一个函数对象），点击后 `state.speed === 100`
  （按钮的 `on` 状态落在 `data-speed="100"` 上）；
- 同样 6 秒窗口下，×100 推进 4 步，×1 只推进 1 步；
- 控制台无报错，存档正常写回。

### 一个容易踩的坑

游戏的速度处理器是这么写的：

```js
i("#speed-btns button").forEach(Ne => Ne.onclick = () => {
  na.SPEEDS.includes(+Ne.dataset.speed) && (r.state.speed = +Ne.dataset.speed, Be.save(), wa())
})
```

闭包里的 `Ne` 是**它自己那个按钮**。所以直接 `btn100.onclick = btn3.onclick` 的话，
点 ×100 也会写回 `4`（因为 `Ne` 仍然指向 ×3 那个按钮）。
正解是**尽早注入**按钮，让游戏初始化遍历 `#speed-btns button` 时给我们的按钮也绑一个；
实在来晚了，才用「临时把 `data-speed` 改成 100 → 点击 → 改回来」的兜底方案。

## 文件

| 文件 | 说明 |
|---|---|
| `pokecatch-speed100.user.js` | Tampermonkey / Violentmonkey 脚本（完整 100 倍） |
| `console-snippet.js` | 控制台粘贴版（动画 100 倍，遭遇频率受限） |
