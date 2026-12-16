# Poke'Catch Online — 自由倍速

站点：https://pokecatch-online.app/
目标：把游戏的速度上限从 **×3** 提到 **×100 / ×1000 / ×10000**，并支持**任意倍数**（1 – 100000）。

- 预设档位按钮：`×100` / `×1000` / `×10000`，外加一个 `×?` 用来手填任意倍数。
- 默认启用：**×10000（1w）**。
- 改档位：脚本里的 `TIERS`（预设档位数组）与 `DEFAULT_TIER`（默认档位）两个常量，两个文件同步改。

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

所以只要让 `SPEEDS.includes(N)` 为真、`state.speed = N`，`kr()` 就返回 N，整套动画变成 N 倍。

生产环境下有三道门：

1. `CONFIG` 在 `Bt()` 里被 `Object.freeze` 深度冻结 → 改不了 `SPEEDS`；
2. `kr()` 会把不在 `SPEEDS` 里的速度**夹到最大的合法值** → `speed=10000` 会被夹成 4（节奏 2.5）；
3. 还有一个令牌桶 `Jn()`：每 `1 / Jo` 秒才允许推进一步，`Jo = 1.25 * max(pace) / (STEP_MS / 2)`。
   按 ×3 的 pace 2.5 算上限约 9.6 步/秒；按最高预设档 10000 算约 **38461 步/秒**，
   而 10000 倍速下探索循环本身只需要约 30768 次/秒 → 不会成为瓶颈。

脚本绕开 1、2 的方式是**不碰 `CONFIG`**，而是让 `Array.prototype.includes` 在被问到 `SPEEDS.includes(N)` 时
对任意正整数都回答 true。
绕开 3 的方式是让 `SPEEDS.map(pace)` 多带上几档，`Math.max` 自然变成最高档，桶的速率随之放大。

**没有改动任何原生函数**（`Date` / `Date.now` / `performance.now` / `setTimeout` / `setInterval` /
`requestAnimationFrame` 全部原样），所以游戏内建的 `Game.S.patched` 自检不会记录到任何东西；
另外该自检结果在存档上传前本来就会被 `save` 的清洗函数剔除。

## 用法

### A. Tampermonkey / Violentmonkey（推荐，效果完整）

1. 装扩展（Tampermonkey 或 Violentmonkey）。
2. 二选一：
   - **点链接直接装**（推荐，脚本头已配好 `@updateURL`，以后会自动更新）：
     ```
     https://raw.githubusercontent.com/Ostkakah/hb-Poke-tool/main/tools/pokecatch-speed/pokecatch-speed.user.js
     ```
   - 或者新建脚本，粘贴 [`pokecatch-speed.user.js`](./pokecatch-speed.user.js) 的全部内容，保存。
3. 刷新 https://pokecatch-online.app/ ，进入冒险画面。

脚本以 `document-start` 运行，所以第 3 条的令牌桶限速也会被放开，遭遇频率能真正跟上。
进入冒险画面后右下角会出现 `×100` / `×1000` / `×10000` / `×?`，并自动启用 `×10000`。

### B. 免安装（控制台粘贴）

打开游戏 → F12 → 控制台 → 粘贴 [`console-snippet.js`](./console-snippet.js) → 回车 → 点「继续」进游戏。

右下角会多出同样四个按钮。想回到正常速度，点原来的 `×1` / `×3` 即可。

> 免安装版是在页面加载之后才注入的，改不了已经算好的令牌桶速率，
> 所以**战斗动画是完整倍数，但遭遇频率仍被卡在约 9.6 步/秒**（大约是 ×3 的 1.25 倍）。
> 要完整体验请用 A 方案。

### 自定义任意倍数

点 `×?` → 弹出一个输入框 → 填 1 – 100000 的任意整数 → 回车。
按钮会变成 `×你填的数` 并高亮，游戏里的速度立刻按这个倍数走。

## 已知副作用

- `speed` 会被写进云存档。去掉脚本后，`kr()` 会把超限值夹回 4，节奏自动变回 ×3，不会坏档。
- 倍数越高，“捕获到新种！”这类提示弹窗越频繁，弹窗会打断探索循环（游戏本身就会暂停）。
- 章节内时间（`chTime`）按倍数消耗，倍数拉太高时一章会瞬间走完 —— 这是速度本身的语义，不是 bug。
- ×1000 以上时，探索循环的等待时间会小于 1ms，受浏览器定时器精度限制，
  实际推进速率由浏览器的 `setTimeout` 粒度决定（通常几百次/秒），不会真的跑到理论值。
- 高倍率下每次推进都会触发一次界面重绘，CPU 占用会明显上去，页面可能发烫。

## 已验证（真实站点实测）

- 脚本在页面加载前注入后，`×100` / `×1000` / `×10000` 三个按钮出现，并且**由游戏自己绑定了处理器**
  （与 `×3` 的处理器不是同一个函数对象），默认档 `×10000` 自动高亮 → `state.speed === 10000`；
- 自定义：点 `×?` 输入 `5000` → 按钮变成 `×5000` 并高亮，`state.speed` 随之变成 5000；
- 切回预设档 `×1000` → 高亮正确跟着移动；
- 控制台无报错，存档正常写回。

### 一个容易踩的坑

游戏的速度处理器是这么写的：

```js
i("#speed-btns button").forEach(Ne => Ne.onclick = () => {
  na.SPEEDS.includes(+Ne.dataset.speed) && (r.state.speed = +Ne.dataset.speed, Be.save(), wa())
})
```

闭包里的 `Ne` 是**它自己那个按钮**。所以直接 `btn.onclick = btn3.onclick` 的话，
点 ×1000 也会写回 `4`（因为 `Ne` 仍然指向 ×3 那个按钮）。
正解是**尽早注入**按钮，让游戏初始化遍历 `#speed-btns button` 时给我们的按钮也绑一个；
实在来晚了，才用「临时把 `data-speed` 改掉 → 点击 → 改回来」的兜底方案。

自定义按钮用的是 `addEventListener` 而不是 `onclick`：这样游戏即使重新初始化、给所有按钮绑上
自己的速度处理器，也不会把我们的弹窗逻辑顶掉（它的 `data-speed` 设为 `0`，
走游戏自己的处理器时 `SPEEDS.includes(0)` 为假，什么都不会发生）。

## 文件

| 文件 | 说明 |
|---|---|
| `pokecatch-speed.user.js` | Tampermonkey / Violentmonkey 脚本（完整体验） |
| `console-snippet.js` | 控制台粘贴版（动画满倍，遭遇频率受限） |
