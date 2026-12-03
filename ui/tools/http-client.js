/* 工具：轻量 HTTP 接口请求 */
(function () {
  'use strict';

  registerTool({
    id: 'http-client',
    name: '接口请求',
    icon: '⇄',
    mount(panel) {
      panel.classList.add('http-panel');
      panel.innerHTML = `
        <div class="tool-header">
          <h2>接口请求</h2>
          <p class="tool-desc">发送 HTTP / HTTPS 请求，查看响应状态、内容和请求耗时。</p>
        </div>
        <div class="http-request-line">
          <select class="text-input http-method js-method" aria-label="请求方法">
            <option>GET</option><option>POST</option><option>PUT</option><option>PATCH</option><option>DELETE</option>
          </select>
          <input class="text-input mono http-url js-url" type="url" placeholder="输入接口地址，例如 http://localhost:8080/api" aria-label="接口地址" spellcheck="false" />
          <button type="button" class="btn http-send js-send">发送</button>
        </div>
        <div class="io-block http-request-options">
          <div class="io-head">
            <span class="io-label">请求</span>
            <span class="io-meta">请求头每行一项，格式为 名称: 值</span>
            <div class="seg">
              <button type="button" class="seg-btn active js-req-headers">请求头</button>
              <button type="button" class="seg-btn js-req-body">请求体</button>
            </div>
          </div>
          <textarea class="io-area mono js-headers" aria-label="请求头" placeholder="Content-Type: application/json&#10;Authorization: Bearer ..." spellcheck="false"></textarea>
          <textarea class="io-area mono js-body" aria-label="请求体" placeholder="输入 JSON 或其他文本请求体" spellcheck="false" hidden></textarea>
        </div>
        <div class="io-block http-response">
          <div class="io-head">
            <span class="io-label">响应</span>
            <span class="io-meta js-status" role="status" aria-live="polite"></span>
            <div class="seg">
              <button type="button" class="seg-btn active js-res-body">正文</button>
              <button type="button" class="seg-btn js-res-headers">响应头</button>
            </div>
            <button type="button" class="btn btn-copy js-copy">复制</button>
          </div>
          <textarea class="io-area mono js-output" aria-label="响应内容" readonly placeholder="发送请求后显示响应结果"></textarea>
        </div>`;

      const method = panel.querySelector('.js-method');
      const url = panel.querySelector('.js-url');
      const headers = panel.querySelector('.js-headers');
      const body = panel.querySelector('.js-body');
      const output = panel.querySelector('.js-output');
      const status = panel.querySelector('.js-status');
      const send = panel.querySelector('.js-send');
      const reqHeaders = panel.querySelector('.js-req-headers');
      const reqBody = panel.querySelector('.js-req-body');
      const resBody = panel.querySelector('.js-res-body');
      const resHeaders = panel.querySelector('.js-res-headers');
      let resultBody = '';
      let resultHeaders = '';
      let responseTab = 'body';

      function showRequestTab(which) {
        headers.hidden = which !== 'headers';
        body.hidden = which !== 'body';
        reqHeaders.classList.toggle('active', which === 'headers');
        reqBody.classList.toggle('active', which === 'body');
      }
      function showResponseTab(which) {
        responseTab = which;
        resBody.classList.toggle('active', which === 'body');
        resHeaders.classList.toggle('active', which === 'headers');
        output.value = which === 'body' ? resultBody : resultHeaders;
      }
      reqHeaders.addEventListener('click', () => showRequestTab('headers'));
      reqBody.addEventListener('click', () => showRequestTab('body'));
      resBody.addEventListener('click', () => showResponseTab('body'));
      resHeaders.addEventListener('click', () => showResponseTab('headers'));
      panel.querySelector('.js-copy').addEventListener('click', e => copyText(output.value, e.currentTarget));

      async function sendRequest() {
        if (send.disabled) return;
        const address = url.value.trim();
        if (!address) { status.textContent = '请输入接口地址'; url.focus(); return; }
        const parsedHeaders = [];
        const lines = headers.value.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i].trim();
          if (!line) continue;
          const colon = line.indexOf(':');
          if (colon <= 0 || !line.slice(0, colon).trim()) {
            status.textContent = `第 ${i + 1} 行请求头格式错误，请使用 名称: 值`;
            showRequestTab('headers');
            headers.focus();
            return;
          }
          parsedHeaders.push([line.slice(0, colon).trim(), line.slice(colon + 1).trim()]);
        }
        send.disabled = true;
        send.textContent = '请求中…';
        status.textContent = '正在发送请求…';
        status.title = '';
        resultBody = '';
        resultHeaders = '';
        showResponseTab('body');
        try {
          const response = await tauriInvoke('send_http_request', {
            request: { method: method.value, url: address, headers: parsedHeaders, body: body.value }
          });
          resultBody = response.body;
          resultHeaders = response.headers.map(([name, value]) => `${name}: ${value}`).join('\n');
          const notes = [];
          if (response.truncated) notes.push('正文仅显示前 2 MiB');
          if (response.non_utf8) notes.push('非 UTF-8 内容已替换无法解码的字符');
          status.textContent = `状态 ${response.status} · ${response.elapsed_ms} ms${notes.length ? ' · ' + notes.join(' · ') : ''}`;
          status.title = status.textContent;
          showResponseTab(responseTab);
        } catch (err) {
          status.textContent = '请求失败：' + (err.message || err);
        } finally {
          send.disabled = false;
          send.textContent = '发送';
        }
      }
      send.addEventListener('click', sendRequest);
      panel.addEventListener('keydown', e => {
        if (e.ctrlKey && e.key === 'Enter') { e.preventDefault(); sendRequest(); }
      });
    }
  });
})();
