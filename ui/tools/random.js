/* 工具：生成随机字符串 */
(function () {
  'use strict';

  const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const MAX_LENGTH = 4096;
  const PRESETS = [8, 16, 32, 64];

  registerTool({
    id: 'random-string',
    name: '随机字符串',
    icon: '🎲',
    mount(panel) {
      panel.innerHTML = `
        <div class="tool-header">
          <h2>随机字符串</h2>
          <p class="tool-desc">使用密码学安全随机源生成字母与数字组合字符串。</p>
        </div>

        <div class="card">
          <div class="card-head">
            <h3>生成配置</h3>
            <span class="io-meta js-status" role="status" aria-live="polite">支持 1～4096 位</span>
          </div>
          <div class="random-controls">
            <label class="random-len-field" for="random-length">
              <span>长度</span>
              <input id="random-length" class="text-input mono js-length" type="number" min="1" max="4096" step="1" value="16" />
            </label>
            <div class="random-presets js-presets" role="group" aria-label="快捷长度"></div>
            <button type="button" class="btn btn-primary js-generate">${UI_ICONS.refresh}<span>重新生成</span></button>
          </div>
        </div>

        <div class="card io-card random-output-card">
          <div class="io-head">
            <span class="io-label">生成结果</span>
            <span class="io-meta"></span>
            <button type="button" class="btn btn-primary btn-sm btn-copy js-copy">${UI_ICONS.copy}<span>复制</span></button>
          </div>
          <textarea class="io-area io-area-flush mono js-output" rows="5" readonly aria-label="生成结果"></textarea>
        </div>`;

      const length = panel.querySelector('.js-length');
      const output = panel.querySelector('.js-output');
      const status = panel.querySelector('.js-status');
      const presetsBox = panel.querySelector('.js-presets');

      function syncPresets() {
        const cur = Number(length.value);
        presetsBox.querySelectorAll('.preset-pill').forEach(b => {
          b.classList.toggle('active', Number(b.dataset.len) === cur);
        });
      }

      PRESETS.forEach(n => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'preset-pill';
        btn.dataset.len = String(n);
        btn.textContent = `${n} 位`;
        btn.addEventListener('click', () => {
          length.value = String(n);
          generate();
        });
        presetsBox.appendChild(btn);
      });

      function generate() {
        syncPresets();
        const n = Number(length.value);
        if (!length.value || !Number.isInteger(n) || n < 1 || n > MAX_LENGTH) {
          status.textContent = '请输入 1～4096 之间的整数';
          status.classList.add('err');
          return;
        }
        status.classList.remove('err');
        if (!window.crypto || !window.crypto.getRandomValues) {
          status.textContent = '无法获取随机数据，请在工具箱中使用。';
          return;
        }
        let result = '';
        while (result.length < n) {
          const bytes = new Uint8Array(n - result.length);
          window.crypto.getRandomValues(bytes);
          for (const byte of bytes) {
            if (byte < 248) result += CHARS[byte % CHARS.length];
          }
        }
        output.value = result;
        status.textContent = `已生成 ${n} 位随机字符串`;
      }

      length.addEventListener('input', syncPresets);
      panel.querySelector('.js-generate').addEventListener('click', generate);
      panel.querySelector('.js-copy').addEventListener('click', e => copyText(output.value, e.currentTarget));
      generate();
    }
  });
})();
