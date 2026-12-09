/* 顶栏全局搜索：统一入口，按输入内容智能分发
   - 便签名称/内容 → 复制内容到剪贴板
   - 纯数字（10-13 位）→ 跳转时间戳转换并填入
   - JSON 文本 → 跳转 JSON 格式化并填入
   - 工具名 → 打开对应工具
   - 其他文字 → 搜索并启动本机应用（开始菜单索引，Rust 提供） */
(function () {
  'use strict';

  const GS_SVG = {
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
    calc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/></svg>',
    ts: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9 2h6M12 2v3"/></svg>',
    json: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3H8a3 3 0 0 0-3 3v3a3 3 0 0 1-2 3 3 3 0 0 1 2 3v3a3 3 0 0 0 3 3h1M15 3h1a3 3 0 0 1 3 3v3a3 3 0 0 0 2 3 3 3 0 0 0-2 3v3a3 3 0 0 1-3 3h-1"/></svg>',
    web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
    tool: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 12h6M12 9v6"/></svg>',
  };

  window.addEventListener('DOMContentLoaded', () => {
    const input = document.querySelector('.js-globalsearch');
    const panel = document.querySelector('.js-gs-panel');
    const clearBtn = document.querySelector('.js-gs-clear');
    const kbdHint = document.querySelector('.js-gs-kbd');
    if (!input || !panel) return;
    panel.innerHTML = '<div class="gs-feedback" hidden></div><div class="gs-list"></div>';
    const fbBar = panel.querySelector('.gs-feedback');
    const listEl = panel.querySelector('.gs-list');

    let items = [];
    let selected = 0;
    let appTimer = null;
    let fbTimer = null;

    function syncInputChrome() {
      const hasVal = input.value.length > 0;
      if (clearBtn) clearBtn.hidden = !hasVal;
      if (kbdHint) kbdHint.hidden = hasVal;
    }

    function el(tag, cls, text) {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined) node.textContent = text;
      return node;
    }

    /* 打开第 i 个注册工具（其点击回调会同时收起设置面板） */
    function openTool(i) {
      if (window.__openTool) window.__openTool(i);
    }

    /* 跳转到工具并把内容填进其输入框（触发 input 事件驱动实时逻辑） */
    function gotoTool(i, selector, value) {
      openTool(i);
      const target = document.querySelectorAll('#tool-main .tool-panel')[i];
      if (!target) return;
      const field = target.querySelector(selector);
      if (!field) return;
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }

    function feedback(msg) {
      fbBar.textContent = '✓ ' + msg;
      fbBar.hidden = false;
      panel.hidden = false;
      clearTimeout(fbTimer);
      fbTimer = setTimeout(() => { fbBar.hidden = true; }, 2500);
    }

    function hide() {
      panel.hidden = true;
      fbBar.hidden = true;
      items = [];
      selected = 0;
    }

    function paint() {
      listEl.textContent = '';
      if (!items.length) { hide(); return; }
      items.forEach((it, i) => {
        const row = el('div', 'gs-item' + (i === selected ? ' selected' : ''));
        const ico = el('span', 'gs-icon gs-icon-' + it.type);
        if (it.svg) ico.innerHTML = it.svg;
        else ico.textContent = it.icon;
        row.append(ico);
        const main = el('div', 'gs-main');
        main.append(el('div', 'gs-title', it.title));
        if (it.subtitle) main.append(el('div', 'gs-sub', it.subtitle));
        row.append(main, el('span', 'gs-type', it.typeLabel));
        row.addEventListener('click', () => run(i));
        row.addEventListener('mousemove', () => {
          if (selected !== i) { selected = i; repaintSelection(); }
        });
        listEl.appendChild(row);
      });
      panel.hidden = false;
      const sel = listEl.children[selected];
      if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest' });
    }

    function repaintSelection() {
      Array.from(listEl.children).forEach((c, i) => c.classList.toggle('selected', i === selected));
    }

    function run(i) {
      const it = items[i];
      if (!it) return;
      it.action();
    }

    /* ---- 安全的数学表达式求值（递归下降，支持 + - * / % ^ 和括号，不使用 eval） ---- */
    function calcExpr(src) {
      let i = 0;
      const s = src;
      function expr() {
        let v = term();
        while (s[i] === '+' || s[i] === '-') { const op = s[i++]; const r = term(); v = op === '+' ? v + r : v - r; }
        return v;
      }
      function term() {
        let v = power();
        while (s[i] === '*' || s[i] === '/' || s[i] === '%') { const op = s[i++]; const r = power(); v = op === '*' ? v * r : op === '/' ? v / r : v % r; }
        return v;
      }
      function power() {
        const base = unary();
        if (s[i] === '^') { i++; return Math.pow(base, power()); }
        return base;
      }
      function unary() {
        if (s[i] === '-') { i++; return -unary(); }
        if (s[i] === '+') { i++; return unary(); }
        return atom();
      }
      function atom() {
        if (s[i] === '(') {
          i++;
          const v = expr();
          if (s[i] !== ')') throw new Error('bad paren');
          i++;
          return v;
        }
        const m = /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(s.slice(i));
        if (!m) throw new Error('bad number');
        i += m[0].length;
        return parseFloat(m[0]);
      }
      const v = expr();
      if (i !== s.length) throw new Error('trailing input');
      if (!isFinite(v)) throw new Error('not finite');
      return v;
    }

    function fmtNumber(v) {
      return Number.isInteger(v) ? String(v) : String(parseFloat(v.toFixed(10)));
    }

    /* ---- 本地候选构建 ---- */
    function buildItems(q) {
      const raw = q.trim();
      const ql = raw.toLowerCase();
      const out = [];

      // 便签：名称或内容包含关键词
      let notes = [];
      try { notes = JSON.parse(localStorage.getItem('toolbox.notes')) || []; } catch (e) { /* ignore */ }
      notes.forEach(n => {
        if (!ql || n.name.toLowerCase().includes(ql) || n.content.toLowerCase().includes(ql)) {
          out.push({
            type: 'note', svg: GS_SVG.note, typeLabel: '便签 · 回车粘贴',
            title: n.name, subtitle: n.content,
            action: () => {
              tauriInvoke('paste_to_previous', { text: n.content })
                .then(() => feedback(`已把「${n.name}」粘贴到之前的窗口`))
                .catch(err => feedback('粘贴失败：' + (err.message || err) + '，内容已在剪贴板'));
            },
          });
        }
      });

      // 计算器：形如数学表达式（含数字与运算符）
      if (/^[\d+\-*/%^().\s]+$/.test(raw) && /\d/.test(raw) && /[+\-*/%^]/.test(raw.slice(1))) {
        try {
          const v = calcExpr(raw);
          const result = fmtNumber(v);
          out.push({
            type: 'calc', svg: GS_SVG.calc, typeLabel: '计算 · 回车复制',
            title: `= ${result}`, subtitle: raw.trim(),
            action: () => { copyText(result, null); feedback(`已复制计算结果 ${result}`); },
          });
        } catch (err) { /* 不是合法表达式，跳过 */ }
      }

      // 时间戳：纯数字 10-13 位
      if (/^\d{10,13}$/.test(raw)) {
        out.push({
          type: 'ts', svg: GS_SVG.ts, typeLabel: '时间戳',
          title: `转换时间戳 ${raw}`, subtitle: '打开时间戳转换并自动填入',
          action: () => gotoTool(__registry.findIndex(t => t.id === 'timestamp'), '.js-ts-in', raw),
        });
      }

      // JSON：以 { 或 [ 开头且可解析
      if (/^\s*[\[{]/.test(q)) {
        let ok = false;
        try { parseLenient(q); ok = true; } catch (e) { /* ignore */ }
        if (ok) {
          out.push({
            type: 'json', svg: GS_SVG.json, typeLabel: 'JSON',
            title: '格式化这段 JSON', subtitle: q.trim().slice(0, 80),
            action: () => gotoTool(__registry.findIndex(t => t.id === 'json'), '.js-input', q),
          });
        }
      }

      // 工具名
      __registry.forEach((t, i) => {
        if (t.name.toLowerCase().includes(ql)) {
          const navSvg = window.__toolIconSvg && window.__toolIconSvg(t.id);
          out.push({
            type: 'tool', svg: navSvg || GS_SVG.tool, icon: t.icon, typeLabel: '工具',
            title: t.name, subtitle: '打开该工具',
            action: () => { openTool(i); hide(); },
          });
        }
      });

      // 网页搜索兜底：本地一无所有时，给出浏览器搜索候选
      if (out.length === 0) {
        const enc = encodeURIComponent(raw);
        out.push({
          type: 'web', svg: GS_SVG.web, typeLabel: '网页搜索',
          title: `百度一下「${raw}」`, subtitle: '在浏览器中搜索',
          action: () => {
            tauriInvoke('open_url', { url: 'https://www.baidu.com/s?wd=' + enc })
              .then(() => hide())
              .catch(err => feedback('打开失败：' + (err.message || err)));
          },
        });
        out.push({
          type: 'web', svg: GS_SVG.web, typeLabel: '网页搜索',
          title: `Bing 搜索「${raw}」`, subtitle: '在浏览器中搜索',
          action: () => {
            tauriInvoke('open_url', { url: 'https://www.bing.com/search?q=' + enc })
              .then(() => hide())
              .catch(err => feedback('打开失败：' + (err.message || err)));
          },
        });
      }

      return out;
    }

    /* ---- 应用搜索（Rust 提供开始菜单索引，250ms 防抖异步追加） ---- */
    function loadApps(q) {
      clearTimeout(appTimer);
      appTimer = setTimeout(() => {
        tauriInvoke('search_apps', { query: q })
          .then(apps => {
            if (q.trim() !== input.value.trim()) return;
            const hasApps = (apps || []).length > 0;
            items = items.filter(it => it.type !== 'app' && !(hasApps && it.type === 'web'));
            (apps || []).forEach(a => {
              const initials = a.name.trim().slice(0, 2);
              items.push({
                type: 'app', icon: initials, typeLabel: '应用 · 回车启动',
                title: a.name, subtitle: '启动本机应用',
                action: () => {
                  tauriInvoke('launch_app', { path: a.path })
                    .then(() => feedback(`已启动「${a.name}」`))
                    .catch(err => feedback('启动失败：' + (err.message || err)));
                },
              });
            });
            selected = Math.min(selected, Math.max(0, items.length - 1));
            paint();
          })
          .catch(() => {});
      }, 250);
    }

    input.addEventListener('input', () => {
      syncInputChrome();
      const q = input.value;
      const ql = q.trim();
      selected = 0;
      if (!ql) { hide(); return; }
      items = buildItems(q);
      paint();
      if (ql.length >= 2) loadApps(q);
    });

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        input.value = '';
        syncInputChrome();
        hide();
        input.focus();
      });
    }

    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (panel.hidden) return; if (items.length) { selected = (selected + 1) % items.length; repaintSelection(); } }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (panel.hidden) return; if (items.length) { selected = (selected - 1 + items.length) % items.length; repaintSelection(); } }
      else if (e.key === 'Enter') {
        e.preventDefault();
        if (panel.hidden) {
          const q = input.value;
          if (!q.trim()) return;
          items = buildItems(q);
          selected = 0;
        }
        run(selected);
      }
      else if (e.key === 'Escape') { hide(); input.blur(); }
    });

    document.addEventListener('click', e => {
      if (!panel.hidden && !panel.contains(e.target) && e.target !== input) hide();
    });

    /* 全局 Ctrl+K / ⌘K 聚焦搜索框 */
    window.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        input.focus();
        input.select();
      }
    });

    /* 快捷键唤起窗口时：清空上次输入、收起旧结果、聚焦搜索框（每次唤起都是新搜索） */
    window.__resetGlobalSearch = function () {
      input.value = '';
      syncInputChrome();
      hide();
      input.focus();
    };
    try {
      if (window.__TAURI__ && window.__TAURI__.event && window.__TAURI__.event.listen) {
        window.__TAURI__.event.listen('focus-search', () => window.__resetGlobalSearch());
      }
    } catch (err) { /* 非 Tauri 环境忽略 */ }

    syncInputChrome();
  });
})();
