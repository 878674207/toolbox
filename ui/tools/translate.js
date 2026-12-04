/* 在工具箱内使用百度翻译网页。 */
(function () {
  'use strict';

  const TRANSLATE_URL = 'https://fanyi.baidu.com/mtpe-individual/transText';

  registerTool({
    id: 'baidu-translate',
    name: '百度翻译',
    icon: '译',
    mount(panel) {
      panel.classList.add('translate-panel');
      panel.innerHTML = `
        <div class="translate-toolbar">
          <div><h2>百度翻译</h2><p>翻译内容由百度提供，请保持网络连接。</p></div>
          <button type="button" class="btn js-reload">重新加载</button>
        </div>
        <div class="translate-viewport js-viewport">
          <iframe class="translate-frame js-frame" title="百度翻译" sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-downloads" allow="clipboard-read; clipboard-write" referrerpolicy="strict-origin-when-cross-origin"></iframe>
        </div>`;
      const frame = panel.querySelector('.js-frame');
      const viewport = panel.querySelector('.js-viewport');
      // 百度网页有最小宽度，按容器宽度缩放，保持输入与译文同时可见。
      function fitPage() {
        const width = viewport.clientWidth;
        if (!width) return;
        const scale = Math.min(1, width / 1200);
        frame.style.width = `${100 / scale}%`;
        frame.style.height = `${100 / scale}%`;
        frame.style.transform = `scale(${scale})`;
      }
      new ResizeObserver(fitPage).observe(viewport);
      fitPage();
      frame.src = TRANSLATE_URL;
      panel.querySelector('.js-reload').addEventListener('click', () => { frame.src = TRANSLATE_URL; });
    }
  });
})();
