/* 工具：生成随机字符串 */
(function () {
  'use strict';

  const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const MAX_LENGTH = 4096;

  registerTool({
    id: 'random-string',
    name: '随机字符串',
    icon: '🎲',
    mount(panel) {
      panel.innerHTML = `
        <div class="tool-header">
          <h2>随机字符串</h2>
          <p class="tool-desc">生成由英文字母和数字组成的随机字符串。</p>
        </div>
        <div class="io-block">
          <div class="io-head"><label class="io-label" for="random-length">字符串长度</label></div>
          <input id="random-length" class="text-input js-length" type="number" min="1" max="4096" step="1" value="16" />
          <div class="hint js-status" role="status" aria-live="polite">支持 1～4096 位，默认 16 位。</div>
          <button type="button" class="btn js-generate">生成</button>
        </div>
        <div class="io-block">
          <div class="io-head">
            <span class="io-label">生成结果</span>
            <span class="io-meta"></span>
            <button type="button" class="btn btn-copy js-copy">复制</button>
          </div>
          <textarea class="io-area mono js-output" rows="5" readonly aria-label="生成结果"></textarea>
        </div>`;

      const length = panel.querySelector('.js-length');
      const output = panel.querySelector('.js-output');
      const status = panel.querySelector('.js-status');

      function generate() {
        const n = Number(length.value);
        if (!length.value || !Number.isInteger(n) || n < 1 || n > MAX_LENGTH) {
          status.textContent = '请输入 1～4096 之间的整数。';
          return;
        }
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
        status.textContent = `已生成 ${n} 位随机字符串。`;
      }

      panel.querySelector('.js-generate').addEventListener('click', generate);
      panel.querySelector('.js-copy').addEventListener('click', e => copyText(output.value, e.currentTarget));
      generate();
    }
  });
})();
