/* 工具：设置（全局快捷键、开机自启、窗口置顶、关闭行为） */
(function () {
  'use strict';

  const SC_KEY = 'toolbox.shortcut';
  const DEFAULT_SHORTCUT = 'Ctrl+Q'; // 与 Rust 侧 setup 注册的默认值保持一致

  /* e.code → 全局快捷键插件可解析的主键名（KeyX / DigitX / Space / F1 / Backquote …） */
  function codeToMain(code) {
    if (/^Key[A-Z]$/.test(code)) return code;          // KeyQ
    if (/^Digit\d$/.test(code)) return code;           // Digit1
    if (/^F\d{1,2}$/.test(code)) return code;          // F1..F24
    if (/^Numpad/.test(code)) return code;             // Numpad0..
    const named = ['Space', 'Backquote', 'Minus', 'Equal', 'BracketLeft', 'BracketRight',
      'Semicolon', 'Quote', 'Comma', 'Period', 'Slash', 'Backslash'];
    return named.includes(code) ? code : null;
  }

  const isMac = typeof IS_MAC !== 'undefined' && IS_MAC;

  /* 存储名（Alt+KeyQ）→ 展示名（Alt+Q / macOS 下为 ⌥+Q） */
  function prettyShortcut(stored) {
    return stored
      .split('+')
      .map(part => {
        if (/^Key[A-Z]$/.test(part)) return part.slice(3);
        if (/^Digit(\d)$/.test(part)) return part.slice(5);
        if (part === 'Control') return isMac ? '⌃' : 'Ctrl';
        if (part === 'Super') return isMac ? '⌘' : 'Win';
        if (part === 'Alt' && isMac) return '⌥';
        if (part === 'Shift' && isMac) return '⇧';
        return part;
      })
      .join(isMac ? '' : '+');
  }

/* 设置：入口固定在侧边栏底部（不占用工具列表），面板挂在主区域末尾 */

/* 注册时机：由 app.js 启动时调用，传入主区域容器与「隐藏所有工具面板」的回调 */
window.__initSettingsEntry = function (mainEl, onHideAllTools) {
  const panel = document.createElement('section');
  panel.id = 'settings-panel';
  panel.className = 'tool-panel';
  panel.hidden = true;
  mainEl.appendChild(panel);
  const btn = document.getElementById('settings-toggle');

  function show() {
    if (onHideAllTools) onHideAllTools();
    panel.hidden = false;
    btn.classList.add('active');
  }
  window.__hideSettings = function () {
    panel.hidden = true;
    btn.classList.remove('active');
  };
  btn.addEventListener('click', show);

  buildSettingsUI(panel);
};

function buildSettingsUI(panel) {
      panel.innerHTML = `
        <div class="tool-header">
          <h2>设置</h2>
          <p class="tool-desc">配置工具显示、快捷键和窗口行为，并检查版本更新。</p>
        </div>

        <div class="card">
          <h3>侧边栏工具</h3>
          <p class="hint">拖动左侧手柄调整顺序；取消勾选可隐藏，隐藏的工具仍可通过顶部搜索使用。</p>
          <div class="tool-visibility-list js-tool-visibility"></div>
          <div class="hint js-tool-visibility-hint" role="status" aria-live="polite"></div>
        </div>

        <div class="card">
          <h3>全局快捷键</h3>
          <div class="setting-row">
            <span class="setting-label">唤起 / 隐藏窗口</span>
            <span class="sc-display js-sc-display">Alt+Q</span>
            <button type="button" class="btn js-record">修改</button>
          </div>
          <div class="hint js-sc-hint">按下组合键即可在任意界面唤起 / 隐藏工具箱（需包含 Ctrl / Alt / Shift 其中之一）</div>
        </div>

        <div class="card">
          <h3>启动与窗口</h3>
          <label class="setting-row">
            <span class="setting-label">开机自动启动</span>
            <input type="checkbox" class="js-autostart" />
          </label>
          <label class="setting-row">
            <span class="setting-label">窗口置顶（始终保持在其他窗口之上）</span>
            <input type="checkbox" class="js-topmost" />
          </label>
          <label class="setting-row">
            <span class="setting-label">点 × 隐藏到托盘（取消后点 × 直接退出）</span>
            <input type="checkbox" class="js-closetray" />
          </label>
        </div>

        <div class="card">
          <h3>版本更新</h3>
          <div class="setting-row">
            <span class="setting-label">当前版本 <span class="js-current-version">获取中…</span></span>
            <button type="button" class="btn js-check-update">检查更新</button>
            <button type="button" class="btn btn-primary js-install-update" hidden>立即更新</button>
            <button type="button" class="btn btn-ghost js-release-update" hidden>发布页</button>
          </div>
          <div class="hint js-update-hint" role="status" aria-live="polite">检查新版本并自动下载安装，完成后工具箱会自动重启。</div>
        </div>`;

      const scDisplay = panel.querySelector('.js-sc-display');
      const scHint = panel.querySelector('.js-sc-hint');
      const recordBtn = panel.querySelector('.js-record');
      const autostartChk = panel.querySelector('.js-autostart');
      const topmostChk = panel.querySelector('.js-topmost');
      const closeTrayChk = panel.querySelector('.js-closetray');
      const currentVersion = panel.querySelector('.js-current-version');
      const checkUpdate = panel.querySelector('.js-check-update');
      const installUpdate = panel.querySelector('.js-install-update');
      const releaseUpdate = panel.querySelector('.js-release-update');
      const updateHint = panel.querySelector('.js-update-hint');

      const visibilityList = panel.querySelector('.js-tool-visibility');
      const visibilityHint = panel.querySelector('.js-tool-visibility-hint');
      const hidden = hiddenTools();
      let dragState = null;
      function moveTool(id, targetId, after) {
        const ids = Array.from(visibilityList.children, row => row.dataset.toolId);
        if (id === targetId || !ids.includes(id) || !ids.includes(targetId)) return;
        ids.splice(ids.indexOf(id), 1);
        ids.splice(ids.indexOf(targetId) + (after ? 1 : 0), 0, id);
        if (!window.__setToolOrder(ids)) {
          visibilityHint.textContent = '排序保存失败，请检查本机存储空间。';
          return;
        }
        const rows = new Map(Array.from(visibilityList.children, row => [row.dataset.toolId, row]));
        ids.forEach(key => visibilityList.appendChild(rows.get(key)));
        visibilityHint.textContent = '';
      }
      function clearDropIndicator() {
        visibilityList.querySelectorAll('.drop-before, .drop-after').forEach(el => el.classList.remove('drop-before', 'drop-after'));
      }
      function dropTargetAt(clientY) {
        const rows = Array.from(visibilityList.children).filter(row => row !== dragState?.row);
        if (!rows.length) return null;
        let target = rows[0];
        for (const row of rows) {
          const rect = row.getBoundingClientRect();
          if (clientY < rect.top) {
            target = row;
            break;
          }
          target = row;
          if (clientY <= rect.bottom) break;
        }
        const rect = target.getBoundingClientRect();
        return { row: target, after: clientY > rect.top + rect.height / 2 };
      }
      function updateDropIndicator(clientY) {
        clearDropIndicator();
        const target = dropTargetAt(clientY);
        if (!target) return null;
        target.row.classList.add(target.after ? 'drop-after' : 'drop-before');
        return target;
      }
      function finishDrag(clientY) {
        if (!dragState) return;
        const id = dragState.id;
        const target = updateDropIndicator(clientY);
        dragState.row.classList.remove('dragging');
        dragState = null;
        clearDropIndicator();
        if (target) moveTool(id, target.row.dataset.toolId, target.after);
      }
      orderedTools().forEach(tool => {
        const row = document.createElement('div');
        row.className = 'tool-visibility-item';
        row.dataset.toolId = tool.id;
        const handle = document.createElement('span');
        handle.className = 'tool-drag-handle';
        handle.textContent = '⠿';
        handle.title = '拖动调整顺序';
        handle.setAttribute('aria-hidden', 'true');
        handle.addEventListener('pointerdown', e => {
          if (e.button !== 0 || dragState) return;
          e.preventDefault();
          dragState = { id: tool.id, row, pointerId: e.pointerId };
          handle.setPointerCapture?.(e.pointerId);
          row.classList.add('dragging');
          updateDropIndicator(e.clientY);
        });
        handle.addEventListener('pointermove', e => {
          if (!dragState || dragState.pointerId !== e.pointerId) return;
          e.preventDefault();
          updateDropIndicator(e.clientY);
        });
        handle.addEventListener('pointerup', e => {
          if (!dragState || dragState.pointerId !== e.pointerId) return;
          e.preventDefault();
          handle.releasePointerCapture?.(e.pointerId);
          finishDrag(e.clientY);
        });
        handle.addEventListener('pointercancel', e => {
          if (!dragState || dragState.pointerId !== e.pointerId) return;
          e.preventDefault();
          dragState.row.classList.remove('dragging');
          dragState = null;
          clearDropIndicator();
        });
        const name = document.createElement('span');
        name.className = 'tool-visibility-name';
        name.textContent = tool.name;
        const up = document.createElement('button');
        up.type = 'button'; up.className = 'tool-order-button'; up.textContent = '↑';
        up.title = '上移'; up.setAttribute('aria-label', `上移${tool.name}`);
        up.addEventListener('click', () => { if (row.previousElementSibling) moveTool(tool.id, row.previousElementSibling.dataset.toolId, false); });
        const down = document.createElement('button');
        down.type = 'button'; down.className = 'tool-order-button'; down.textContent = '↓';
        down.title = '下移'; down.setAttribute('aria-label', `下移${tool.name}`);
        down.addEventListener('click', () => { if (row.nextElementSibling) moveTool(tool.id, row.nextElementSibling.dataset.toolId, true); });
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.setAttribute('aria-label', `显示${tool.name}`);
        checkbox.checked = !hidden.has(tool.id);
        checkbox.addEventListener('change', () => {
          if (!window.__setToolVisibility(tool.id, checkbox.checked)) {
            checkbox.checked = !checkbox.checked;
            visibilityHint.textContent = '保存失败，请检查本机存储空间。';
          } else {
            visibilityHint.textContent = '';
          }
        });
        row.append(handle, name, up, down, checkbox);
        visibilityList.appendChild(row);
      });

      tauriInvoke('get_app_version')
        .then(version => { currentVersion.textContent = 'v' + version.replace(/^v/, ''); })
        .catch(() => { currentVersion.textContent = '获取失败'; });
      checkUpdate.addEventListener('click', async () => {
        checkUpdate.disabled = true;
        checkUpdate.textContent = '检查中…';
        installUpdate.hidden = true;
        releaseUpdate.hidden = true;
        updateHint.textContent = '正在检查最新版本…';
        try {
          const result = await window.toolboxUpdates.check();
          if (result.newer && isMac) {
            updateHint.textContent = '发现新版本 ' + result.latest + '，请打开发布页下载最新 macOS 安装包。';
            installUpdate.hidden = true;
            releaseUpdate.hidden = false;
          } else {
            updateHint.textContent = result.newer
              ? '发现新版本 ' + result.latest + '，可直接更新；完成后会自动重启。'
              : '当前已是最新版本（最新版本 ' + result.latest + '）。';
            installUpdate.hidden = !result.newer;
          }
        } catch (error) {
          const reason = typeof error === 'string' ? error : error && error.message;
          updateHint.textContent = '检查失败：' + (reason || '请稍后重试。');
          releaseUpdate.hidden = false;
        } finally {
          checkUpdate.disabled = false;
          checkUpdate.textContent = '检查更新';
        }
      });
      installUpdate.addEventListener('click', async () => {
        installUpdate.disabled = true;
        checkUpdate.disabled = true;
        releaseUpdate.hidden = true;
        installUpdate.textContent = '更新中…';
        updateHint.textContent = '正在下载并校验更新，完成后会自动重启…';
        try {
          const version = await window.toolboxUpdates.install();
          updateHint.textContent = version + ' 已下载并校验完成，正在自动重启…';
        } catch (error) {
          const reason = typeof error === 'string' ? error : error && error.message;
          updateHint.textContent = '更新失败：' + (reason || '请稍后重试或打开发布页查看。');
          releaseUpdate.hidden = false;
          installUpdate.disabled = false;
          checkUpdate.disabled = false;
          installUpdate.textContent = '立即更新';
        }
      });
      releaseUpdate.addEventListener('click', () => {
        window.toolboxUpdates.openRelease().catch(() => {
          updateHint.textContent = '无法打开下载页面，请稍后重试。';
        });
      });

      let recording = false;

      function storedShortcut() {
        return localStorage.getItem(SC_KEY) || DEFAULT_SHORTCUT;
      }

      function refreshShortcut() {
        scDisplay.textContent = prettyShortcut(storedShortcut());
      }

      function setHint(text, isErr) {
        scHint.textContent = text;
        scHint.classList.toggle('err', !!isErr);
      }

      function setRecording(on) {
        recording = on;
        recordBtn.textContent = on ? '取消 (Esc)' : '修改';
        if (on) {
          scDisplay.textContent = '请按下组合键…';
          scDisplay.classList.add('recording');
          setHint('按下想使用的新组合键（需包含 Ctrl / Alt / Shift 其中之一），Esc 取消', false);
        } else {
          scDisplay.classList.remove('recording');
          refreshShortcut();
          setHint('按下组合键即可在任意界面唤起 / 隐藏工具箱（需包含 Ctrl / Alt / Shift 其中之一）', false);
        }
      }

      recordBtn.addEventListener('click', () => setRecording(!recording));

      function onKeyDown(e) {
        if (!recording) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') { setRecording(false); return; }

        const mods = [];
        if (e.ctrlKey) mods.push('Control');
        if (e.altKey) mods.push('Alt');
        if (e.shiftKey) mods.push('Shift');
        if (e.metaKey) mods.push('Super');

        const main = codeToMain(e.code);
        if (!main) return; // 纯修饰键，等待主键
        if (mods.length === 0) {
          setHint('✕ 全局快捷键需要至少一个修饰键（Ctrl / Alt / Shift）', true);
          return;
        }

        const stored = [...mods, main].join('+');
        setHint('正在应用…', false);
        tauriInvoke('set_shortcut', { shortcut: stored })
          .then(() => {
            localStorage.setItem(SC_KEY, stored);
            setRecording(false);
            setHint(`✓ 已生效：${prettyShortcut(stored)}`, false);
          })
          .catch(err => {
            setRecording(false);
            setHint(`✕ 注册失败（可能与其他程序冲突）：${err && err.message || err}`, true);
          });
      }
      window.addEventListener('keydown', onKeyDown, true);

      /* ---- 开机自启 ---- */
      tauriInvoke('get_autostart').then(v => { autostartChk.checked = !!v; }).catch(() => {});
      autostartChk.addEventListener('change', () => {
        tauriInvoke('set_autostart', { enabled: autostartChk.checked })
          .catch(() => {
            autostartChk.checked = !autostartChk.checked; // 失败回滚
            setHint('✕ 开机自启设置失败', true);
          });
      });

      /* ---- 窗口置顶 ---- */
      topmostChk.checked = localStorage.getItem('toolbox.alwaysTop') === '1';
      topmostChk.addEventListener('change', () => {
        localStorage.setItem('toolbox.alwaysTop', topmostChk.checked ? '1' : '0');
        tauriInvoke('set_always_on_top', { enabled: topmostChk.checked });
      });

      /* ---- 关闭行为 ---- */
      closeTrayChk.checked = localStorage.getItem('toolbox.closeToTray') !== '0'; // 默认隐藏到托盘
      closeTrayChk.addEventListener('change', () => {
        localStorage.setItem('toolbox.closeToTray', closeTrayChk.checked ? '1' : '0');
        tauriInvoke('set_close_to_tray', { enabled: closeTrayChk.checked });
      });

      refreshShortcut();
    }
})();

