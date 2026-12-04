/* 工具：轻量 HTTP 接口请求 */
(function () {
  'use strict';

  const STORE_KEY = 'toolbox.http.saved.v1';
  const FOLDERS_KEY = 'toolbox.http.folders.v1';
  const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
  const BODY_TYPES = [
    ['none', 'none'], ['form-data', 'form-data'], ['urlencoded', 'x-www-form-urlencoded'],
    ['json', 'JSON'], ['xml', 'XML'], ['text', 'Text'], ['binary', 'Binary'], ['graphql', 'GraphQL']
  ];

  registerTool({
    id: 'http-client',
    name: '接口请求',
    icon: '⇄',
    mount(panel) {
      panel.classList.add('http-panel');
      panel.innerHTML = [
        '<div class="http-workspace">',
          '<aside class="http-saved">',
            '<div class="http-saved-head"><strong>已保存接口</strong><button type="button" class="btn btn-sm js-new">＋ 新建</button></div>',
            '<input class="text-input http-search js-search" placeholder="搜索接口" aria-label="搜索已保存接口" />',
            '<div class="http-folder-toolbar"><button type="button" class="http-root js-root">根目录</button><button type="button" class="http-folder-add js-folder-add" title="在选中目录下新建子目录">＋ 新建目录</button></div>',
            '<div class="http-saved-list js-saved-list"></div>',
            '<div class="http-saved-foot"><span class="http-saved-foot-label">新接口保存到</span><span class="http-saved-foot-path js-save-path">根目录</span></div>',
          '</aside>',
          '<section class="http-editor">',
            '<div class="http-titlebar"><div class="http-title-main"><strong>接口请求</strong><span class="http-current-name js-current-name">未命名接口</span></div><button type="button" class="btn js-save">保存接口</button></div>',
            '<div class="http-request-line">',
              '<div class="http-method-picker js-method-picker">',
                '<select class="js-method" aria-label="请求方法" hidden></select>',
                '<button type="button" class="http-method-button js-method-toggle" aria-haspopup="listbox" aria-expanded="false"><span class="http-method-label js-method-label">GET</span><span class="http-method-chevron" aria-hidden="true">⌄</span></button>',
                '<div class="http-method-menu js-method-menu" role="listbox" aria-label="选择请求方法" hidden></div>',
              '</div>',
              '<input class="text-input mono http-url js-url" type="url" placeholder="输入接口地址，例如 https://api.example.com/v1/users" aria-label="接口地址" spellcheck="false" />',
              '<button type="button" class="btn http-send js-send">发送</button>',
            '</div>',
            '<nav class="http-tabs" aria-label="请求配置">',
              '<button type="button" class="http-tab active" data-tab="params">Params <span class="js-param-count"></span></button>',
              '<button type="button" class="http-tab" data-tab="body">Body</button>',
              '<button type="button" class="http-tab" data-tab="headers">Headers <span class="js-header-count"></span></button>',
              '<button type="button" class="http-tab" data-tab="auth">Auth</button>',
            '</nav>',
            '<div class="http-tab-content">',
              '<section class="http-tab-panel js-panel-params">',
                '<div class="http-pane-hint">Query 参数会自动追加到 URL，可勾选启用或临时停用。</div>',
                '<div class="http-row-head"><span></span><span>参数名</span><span>参数值</span><span>说明</span><span></span></div>',
                '<div class="http-row-list js-params"></div>',
                '<button type="button" class="http-add-row js-add-param">＋ 添加参数</button>',
              '</section>',
              '<section class="http-tab-panel js-panel-body" hidden>',
                '<div class="http-body-types js-body-types"></div>',
                '<div class="http-body-content">',
                  '<div class="http-body-view js-body-none"><div class="http-empty">此请求没有 Body</div></div>',
                  '<div class="http-body-view js-body-form-data" hidden><div class="http-pane-hint">支持文本字段和文件字段；Content-Type 会自动生成。</div><div class="http-row-head http-form-head"><span></span><span>参数名</span><span>参数值 / 文件</span><span></span></div><div class="http-row-list js-form-rows"></div><button type="button" class="http-add-row js-add-form">＋ 添加表单项</button></div>',
                  '<div class="http-body-view js-body-urlencoded" hidden><div class="http-pane-hint">发送时自动编码为 application/x-www-form-urlencoded。</div><div class="http-row-head http-simple-head"><span></span><span>参数名</span><span>参数值</span><span>说明</span><span></span></div><div class="http-row-list js-urlencoded-rows"></div><button type="button" class="http-add-row js-add-urlencoded">＋ 添加表单项</button></div>',
                  '<div class="http-body-view js-body-json" hidden><textarea class="io-area mono js-json-body" spellcheck="false" placeholder=\"{&#10;  &quot;key&quot;: &quot;value&quot;&#10;}\"></textarea></div>',
                  '<div class="http-body-view js-body-xml" hidden><textarea class="io-area mono js-xml-body" spellcheck="false" placeholder=\"&lt;root&gt;&#10;  &lt;value&gt;example&lt;/value&gt;&#10;&lt;/root&gt;\"></textarea></div>',
                  '<div class="http-body-view js-body-text" hidden><textarea class="io-area mono js-text-body" spellcheck="false" placeholder="输入纯文本请求体"></textarea></div>',
                  '<div class="http-body-view js-body-binary" hidden><label class="http-file-pick">选择文件<input class="js-binary-file" type="file" /></label><span class="http-file-name js-binary-name">未选择文件</span><div class="http-pane-hint">文件内容将作为二进制请求体发送。</div></div>',
                  '<div class="http-body-view js-body-graphql" hidden><div class="http-graphql"><label>Query<textarea class="io-area mono js-graphql-query" spellcheck="false" placeholder=\"query {&#10;  ...&#10;}\"></textarea></label><label>Variables<textarea class="io-area mono js-graphql-vars" spellcheck="false" placeholder=\"{&#10;  &quot;id&quot;: 1&#10;}\"></textarea></label></div></div>',
                '</div>',
              '</section>',
              '<section class="http-tab-panel js-panel-headers" hidden>',
                '<div class="http-pane-hint">请求头逐行编辑。未勾选的行不会发送。</div>',
                '<div class="http-row-head"><span></span><span>参数名</span><span>参数值</span><span>说明</span><span></span></div>',
                '<div class="http-row-list js-headers"></div>',
                '<button type="button" class="http-add-row js-add-header">＋ 添加请求头</button>',
              '</section>',
              '<section class="http-tab-panel js-panel-auth" hidden>',
                '<div class="http-auth-row"><label for="http-auth-type">认证方式</label><select class="text-input js-auth-type" id="http-auth-type"><option value=\"none\">No Auth</option><option value=\"bearer\">Bearer Token</option><option value=\"basic\">Basic Auth</option><option value=\"apikey\">API Key</option></select></div>',
                '<div class="http-auth-fields js-auth-bearer\" hidden><label>Token<input class="text-input js-bearer\" type=\"password\" autocomplete=\"off\" placeholder=\"输入 Bearer Token\" /></label></div>',
                '<div class="http-auth-fields js-auth-basic\" hidden><label>用户名<input class="text-input js-basic-user\" autocomplete=\"off\" /></label><label>密码<input class="text-input js-basic-pass\" type=\"password\" autocomplete=\"off\" /></label></div>',
                '<div class="http-auth-fields js-auth-apikey\" hidden><label>参数名<input class="text-input js-api-name\" placeholder=\"X-API-Key\" /></label><label>参数值<input class="text-input js-api-value\" type=\"password\" autocomplete=\"off\" /></label><label>添加到<select class="text-input js-api-place\"><option value=\"header\">请求头</option><option value=\"query\">Query 参数</option></select></label></div>',
              '</section>',
            '</div>',
            '<section class="http-response">',
              '<div class="http-response-head"><strong>返回响应</strong><span class="http-response-status js-status\" role=\"status\" aria-live=\"polite\"></span><div class="http-response-actions"><button type="button" class="http-tab active js-res-body">Body</button><button type="button" class="http-tab js-res-headers">Headers</button><button type="button" class="btn btn-sm btn-copy js-copy">复制</button></div></div>',
              '<textarea class="io-area mono js-output" aria-label="响应内容" readonly placeholder="发送请求后显示响应结果"></textarea>',
            '</section>',
          '</section>',
        '</div>',
        '<dialog class="http-dialog js-folder-dialog"><form method="dialog"><h3 class="js-dialog-title"></h3><p class="http-dialog-hint js-dialog-hint"></p><input class="text-input js-dialog-name" maxlength="80" aria-label="目录名称" /><select class="text-input js-dialog-folder" aria-label="目标目录" hidden></select><p class="http-dialog-error js-dialog-error" role="alert"></p><div class="http-dialog-actions"><button type="button" class="btn js-dialog-cancel">取消</button><button type="submit" class="btn http-send">确定</button></div></form></dialog>'
      ].join('');

      const $ = selector => panel.querySelector(selector);
      const method = $('.js-method');
      const url = $('.js-url');
      const params = $('.js-params');
      const headers = $('.js-headers');
      const output = $('.js-output');
      const status = $('.js-status');
      const send = $('.js-send');
      const savedList = $('.js-saved-list');
      const bodyTypeButtons = $('.js-body-types');
      const methodPicker = $('.js-method-picker');
      const methodToggle = $('.js-method-toggle');
      const methodMenu = $('.js-method-menu');
      const methodLabel = $('.js-method-label');
      const bodyViews = Object.fromEntries(BODY_TYPES.map(([key]) => [key, $('.js-body-' + key)]));
      const bodyEditors = {
        json: $('.js-json-body'), xml: $('.js-xml-body'), text: $('.js-text-body'),
        graphqlQuery: $('.js-graphql-query'), graphqlVars: $('.js-graphql-vars')
      };
      let saved = loadSaved();
      let folders = loadFolders();
      let selectedFolder = '';
      const expandedFolders = new Set(folders.map(folder => folder.id));
      let currentId = null;
      let currentName = '未命名接口';
      let bodyType = 'none';
      let responseBody = '';
      let responseHeaders = '';
      let responseTab = 'body';

      function loadSaved() {
        try {
          const items = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
          return Array.isArray(items) ? items : [];
        } catch (_) { return []; }
      }
      function loadFolders() {
        try {
          const items = JSON.parse(localStorage.getItem(FOLDERS_KEY) || '[]');
          return Array.isArray(items) ? items.filter(item => item && typeof item.id === 'string' && typeof item.name === 'string') : [];
        } catch (_) { return []; }
      }
      function persistFolders(next) {
        try { localStorage.setItem(FOLDERS_KEY, JSON.stringify(next)); folders = next; return true; }
        catch (_) { status.textContent = '目录保存失败：本机存储空间不足'; return false; }
      }
      function persistSaved() {
        try { localStorage.setItem(STORE_KEY, JSON.stringify(saved)); return true; }
        catch (_) { status.textContent = '保存失败：本机存储空间不足'; return false; }
      }
      function addMethodOptions() {
        method.innerHTML = METHODS.map(value => '<option>' + value + '</option>').join('');
        methodMenu.innerHTML = '';
        METHODS.forEach(value => {
          const option = document.createElement('button');
          option.type = 'button';
          option.className = 'http-method-option method-' + value.toLowerCase();
          option.dataset.method = value;
          option.setAttribute('role', 'option');
          const badge = document.createElement('span');
          badge.className = 'http-method-dot';
          const label = document.createElement('span');
          label.textContent = value;
          option.append(badge, label);
          option.addEventListener('click', () => setMethod(value));
          option.addEventListener('keydown', event => {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            event.preventDefault();
            const options = Array.from(methodMenu.querySelectorAll('.http-method-option'));
            const current = options.indexOf(option);
            options[(current + (event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length].focus();
          });
          methodMenu.appendChild(option);
        });
        setMethod(method.value || 'GET');
      }
      function setMethod(value) {
        method.value = value;
        methodLabel.textContent = value;
        methodLabel.className = 'http-method-label js-method-label method-' + value.toLowerCase();
        methodMenu.querySelectorAll('.http-method-option').forEach(option => {
          option.classList.toggle('active', option.dataset.method === value);
          option.setAttribute('aria-selected', option.dataset.method === value ? 'true' : 'false');
        });
        methodMenu.hidden = true;
        methodToggle.setAttribute('aria-expanded', 'false');
      }
      function toggleMethodMenu(open) {
        methodMenu.hidden = typeof open === 'boolean' ? !open : !methodMenu.hidden;
        methodToggle.setAttribute('aria-expanded', methodMenu.hidden ? 'false' : 'true');
        if (!methodMenu.hidden) {
          const selected = methodMenu.querySelector('.http-method-option.active');
          if (selected) selected.focus();
        }
      }
      function makeInput(className, placeholder, value) {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'text-input ' + className;
        input.placeholder = placeholder;
        input.value = value || '';
        return input;
      }
      function makeRow(container, kind, data) {
        const item = data || {};
        const row = document.createElement('div');
        row.className = 'http-kv-row' + (kind === 'form' ? ' http-form-row' : '');
        const enabled = document.createElement('input');
        enabled.type = 'checkbox';
        enabled.className = 'js-row-enabled';
        enabled.checked = item.enabled !== false;
        enabled.setAttribute('aria-label', '启用此行');
        const key = makeInput('js-row-key', kind === 'header' ? 'Header 名称' : '参数名', item.key);
        const valueWrap = document.createElement('div');
        valueWrap.className = 'http-row-value';
        let value;
        if (kind === 'form') {
          const type = document.createElement('select');
          type.className = 'text-input http-value-kind js-form-kind';
          type.innerHTML = '<option value=\"text\">Text</option><option value=\"file\">File</option>';
          type.value = item.fileName ? 'file' : 'text';
          value = makeInput('js-row-value', '参数值', item.value);
          const file = document.createElement('input');
          file.type = 'file';
          file.className = 'js-form-file';
          file.hidden = true;
          const fileName = document.createElement('span');
          fileName.className = 'http-file-name js-form-file-name';
          fileName.textContent = item.fileName ? item.fileName + '（请重新选择）' : '未选择文件';
          valueWrap.append(type, value, file, fileName);
          row._fileName = item.fileName || '';
          row._file = null;
          type.addEventListener('change', () => {
            const isFile = type.value === 'file';
            value.hidden = isFile;
            file.hidden = !isFile;
            fileName.hidden = !isFile;
          });
          file.addEventListener('change', () => {
            row._file = file.files && file.files[0] || null;
            row._fileName = row._file ? row._file.name : '';
            fileName.textContent = row._fileName || '未选择文件';
          });
          if (type.value === 'file') { value.hidden = true; file.hidden = false; fileName.hidden = false; }
          else { file.hidden = true; fileName.hidden = true; }
        } else {
          value = makeInput('js-row-value', '参数值', item.value);
          valueWrap.appendChild(value);
        }
        const description = kind === 'form' ? null : makeInput('js-row-desc', '说明', item.description);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'http-row-remove';
        remove.textContent = '×';
        remove.title = '删除此行';
        remove.setAttribute('aria-label', '删除此行');
        remove.addEventListener('click', () => { row.remove(); updateCounts(); });
        row.append(enabled, key, valueWrap);
        if (description) row.appendChild(description);
        row.appendChild(remove);
        container.appendChild(row);
        key.addEventListener('input', updateCounts);
        return row;
      }
      function rowData(container, kind) {
        return Array.from(container.querySelectorAll('.http-kv-row')).map(row => ({
          enabled: row.querySelector('.js-row-enabled').checked,
          key: row.querySelector('.js-row-key').value,
          value: row.querySelector('.js-row-value').value,
          description: row.querySelector('.js-row-desc') ? row.querySelector('.js-row-desc').value : '',
          fileName: kind === 'form' ? row._fileName || '' : ''
        }));
      }
      function updateCounts() {
        $('.js-param-count').textContent = params.querySelectorAll('.http-kv-row').length || '';
        $('.js-header-count').textContent = headers.querySelectorAll('.http-kv-row').length || '';
      }
      function clearRows(container) { container.innerHTML = ''; }
      function fillRows(container, kind, values) {
        clearRows(container);
        (values && values.length ? values : [{}]).forEach(item => makeRow(container, kind, item));
      }
      function showTab(name) {
        panel.querySelectorAll('.http-tab[data-tab]').forEach(button => button.classList.toggle('active', button.dataset.tab === name));
        ['params', 'body', 'headers', 'auth'].forEach(key => {
          $('.js-panel-' + key).hidden = key !== name;
        });
      }
      function showBodyType(type) {
        bodyType = type;
        bodyTypeButtons.querySelectorAll('.http-body-type').forEach(button => button.classList.toggle('active', button.dataset.type === type));
        BODY_TYPES.forEach(([key]) => { bodyViews[key].hidden = key !== type; });
      }
      function setAuthVisibility() {
        const type = $('.js-auth-type').value;
        $('.js-auth-bearer').hidden = type !== 'bearer';
        $('.js-auth-basic').hidden = type !== 'basic';
        $('.js-auth-apikey').hidden = type !== 'apikey';
      }
      function setResponseTab(which) {
        responseTab = which;
        $('.js-res-body').classList.toggle('active', which === 'body');
        $('.js-res-headers').classList.toggle('active', which === 'headers');
        output.value = which === 'body' ? responseBody : responseHeaders;
      }
      function renderSaved() {
        savedList.innerHTML = '';
        const query = $('.js-search').value.trim().toLowerCase();
        $('.js-root').classList.toggle('active', !selectedFolder);
        $('.js-folder-add').title = '在“' + folderPath(selectedFolder) + '”下新建目录';
        $('.js-save-path').textContent = folderPath(selectedFolder);
        $('.http-saved-foot').title = folderPath(selectedFolder);
        const matches = item => !query || (item.name || '').toLowerCase().includes(query) || (item.url || '').toLowerCase().includes(query);
        const folderIds = new Set(folders.map(folder => folder.id));
        const parentOf = item => folderIds.has(item.folderId) ? item.folderId : '';
        function hasMatches(folder, seen) {
          if (seen.has(folder.id)) return false;
          const visited = new Set(seen).add(folder.id);
          return folder.name.toLowerCase().includes(query) || saved.some(item => parentOf(item) === folder.id && matches(item)) ||
            folders.some(child => child.parentId === folder.id && hasMatches(child, visited));
        }
        if (!folders.length && !saved.some(matches)) {
          const empty = document.createElement('div');
          empty.className = 'http-saved-empty';
          empty.textContent = saved.length ? '没有匹配的接口' : '还没有保存的接口或目录';
          savedList.appendChild(empty);
          return;
        }
        function renderItem(item, depth) {
          const row = document.createElement('div');
          row.className = 'http-saved-item' + (item.id === currentId ? ' active' : '');
          row.style.paddingLeft = Math.min(depth * 12, 96) + 'px';
          const open = document.createElement('button');
          open.type = 'button';
          open.className = 'http-saved-open';
          if (item.id === currentId) open.setAttribute('aria-current', 'true');
          const verb = document.createElement('span');
          verb.className = 'http-saved-method method-' + item.method.toLowerCase();
          verb.textContent = item.method;
          const text = document.createElement('span');
          text.className = 'http-saved-text';
          const name = document.createElement('strong');
          name.textContent = item.name;
          const address = document.createElement('small');
          address.textContent = item.url || '未设置 URL';
          text.append(name, address);
          open.append(verb, text);
          open.addEventListener('click', () => loadRequest(item));
          const move = document.createElement('button');
          move.type = 'button';
          move.className = 'http-tree-action http-move-action';
          move.innerHTML = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6a2 2 0 0 1 2-2h3l1.5 1.5h6a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z"/><path d="M6.5 11h7m-2.5-2.5 2.5 2.5-2.5 2.5"/></svg>';
          move.title = '移动接口到目录';
          move.setAttribute('aria-label', '移动接口 ' + item.name);
          move.addEventListener('click', () => moveRequest(item));
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'http-saved-remove';
          remove.textContent = '×';
          remove.title = '删除已保存接口';
          remove.setAttribute('aria-label', '删除已保存接口 ' + item.name);
          remove.addEventListener('click', () => {
            saved = saved.filter(entry => entry.id !== item.id);
            if (currentId === item.id) createNew();
            persistSaved();
            renderSaved();
          });
          row.append(open, move, remove);
          savedList.appendChild(row);
        }
        function renderBranch(parentId, depth, seen) {
          folders.filter(folder => (folder.parentId || '') === parentId && !seen.has(folder.id)).forEach(folder => {
            if (query && !hasMatches(folder, seen)) return;
            const row = document.createElement('div');
            row.className = 'http-folder-row' + (selectedFolder === folder.id ? ' active' : '');
            row.style.paddingLeft = Math.min(depth * 12, 96) + 'px';
            const toggle = document.createElement('button');
            toggle.type = 'button';
            toggle.className = 'http-folder-toggle';
            const expanded = query || expandedFolders.has(folder.id);
            toggle.textContent = expanded ? '▾' : '▸';
            toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
            toggle.setAttribute('aria-label', (expanded ? '折叠目录 ' : '展开目录 ') + folder.name);
            toggle.addEventListener('click', () => {
              if (expandedFolders.has(folder.id)) expandedFolders.delete(folder.id); else expandedFolders.add(folder.id);
              renderSaved();
            });
            const select = document.createElement('button');
            select.type = 'button';
            select.className = 'http-folder-select';
            select.setAttribute('aria-pressed', selectedFolder === folder.id ? 'true' : 'false');
            select.innerHTML = '<svg class="http-folder-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 5.5a2 2 0 0 1 2-2h3l1.6 1.7h6.4a2 2 0 0 1 2 2v7.3a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z"/></svg>';
            const folderName = document.createElement('span');
            folderName.className = 'http-folder-name';
            folderName.textContent = folder.name;
            select.appendChild(folderName);
            select.title = '选择“' + folder.name + '”作为新接口的保存目录';
            select.addEventListener('click', () => { selectedFolder = folder.id; expandedFolders.add(folder.id); renderSaved(); });
            const rename = document.createElement('button');
            rename.type = 'button'; rename.className = 'http-tree-action'; rename.textContent = '✎';
            rename.title = '重命名目录'; rename.setAttribute('aria-label', '重命名目录 ' + folder.name);
            rename.addEventListener('click', () => editFolder(folder));
            const remove = document.createElement('button');
            remove.type = 'button'; remove.className = 'http-tree-action http-folder-remove'; remove.textContent = '×';
            remove.title = '删除空目录'; remove.setAttribute('aria-label', '删除目录 ' + folder.name);
            remove.addEventListener('click', () => {
              if (folders.some(child => child.parentId === folder.id) || saved.some(item => parentOf(item) === folder.id)) {
                status.textContent = '请先移走目录内的接口和子目录'; return;
              }
              if (!window.confirm('删除空目录“' + folder.name + '”？')) return;
              if (persistFolders(folders.filter(entry => entry.id !== folder.id))) {
                if (selectedFolder === folder.id) selectedFolder = folder.parentId || '';
                renderSaved();
              }
            });
            row.append(toggle, select, rename, remove);
            savedList.appendChild(row);
            if (expanded) renderBranch(folder.id, depth + 1, new Set(seen).add(folder.id));
          });
          saved.filter(item => parentOf(item) === parentId && matches(item)).forEach(item => renderItem(item, depth));
        }
        renderBranch('', 0, new Set());
        if (!savedList.childElementCount) {
          const empty = document.createElement('div'); empty.className = 'http-saved-empty';
          empty.textContent = '没有匹配的接口或目录'; savedList.appendChild(empty);
        }
      }
      function showFolderDialog(title, hint, value, options, onSubmit) {
        const dialog = $('.js-folder-dialog');
        const name = $('.js-dialog-name');
        const select = $('.js-dialog-folder');
        const error = $('.js-dialog-error');
        $('.js-dialog-title').textContent = title;
        $('.js-dialog-hint').textContent = hint;
        name.hidden = !!options; select.hidden = !options;
        name.value = value || ''; error.textContent = '';
        if (options) {
          select.innerHTML = '';
          options.forEach(item => { const option = document.createElement('option'); option.value = item.id; option.textContent = item.name; select.appendChild(option); });
          select.value = value || '';
        }
        dialog.querySelector('form').onsubmit = event => {
          event.preventDefault();
          const result = onSubmit(options ? select.value : name.value.trim());
          if (result) { error.textContent = result; return; }
          dialog.close();
        };
        dialog.showModal();
        (options ? select : name).focus();
      }
      function editFolder(folder) {
        const parentId = folder ? folder.parentId || '' : selectedFolder;
        showFolderDialog(folder ? '重命名目录' : '新建目录', folder ? '修改当前目录的名称。' : '创建位置：' + folderPath(parentId), folder ? folder.name : '', null, name => {
          if (!name) return '请输入目录名称';
          if (folders.some(entry => entry.id !== (folder && folder.id) && (entry.parentId || '') === parentId && entry.name === name)) return '同级目录已有这个名称';
          const id = folder ? folder.id : 'folder-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
          const next = folder ? folders.map(entry => entry.id === id ? { ...entry, name } : entry) : [...folders, { id, name, parentId }];
          if (!persistFolders(next)) return '保存失败，请检查本机存储空间';
          if (parentId) expandedFolders.add(parentId);
          expandedFolders.add(id); selectedFolder = id; renderSaved();
        });
      }
      function folderPath(id) {
        const names = []; const seen = new Set();
        while (id && !seen.has(id)) {
          seen.add(id); const folder = folders.find(entry => entry.id === id);
          if (!folder) break;
          names.unshift(folder.name); id = folder.parentId || '';
        }
        return names.length ? '根目录 / ' + names.join(' / ') : '根目录';
      }
      function moveRequest(item) {
        const options = [{ id: '', name: '根目录' }, ...folders.map(folder => ({ id: folder.id, name: folderPath(folder.id) }))];
        showFolderDialog('移动接口', '选择“' + item.name + '”的新位置。', item.folderId || '', options, folderId => {
          const before = saved;
          saved = saved.map(entry => entry.id === item.id ? { ...entry, folderId } : entry);
          if (!persistSaved()) { saved = before; return '保存失败，请检查本机存储空间'; }
          selectedFolder = folderId;
          let parentId = folderId; const seen = new Set();
          while (parentId && !seen.has(parentId)) { seen.add(parentId); expandedFolders.add(parentId); const folder = folders.find(entry => entry.id === parentId); parentId = folder && folder.parentId || ''; }
          renderSaved();
        });
      }
      function captureRequest(name) {
        return {
          id: currentId || ('req-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)),
          folderId: currentId ? (saved.find(entry => entry.id === currentId) || {}).folderId || '' : selectedFolder,
          name: name || currentName,
          method: method.value,
          url: url.value.trim(),
          params: rowData(params, 'param'),
          headers: rowData(headers, 'header'),
          auth: {
            type: $('.js-auth-type').value,
            bearer: $('.js-bearer').value,
            basicUser: $('.js-basic-user').value,
            basicPass: $('.js-basic-pass').value,
            apiName: $('.js-api-name').value,
            apiValue: $('.js-api-value').value,
            apiPlace: $('.js-api-place').value
          },
          bodyType,
          body: {
            json: bodyEditors.json.value, xml: bodyEditors.xml.value, text: bodyEditors.text.value,
            graphqlQuery: bodyEditors.graphqlQuery.value, graphqlVars: bodyEditors.graphqlVars.value,
            form: rowData($('.js-form-rows'), 'form'),
            urlencoded: rowData($('.js-urlencoded-rows'), 'urlencoded'),
            binaryName: $('.js-binary-file').files[0] ? $('.js-binary-file').files[0].name : $('.js-binary-name').dataset.fileName || ''
          }
        };
      }
      function loadRequest(item) {
        currentId = item.id;
        selectedFolder = item.folderId || '';
        currentName = item.name || '未命名接口';
        $('.js-current-name').textContent = currentName;
        setMethod(METHODS.includes(item.method) ? item.method : 'GET');
        url.value = item.url || '';
        fillRows(params, 'param', item.params);
        fillRows(headers, 'header', item.headers);
        const auth = item.auth || {};
        $('.js-auth-type').value = auth.type || 'none';
        $('.js-bearer').value = auth.bearer || '';
        $('.js-basic-user').value = auth.basicUser || '';
        $('.js-basic-pass').value = auth.basicPass || '';
        $('.js-api-name').value = auth.apiName || '';
        $('.js-api-value').value = auth.apiValue || '';
        $('.js-api-place').value = auth.apiPlace || 'header';
        setAuthVisibility();
        const body = item.body || {};
        bodyEditors.json.value = body.json || '';
        bodyEditors.xml.value = body.xml || '';
        bodyEditors.text.value = body.text || '';
        bodyEditors.graphqlQuery.value = body.graphqlQuery || '';
        bodyEditors.graphqlVars.value = body.graphqlVars || '';
        fillRows($('.js-form-rows'), 'form', body.form);
        fillRows($('.js-urlencoded-rows'), 'urlencoded', body.urlencoded);
        $('.js-binary-file').value = '';
        $('.js-binary-name').textContent = body.binaryName ? body.binaryName + '（请重新选择文件）' : '未选择文件';
        $('.js-binary-name').dataset.fileName = body.binaryName || '';
        showBodyType(BODY_TYPES.some(([key]) => key === item.bodyType) ? item.bodyType : 'none');
        updateCounts();
        renderSaved();
      }
      function createNew() {
        currentId = null;
        currentName = '未命名接口';
        $('.js-current-name').textContent = currentName;
        setMethod('GET');
        url.value = '';
        fillRows(params, 'param');
        fillRows(headers, 'header');
        $('.js-auth-type').value = 'none';
        $('.js-bearer').value = '';
        $('.js-basic-user').value = '';
        $('.js-basic-pass').value = '';
        $('.js-api-name').value = '';
        $('.js-api-value').value = '';
        $('.js-api-place').value = 'header';
        setAuthVisibility();
        Object.values(bodyEditors).forEach(editor => { editor.value = ''; });
        fillRows($('.js-form-rows'), 'form');
        fillRows($('.js-urlencoded-rows'), 'urlencoded');
        $('.js-binary-file').value = '';
        $('.js-binary-name').textContent = '未选择文件';
        $('.js-binary-name').dataset.fileName = '';
        showBodyType('none');
        showTab('params');
        responseBody = '';
        responseHeaders = '';
        output.value = '';
        setResponseTab('body');
        status.textContent = '';
        renderSaved();
      }
      function saveRequest() {
        let item;
        if (currentId && saved.some(entry => entry.id === currentId)) {
          item = captureRequest(currentName);
          saved = saved.map(entry => entry.id === currentId ? item : entry);
        } else {
          let suggested = '未命名接口';
          if (url.value.trim()) {
            try { suggested = method.value + ' ' + (new URL(url.value).pathname || '/'); } catch (_) { suggested = method.value + ' 接口'; }
          }
          const name = window.prompt('给这个接口起个名字：', suggested);
          if (name === null) return;
          currentName = name.trim() || suggested;
          currentId = null;
          item = captureRequest(currentName);
          currentId = item.id;
          saved.unshift(item);
        }
        $('.js-current-name').textContent = currentName;
        persistSaved();
        renderSaved();
        status.textContent = '接口已保存到本机';
      }
      function toBase64(bytes) {
        let binary = '';
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
          binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        return btoa(binary);
      }
      function addQuery(urlObject, key, value) {
        urlObject.searchParams.append(key, value);
      }
      function checkedRows(container) {
        return Array.from(container.querySelectorAll('.http-kv-row')).filter(row =>
          row.querySelector('.js-row-enabled').checked && row.querySelector('.js-row-key').value.trim()
        );
      }
      async function buildRequest() {
        let parsedUrl;
        try { parsedUrl = new URL(url.value.trim()); }
        catch (_) { throw new Error('请输入有效的完整 URL（包含 http:// 或 https://）'); }
        if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error('仅支持 HTTP 和 HTTPS 地址');
        checkedRows(params).forEach(row => addQuery(parsedUrl, row.querySelector('.js-row-key').value.trim(), row.querySelector('.js-row-value').value));
        const headerPairs = checkedRows(headers).map(row => [
          row.querySelector('.js-row-key').value.trim(), row.querySelector('.js-row-value').value
        ]);
        const hasHeader = name => headerPairs.some(([key]) => key.toLowerCase() === name.toLowerCase());
        const authType = $('.js-auth-type').value;
        if (authType === 'bearer' && $('.js-bearer').value) {
          if (!hasHeader('Authorization')) headerPairs.push(['Authorization', 'Bearer ' + $('.js-bearer').value]);
        } else if (authType === 'basic') {
          const userPass = $('.js-basic-user').value + ':' + $('.js-basic-pass').value;
          const encoded = toBase64(new TextEncoder().encode(userPass));
          if (!hasHeader('Authorization')) headerPairs.push(['Authorization', 'Basic ' + encoded]);
        } else if (authType === 'apikey' && $('.js-api-name').value.trim()) {
          const key = $('.js-api-name').value.trim();
          const value = $('.js-api-value').value;
          if ($('.js-api-place').value === 'query') addQuery(parsedUrl, key, value);
          else if (!hasHeader(key)) headerPairs.push([key, value]);
        }
        const request = {
          method: method.value, url: parsedUrl.toString(), headers: headerPairs,
          body_type: bodyType, body: '', body_base64: '', form: []
        };
        if (bodyType === 'json') {
          request.body = bodyEditors.json.value;
          if (request.body && !hasHeader('Content-Type')) headerPairs.push(['Content-Type', 'application/json']);
        } else if (bodyType === 'xml') {
          request.body = bodyEditors.xml.value;
          if (request.body && !hasHeader('Content-Type')) headerPairs.push(['Content-Type', 'application/xml']);
        } else if (bodyType === 'text') {
          request.body = bodyEditors.text.value;
          if (request.body && !hasHeader('Content-Type')) headerPairs.push(['Content-Type', 'text/plain; charset=utf-8']);
        } else if (bodyType === 'urlencoded') {
          const encoded = new URLSearchParams();
          checkedRows($('.js-urlencoded-rows')).forEach(row => encoded.append(row.querySelector('.js-row-key').value.trim(), row.querySelector('.js-row-value').value));
          request.body = encoded.toString();
          if (request.body && !hasHeader('Content-Type')) headerPairs.push(['Content-Type', 'application/x-www-form-urlencoded']);
        } else if (bodyType === 'form-data') {
          for (const row of checkedRows($('.js-form-rows'))) {
            const key = row.querySelector('.js-row-key').value.trim();
            if (row.querySelector('.js-form-kind').value === 'file') {
              const file = row._file;
              if (!file) throw new Error('请重新选择表单文件：' + key);
              request.form.push({ name: key, value: '', file_name: file.name, file_base64: toBase64(new Uint8Array(await file.arrayBuffer())) });
            } else {
              request.form.push({ name: key, value: row.querySelector('.js-row-value').value, file_name: null, file_base64: null });
            }
          }
          for (let i = headerPairs.length - 1; i >= 0; i--) if (headerPairs[i][0].toLowerCase() === 'content-type') headerPairs.splice(i, 1);
        } else if (bodyType === 'binary') {
          const file = $('.js-binary-file').files[0];
          if (!file) throw new Error('请先选择要发送的二进制文件');
          request.body_base64 = toBase64(new Uint8Array(await file.arrayBuffer()));
          if (file.type && !hasHeader('Content-Type')) headerPairs.push(['Content-Type', file.type]);
        } else if (bodyType === 'graphql') {
          const query = bodyEditors.graphqlQuery.value.trim();
          if (!query) throw new Error('请输入 GraphQL Query');
          let variables = {};
          const variablesText = bodyEditors.graphqlVars.value.trim();
          if (variablesText) {
            try { variables = JSON.parse(variablesText); }
            catch (_) { throw new Error('GraphQL Variables 不是有效 JSON'); }
          }
          request.body = JSON.stringify({ query, variables });
          if (!hasHeader('Content-Type')) headerPairs.push(['Content-Type', 'application/json']);
        }
        return request;
      }
      async function sendRequest() {
        if (send.disabled) return;
        send.disabled = true;
        send.textContent = '请求中…';
        status.textContent = '正在准备请求…';
        try {
          const request = await buildRequest();
          status.textContent = '正在发送请求…';
          responseBody = '';
          responseHeaders = '';
          output.value = '';
          setResponseTab('body');
          const response = await tauriInvoke('send_http_request', { request });
          responseBody = response.body;
          responseHeaders = response.headers.map(([name, value]) => name + ': ' + value).join('\n');
          const note = response.truncated ? ' · 正文仅显示前 2 MiB' : '';
          const encoding = response.non_utf8 ? ' · 非 UTF-8 内容已替换' : '';
          status.textContent = response.status + ' ' + (response.elapsed_ms) + ' ms' + note + encoding + ' · ' + response.url;
          status.title = status.textContent;
          setResponseTab(responseTab);
        } catch (error) {
          status.textContent = '请求失败：' + (error && error.message ? error.message : error);
          status.title = status.textContent;
        } finally {
          send.disabled = false;
          send.textContent = '发送';
        }
      }

      addMethodOptions();
      BODY_TYPES.forEach(([key, label]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'http-body-type' + (key === 'none' ? ' active' : '');
        button.dataset.type = key;
        button.textContent = label;
        button.addEventListener('click', () => showBodyType(key));
        bodyTypeButtons.appendChild(button);
      });
      panel.querySelectorAll('.http-tab[data-tab]').forEach(button => button.addEventListener('click', () => showTab(button.dataset.tab)));
      $('.js-add-param').addEventListener('click', () => makeRow(params, 'param'));
      $('.js-add-header').addEventListener('click', () => makeRow(headers, 'header'));
      $('.js-add-form').addEventListener('click', () => makeRow($('.js-form-rows'), 'form'));
      $('.js-add-urlencoded').addEventListener('click', () => makeRow($('.js-urlencoded-rows'), 'urlencoded'));
      methodToggle.addEventListener('click', () => toggleMethodMenu());
      methodToggle.addEventListener('keydown', event => {
        if (event.key === 'ArrowDown') { event.preventDefault(); toggleMethodMenu(true); }
      });
      panel.addEventListener('click', event => {
        if (!methodPicker.contains(event.target)) toggleMethodMenu(false);
      });
      $('.js-new').addEventListener('click', createNew);
      $('.js-root').addEventListener('click', () => { selectedFolder = ''; renderSaved(); });
      $('.js-folder-add').addEventListener('click', () => editFolder(null));
      $('.js-dialog-cancel').addEventListener('click', () => $('.js-folder-dialog').close());
      $('.js-save').addEventListener('click', saveRequest);
      $('.js-search').addEventListener('input', renderSaved);
      $('.js-auth-type').addEventListener('change', setAuthVisibility);
      $('.js-binary-file').addEventListener('change', event => {
        const file = event.target.files && event.target.files[0];
        $('.js-binary-name').textContent = file ? file.name + ' · ' + (file.size.toLocaleString() + ' B') : '未选择文件';
        $('.js-binary-name').dataset.fileName = file ? file.name : '';
      });
      $('.js-copy').addEventListener('click', event => copyText(output.value, event.currentTarget));
      $('.js-res-body').addEventListener('click', () => setResponseTab('body'));
      $('.js-res-headers').addEventListener('click', () => setResponseTab('headers'));
      send.addEventListener('click', sendRequest);
      panel.addEventListener('keydown', event => {
        if (event.ctrlKey && event.key === 'Enter') { event.preventDefault(); sendRequest(); }
      });
      method.addEventListener('change', updateCounts);
      fillRows(params, 'param');
      fillRows(headers, 'header');
      fillRows($('.js-form-rows'), 'form');
      fillRows($('.js-urlencoded-rows'), 'urlencoded');
      setAuthVisibility();
      updateCounts();
      renderSaved();
    }
  });
})();
