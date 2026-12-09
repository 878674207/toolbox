/* 框架核心：必须先于所有工具模块加载（工具模块在加载时就会调用 registerTool） */

const __registry = [];

function registerTool(tool) {
  __registry.push(tool);
}

/* 公共 SVG 图标片段，供各工具与公共控件复用 */
const UI_ICONS = {
  copy: '<svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  check: '<svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
  moon: '<svg class="footer-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/></svg>',
  sun: '<svg class="footer-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
  calendar: '<svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2.5"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>',
  swap: '<svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 16V4m0 0-3 3m3-3 3 3M17 8v12m0 0 3-3m-3 3-3-3"/></svg>',
  refresh: '<svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/></svg>',
  trash: '<svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>',
  plus: '<svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
};

/* 只记录隐藏的工具，新增工具默认显示。 */
const TOOL_VISIBILITY_KEY = 'toolbox.hiddenTools';
const TOOL_ORDER_KEY = 'toolbox.toolOrder';
function hiddenTools() {
  try {
    const value = JSON.parse(localStorage.getItem(TOOL_VISIBILITY_KEY) || '[]');
    return new Set(Array.isArray(value) ? value.filter(id => typeof id === 'string') : []);
  } catch (e) { return new Set(); }
}

/* 保存的顺序只影响展示；未保存的新工具追加到末尾。 */
function orderedTools() {
  let saved = [];
  try {
    const value = JSON.parse(localStorage.getItem(TOOL_ORDER_KEY) || '[]');
    if (Array.isArray(value)) saved = value;
  } catch (e) { /* 使用默认顺序 */ }
  const byId = new Map(__registry.map(tool => [tool.id, tool]));
  const result = [];
  for (const id of saved) {
    if (typeof id === 'string' && byId.has(id)) {
      result.push(byId.get(id));
      byId.delete(id);
    }
  }
  return result.concat([...byId.values()]);
}

/* ---- 公共复制能力：优先 Clipboard API，失败回退 execCommand ---- */
function legacyCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { /* ignore */ }
  document.body.removeChild(ta);
  return ok;
}

function copyText(text, btn) {
  if (!text) return;
  const done = () => flashCopied(btn);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, () => { if (legacyCopy(text)) done(); });
  } else if (legacyCopy(text)) {
    done();
  }
}

function flashCopied(btn) {
  if (!btn) return;
  if (btn.__html === undefined) btn.__html = btn.innerHTML;
  const isIconOnly = btn.dataset.iconOnly === '1';
  btn.innerHTML = isIconOnly
    ? UI_ICONS.check
    : `${UI_ICONS.check}<span>已复制</span>`;
  btn.classList.add('copied');
  clearTimeout(btn.__timer);
  btn.__timer = setTimeout(() => {
    btn.innerHTML = btn.__html;
    btn.classList.remove('copied');
  }, 1200);
}

/* 创建一个复制按钮，getText 在点击时取值（适合内容会变化的场景） */
function copyButton(getText) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn-copy';
  btn.innerHTML = `${UI_ICONS.copy}<span>复制</span>`;
  btn.addEventListener('click', () => copyText(getText(), btn));
  return btn;
}

/* 创建一个轻量图标复制按钮（用于高密度结果行，减少视觉噪音） */
function copyIconButton(getText, title) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn-icon-copy btn-copy';
  btn.dataset.iconOnly = '1';
  btn.title = title || '复制';
  btn.setAttribute('aria-label', title || '复制');
  btn.innerHTML = UI_ICONS.copy;
  btn.addEventListener('click', e => {
    e.stopPropagation();
    copyText(getText(), btn);
  });
  return btn;
}

/* ---- Tauri IPC：非 Tauri 环境（如直接浏览器打开）下静默降级 ---- */
function tauriInvoke(cmd, args) {
  return new Promise((resolve, reject) => {
    try {
      const invoke = window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke;
      if (!invoke) return reject(new Error('tauri api unavailable'));
      invoke(cmd, args || {}).then(resolve, reject);
    } catch (e) { reject(e); }
  });
}

/* ---- 主题：默认跟随系统，手动切换后记忆选择（localStorage） ---- */
const THEME_KEY = 'toolbox.theme';

function applyTheme(theme) {
  if (theme === 'light') document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
}

function activeTheme() {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

function currentSystemTheme() {
  try {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } catch (e) { return 'dark'; }
}

function updateThemeButton() {
  const btn = document.getElementById('theme-toggle');
  if (!btn) return;
  const isLight = activeTheme() === 'light';
  btn.innerHTML = isLight
    ? `${UI_ICONS.moon}<span class="sr-only">深色模式</span>`
    : `${UI_ICONS.sun}<span class="sr-only">浅色模式</span>`;
  btn.title = isLight ? '切换到深色模式' : '切换到浅色模式';
  btn.setAttribute('aria-label', btn.title);
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  applyTheme(saved === 'light' || saved === 'dark' ? saved : currentSystemTheme());
  updateThemeButton();

  const btn = document.getElementById('theme-toggle');
  if (btn) {
    btn.addEventListener('click', () => {
      const next = activeTheme() === 'light' ? 'dark' : 'light';
      applyTheme(next);
      localStorage.setItem(THEME_KEY, next);
      updateThemeButton();
    });
  }

  /* 用户未手动选择时，跟随系统主题实时变化 */
  const mq = window.matchMedia('(prefers-color-scheme: light)');
  if (mq && mq.addEventListener) {
    mq.addEventListener('change', e => {
      if (!localStorage.getItem(THEME_KEY)) {
        applyTheme(e.matches ? 'light' : 'dark');
        updateThemeButton();
      }
    });
  }
}

initTheme();

/* 平台检测（用于适配 macOS 红绿灯顶栏、⌘ 快捷键提示与更新引导） */
const IS_MAC = typeof navigator !== 'undefined'
  && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');
if (typeof document !== 'undefined' && document.documentElement) {
  document.documentElement.dataset.platform = IS_MAC ? 'macos' : 'windows';
}

/* ---- 自定义无边框窗口控制与版本号同步 ---- */
(function initWindowChrome() {
  const kbd = document.querySelector('.js-gs-kbd');
  if (kbd && IS_MAC) kbd.textContent = '⌘ K';

  const appVer = document.getElementById('app-ver');
  if (appVer) {
    tauriInvoke('get_app_version')
      .then(v => { if (v) appVer.textContent = 'v' + String(v).replace(/^v/, ''); })
      .catch(() => {});
  }

  const controls = document.getElementById('win-controls');
  if (!controls || !window.__TAURI__) return;

  tauriInvoke('get_platform')
    .then(p => {
      if (p && document.documentElement) {
        document.documentElement.dataset.platform = p;
        if (p === 'macos') controls.hidden = true;
      }
    })
    .catch(() => {});

  if (IS_MAC) return;
  controls.hidden = false;

  const appRoot = document.getElementById('app-root');
  const minBtn = document.getElementById('win-min');
  const maxBtn = document.getElementById('win-max');
  const closeBtn = document.getElementById('win-close');
  const icoMax = maxBtn && maxBtn.querySelector('.win-ico-max');
  const icoRestore = maxBtn && maxBtn.querySelector('.win-ico-restore');

  function syncMaximized(isMax) {
    if (appRoot) appRoot.classList.toggle('is-maximized', !!isMax);
    if (icoMax) icoMax.hidden = !!isMax;
    if (icoRestore) icoRestore.hidden = !isMax;
    if (maxBtn) {
      maxBtn.title = isMax ? '向下还原' : '最大化';
      maxBtn.setAttribute('aria-label', maxBtn.title);
    }
  }

  if (minBtn) minBtn.addEventListener('click', () => tauriInvoke('win_minimize').catch(() => {}));
  if (maxBtn) {
    maxBtn.addEventListener('click', () => {
      tauriInvoke('win_toggle_maximize').then(syncMaximized).catch(() => {});
    });
  }
  if (closeBtn) closeBtn.addEventListener('click', () => tauriInvoke('win_close').catch(() => {}));

  let resizeTimer = null;
  function checkMaximized() {
    tauriInvoke('win_is_maximized').then(syncMaximized).catch(() => {});
  }
  checkMaximized();
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(checkMaximized, 80);
  });
})();

/* ---- 启动时把持久化的设置同步到 Rust 侧 ---- */
(function syncSettings() {
  try {
    const sc = localStorage.getItem('toolbox.shortcut');
    if (sc) tauriInvoke('set_shortcut', { shortcut: sc }).catch(() => {});
    if (localStorage.getItem('toolbox.alwaysTop') === '1') {
      tauriInvoke('set_always_on_top', { enabled: true }).catch(() => {});
    }
    if (localStorage.getItem('toolbox.closeToTray') === '0') {
      tauriInvoke('set_close_to_tray', { enabled: false }).catch(() => {});
    }
  } catch (e) { /* localStorage 不可用时忽略 */ }
})();
