/*
 * 兜底：万一 MAIN world 的 content script 没有按时跑（老版本 Chrome 不支持 world:"MAIN"），
 * 就用最经典的办法 —— 往页面里插一个 <script src="chrome-extension://.../speed.js">，
 * 让代码在页面自己的主世界里执行（页面没有 CSP，这条路一定通）。
 *
 * speed.js 自己有防重复执行的守卫，所以两条路都跑也不会重复安装。
 */
(() => {
  try {
    if (window.__PC_SPEED_INSTALLED__) return;
    const s = document.createElement('script');
    s.src = chrome.runtime.getURL('speed.js');
    s.async = false;
    s.dataset.pcSpeed = '1';
    (document.documentElement || document.head).appendChild(s);
    s.remove();
  } catch (e) {
    console.warn('[Poke\'Catch] 扩展注入失败', e);
  }
})();
