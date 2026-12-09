/* 启动：渲染侧边栏与工具面板（工具注册见 ui/core.js 与 ui/tools/*） */

window.addEventListener('DOMContentLoaded', () => {
  const nav = document.getElementById('tool-nav');
  const main = document.getElementById('tool-main');
  const panels = [];
  const navItems = new Map();
  const hidden = hiddenTools();
  const icons = {
    timestamp: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9 2h6M12 2v3"/>',
    json: '<path d="M9 3H8a3 3 0 0 0-3 3v3a3 3 0 0 1-2 3 3 3 0 0 1 2 3v3a3 3 0 0 0 3 3h1M15 3h1a3 3 0 0 1 3 3v3a3 3 0 0 0 2 3 3 3 0 0 0-2 3v3a3 3 0 0 1-3 3h-1"/>',
    notes: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    'http-client': '<path d="M4 8h13M14 5l3 3-3 3M20 16H7M10 13l-3 3 3 3"/>',
    'random-string': '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="8" cy="8" r=".7" fill="currentColor"/><circle cx="16" cy="8" r=".7" fill="currentColor"/><circle cx="12" cy="12" r=".7" fill="currentColor"/><circle cx="8" cy="16" r=".7" fill="currentColor"/><circle cx="16" cy="16" r=".7" fill="currentColor"/>',
    'text-diff': '<rect x="3" y="4" width="7" height="16" rx="2"/><rect x="14" y="4" width="7" height="16" rx="2"/><path d="M5.5 9h2M5.5 13h2M16.5 9h2M16.5 13h2"/>',
    'baidu-translate': '<path d="M3 6h11M8.5 3v3c0 5-2.5 8-5.5 9M5 10c1.2 2.2 3.7 4.4 7 5M13 20l4-10 4 10M14.2 17h5.6"/>',
    'case-convert': '<path d="M3 18 7.5 6 12 18M4.5 14h6M15 12a3 3 0 0 1 5 2v4M20 16c-1 2-5 3-5 0 0-1 2-2 5-2"/>'
  };
  window.__toolIconSvg = id => icons[id]
    ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[id]}</svg>`
    : '';

  __registry.forEach((tool, i) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'nav-item';
    navItems.set(tool.id, item);
    item.hidden = hidden.has(tool.id);
    const icon = document.createElement('span');
    icon.className = 'nav-icon';
    if (icons[tool.id]) {
      icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[tool.id]}</svg>`;
    } else {
      icon.textContent = tool.icon;
    }
    const name = document.createElement('span');
    name.textContent = tool.name;
    item.append(icon, name);
    item.addEventListener('click', () => {
      if (window.__hideSettings) window.__hideSettings();
      activate(i);
    });
    nav.appendChild(item);

    const panel = document.createElement('section');
    panel.className = 'tool-panel';
    panel.hidden = true;
    main.appendChild(panel);
    panels.push({ panel, tool, mounted: false });
  });

  window.__setToolVisibility = function (id, visible) {
    const i = __registry.findIndex(tool => tool.id === id);
    if (i < 0) return false;
    const next = new Set(hidden);
    if (visible) next.delete(id); else next.add(id);
    try { localStorage.setItem(TOOL_VISIBILITY_KEY, JSON.stringify([...next])); }
    catch (e) { return false; }
    if (visible) hidden.delete(id); else hidden.add(id);
    navItems.get(id).hidden = !visible;
    return true;
  };

  function applyToolOrder(tools) {
    tools.forEach(tool => nav.appendChild(navItems.get(tool.id)));
  }
  applyToolOrder(orderedTools());
  window.__setToolOrder = function (ids) {
    if (ids.length !== __registry.length || new Set(ids).size !== ids.length || ids.some(id => !navItems.has(id))) return false;
    try { localStorage.setItem(TOOL_ORDER_KEY, JSON.stringify(ids)); }
    catch (e) { return false; }
    applyToolOrder(ids.map(id => __registry.find(tool => tool.id === id)));
    return true;
  };
  window.__openTool = function (index) {
    if (panels[index]) navItems.get(panels[index].tool.id).click();
  };

  /* 解析 hash：#工具id[@参数]，参数透传给工具的 mount */
  const rawHash = window.location.hash.slice(1);
  const at = rawHash.indexOf('@');
  const hashId = at >= 0 ? rawHash.slice(0, at) : rawHash;
  const hashParam = at >= 0 ? rawHash.slice(at + 1) : '';

  function activate(i) {
    panels.forEach((p, j) => navItems.get(p.tool.id).classList.toggle('active', i === j));
    panels.forEach((p, j) => { p.panel.hidden = j !== i; });
    if (!panels[i].mounted) {
      panels[i].tool.mount(panels[i].panel, panels[i].tool.id === hashId ? hashParam : undefined);
      panels[i].mounted = true;
    }
  }

  /* 设置入口固定在侧边栏底部，面板由 ui/tools/settings.js 创建 */
  if (window.__initSettingsEntry) {
    window.__initSettingsEntry(main, () => {
      nav.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
      panels.forEach(p => { p.panel.hidden = true; });
    });
  }

  /* 支持 hash 深链定位工具，如 index.html#timestamp 或 #timestamp@Asia/Tokyo */
  const initial = __registry.findIndex(t => t.id === hashId && !hidden.has(t.id));
  const firstVisible = orderedTools().find(t => !hidden.has(t.id));
  const fallback = firstVisible ? __registry.findIndex(t => t.id === firstVisible.id) : -1;
  if (initial >= 0 || fallback >= 0) activate(initial >= 0 ? initial : fallback);
  else document.getElementById('settings-toggle').click();
});
