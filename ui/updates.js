/* GitHub 正式版本检查：失败时静默重试，不影响工具箱使用 */
(function () {
  'use strict';

  const API_URL = 'https://api.github.com/repos/878674207/toolbox/releases/latest';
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

  window.addEventListener('DOMContentLoaded', async () => {
    const notice = document.getElementById('update-notice');
    if (!notice || !window.__TAURI__) return;

    let current;
    try { current = await tauriInvoke('get_app_version'); } catch (e) { return; }
    if (!parseVersion(current)) return;

    let cache = {};
    try { cache = JSON.parse(localStorage.getItem(CACHE_KEY)) || {}; } catch (e) { /* 忽略无效缓存 */ }
    if (typeof cache !== 'object' || Array.isArray(cache)) cache = {};

    function showNotice(version) {
      notice.hidden = !isNewer(version, current);
      if (!notice.hidden) notice.textContent = `⬆ 发现新版本 ${version}`;
    }
    notice.addEventListener('click', () => {
      tauriInvoke('open_url', { url: RELEASE_URL }).catch(() => {});
    });
    showNotice(cache.latest);

    let checking = false;
    async function check() {
      const now = Date.now();
      const elapsed = now - cache.checkedAt;
      const interval = cache.success ? SUCCESS_INTERVAL : RETRY_INTERVAL;
      if (checking || (Number.isFinite(elapsed) && elapsed >= 0 && elapsed < interval)) return;
      checking = true;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(API_URL, { signal: controller.signal });
        if (!response.ok) throw new Error('版本检查失败');
        const release = await response.json();
        if (!parseVersion(release.tag_name)) throw new Error('版本格式无效');
        cache.latest = release.tag_name;
        cache.success = true;
        showNotice(cache.latest);
      } catch (e) {
        cache.success = false;
      } finally {
        clearTimeout(timeout);
        cache.checkedAt = Date.now();
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch (e) { /* 缓存不可用时下次启动重试 */ }
        checking = false;
      }
    }
    check();
    setInterval(check, RETRY_INTERVAL);
  });
})();
