/* GitHub 正式发布页版本检查：失败时静默重试，不影响工具箱使用 */
(function () {
  'use strict';

  const RELEASE_URL = 'https://github.com/878674207/toolbox/releases/latest';
  const CACHE_KEY = 'toolbox.updateCheck';
  const SUCCESS_INTERVAL = 6 * 60 * 60 * 1000;
  const RETRY_INTERVAL = 60 * 60 * 1000;

  function parseVersion(value) {
    if (typeof value !== 'string') return null;
    const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(value);
    if (!match) return null;
    const parts = match.slice(1).map(Number);
    return parts.every(Number.isSafeInteger) ? parts : null;
  }

  function isNewer(latest, current) {
    const a = parseVersion(latest);
    const b = parseVersion(current);
    if (!a || !b) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return a[i] > b[i];
    }
    return false;
  }

  let resolveReady;
  const ready = new Promise(resolve => { resolveReady = resolve; });
  window.toolboxUpdates = {
    async check() {
      const checker = await ready;
      if (!checker) throw new Error('无法获取当前版本，请在工具箱中重试');
      return checker(true);
    },
    install() { return tauriInvoke('install_latest_release'); },
    openRelease() { return tauriInvoke('open_url', { url: RELEASE_URL }); }
  };

  window.addEventListener('DOMContentLoaded', async () => {
    const notice = document.getElementById('update-notice');
    if (!notice || !window.__TAURI__) { resolveReady(null); return; }

    let current;
    try { current = await tauriInvoke('get_app_version'); } catch (e) { resolveReady(null); return; }
    if (!parseVersion(current)) { resolveReady(null); return; }

    let cache = {};
    try { cache = JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch (e) { /* 忽略无效缓存 */ }
    if (typeof cache !== 'object' || Array.isArray(cache)) cache = {};

    const isMac = typeof IS_MAC !== 'undefined' && IS_MAC;
    function showNotice(version) {
      notice.hidden = !isNewer(version, current);
      if (!notice.hidden) {
        notice.textContent = isMac ? `⬆ 新版本 ${version} · 前往下载` : `⬆ 新版本 ${version} · 点击更新`;
      }
    }
    let updating = false;
    notice.addEventListener('click', async () => {
      if (updating || notice.hidden) return;
      if (isMac) {
        window.toolboxUpdates.openRelease().catch(() => {});
        return;
      }
      updating = true;
      notice.disabled = true;
      notice.textContent = '正在下载并安装更新…';
      try {
        const version = await window.toolboxUpdates.install();
        notice.textContent = `${version} 已准备好，正在自动重启…`;
      } catch (error) {
        const reason = typeof error === 'string' ? error : error && error.message;
        notice.textContent = '更新失败，点击重试';
        notice.title = reason || '请稍后重试';
        notice.disabled = false;
        updating = false;
      }
    });
    showNotice(cache.latest);

    let pending = null;
    async function check(force = false) {
      const now = Date.now();
      const elapsed = now - cache.checkedAt;
      const interval = cache.success ? SUCCESS_INTERVAL : RETRY_INTERVAL;
      if (pending) return pending;
      if (!force && Number.isFinite(elapsed) && elapsed >= 0 && elapsed < interval) return;
      pending = (async () => {
        try {
          const latest = await tauriInvoke('check_latest_release');
          if (!parseVersion(latest)) throw new Error('未能识别最新正式版本，请打开发布页查看');
          cache.latest = latest;
          cache.success = true;
          showNotice(cache.latest);
          return { current, latest: cache.latest, newer: isNewer(cache.latest, current) };
        } catch (e) {
          cache.success = false;
          throw e;
        } finally {
          cache.checkedAt = Date.now();
          try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch (e) { /* 缓存不可用时下次启动重试 */ }
        }
      })();
      try { return await pending; } finally { pending = null; }
    }
    resolveReady(check);
    check().catch(() => {});
    setInterval(() => check().catch(() => {}), RETRY_INTERVAL);
  });
})();
