(function () {
  'use strict';

  registerTool({
    id: 'text-diff',
    name: '文本对比',
    icon: '≠',
    mount(panel) {
      panel.classList.add('diff-panel');
      panel.innerHTML = `
        <div class="diff-toolbar">
          <div class="diff-tool-title"><h2>文本对比</h2><span class="js-diff-summary" role="status" aria-live="polite">在左右两侧输入或打开文本</span></div>
          <div class="diff-toolbar-actions">
            <div class="seg"><button type="button" class="seg-btn active js-diff-all">全部</button><button type="button" class="seg-btn js-diff-only">差异</button></div>
            <button type="button" class="btn js-diff-prev" title="上一处差异">↑ 上一处</button><button type="button" class="btn js-diff-next" title="下一处差异">↓ 下一处</button>
            <button type="button" class="btn js-diff-swap">⇄ 交换</button><button type="button" class="btn js-diff-clear">清空</button>
          </div>
        </div>
        <div class="diff-workspace">
          <section class="diff-side js-side-left">
            <div class="diff-side-head"><strong>左侧文本</strong><span class="diff-file-name js-file-left">直接输入或粘贴</span><label class="btn btn-sm diff-open-file">打开文件<input type="file" class="js-file-input-left" accept=".txt,.json,.xml,.csv,.js,.ts,.md,.log,.sql,.yaml,.yml,.html,.css,.ini,.conf,.java,.rs,.py,.sh,.properties,text/*,application/json,application/xml" /></label></div>
            <div class="diff-editor"><div class="diff-gutter js-gutter-left" aria-hidden="true"></div><div class="diff-editor-body"><div class="diff-mirror js-mirror-left" aria-hidden="true"></div><textarea class="diff-edit js-edit-left" aria-label="左侧文本" spellcheck="false" wrap="off" placeholder="在这里输入或粘贴文本…"></textarea></div></div>
          </section>
          <section class="diff-side js-side-right">
            <div class="diff-side-head"><strong>右侧文本</strong><span class="diff-file-name js-file-right">直接输入或粘贴</span><label class="btn btn-sm diff-open-file">打开文件<input type="file" class="js-file-input-right" accept=".txt,.json,.xml,.csv,.js,.ts,.md,.log,.sql,.yaml,.yml,.html,.css,.ini,.conf,.java,.rs,.py,.sh,.properties,text/*,application/json,application/xml" /></label></div>
            <div class="diff-editor"><div class="diff-gutter js-gutter-right" aria-hidden="true"></div><div class="diff-editor-body"><div class="diff-mirror js-mirror-right" aria-hidden="true"></div><textarea class="diff-edit js-edit-right" aria-label="右侧文本" spellcheck="false" wrap="off" placeholder="在这里输入或粘贴文本…"></textarea></div></div>
          </section>
          <div class="diff-only-view js-only-view" hidden></div>
        </div>
        <div class="diff-footer"><span><i class="diff-key diff-key-removed"></i>左侧有差异</span><span><i class="diff-key diff-key-added"></i>右侧有差异</span><span class="diff-footer-note">编辑后自动对比 · 点击“差异”查看对齐结果</span></div>`;

      const $ = selector => panel.querySelector(selector);
      const editors = { left: $('.js-edit-left'), right: $('.js-edit-right') };
      const mirrors = { left: $('.js-mirror-left'), right: $('.js-mirror-right') };
      const gutters = { left: $('.js-gutter-left'), right: $('.js-gutter-right') };
      const summary = $('.js-diff-summary');
      const onlyView = $('.js-only-view');
      const sides = { left: $('.js-side-left'), right: $('.js-side-right') };
      let rows = [];
      let differences = [];
      let currentDifference = -1;
      let timer;
      let syncing = false;
      let onlyDifferences = false;

      function textLines(value) {
        return value.replace(/\r\n?/g, '\n').split('\n');
      }
      function lineParts(text, segments) {
        const content = document.createElement('span');
        content.className = 'diff-line-text';
        (segments || [{ text, changed: false }]).forEach(segment => {
          const part = document.createElement('span');
          if (segment.changed) part.className = 'diff-character';
          part.textContent = segment.text;
          content.appendChild(part);
        });
        if (!text) content.appendChild(document.createTextNode('\u200b'));
        return content;
      }
      function renderEditor(side, annotations) {
        const values = textLines(editors[side].value);
        const lineFragment = document.createDocumentFragment();
        const numberFragment = document.createDocumentFragment();
        values.forEach((value, index) => {
          const detail = annotations.get(index + 1);
          const line = document.createElement('div');
          line.className = 'diff-editor-line' + (detail ? ' diff-' + detail.type : '');
          line.appendChild(lineParts(value, detail && detail.parts));
          lineFragment.appendChild(line);
          const number = document.createElement('div');
          number.className = 'diff-gutter-line' + (detail ? ' diff-gutter-changed' : '');
          number.textContent = index + 1;
          numberFragment.appendChild(number);
        });
        mirrors[side].replaceChildren(lineFragment);
        gutters[side].replaceChildren(numberFragment);
        mirrors[side].scrollTop = editors[side].scrollTop;
        mirrors[side].scrollLeft = editors[side].scrollLeft;
        gutters[side].scrollTop = editors[side].scrollTop;
      }
      function makeAlignedCell(line, side, segments) {
        const cell = document.createElement('div');
        cell.className = 'diff-only-cell ' + (line ? 'diff-' + line.type : 'diff-blank');
        const number = document.createElement('span'); number.className = 'diff-number'; number.textContent = line ? line[side] || '' : '';
        const text = lineParts(line ? line.text : '', segments);
        cell.append(number, text);
        return cell;
      }
      function renderOnly() {
        const fragment = document.createDocumentFragment();
        const heading = document.createElement('div');
        heading.className = 'diff-only-heading';
        heading.innerHTML = '<span>左侧文本</span><span>右侧文本</span>';
        fragment.appendChild(heading);
        differences.forEach((pair, index) => {
          const row = document.createElement('div'); row.className = 'diff-only-row'; row.dataset.index = index;
          const chars = pair.left && pair.right ? window.diffLines.characters(pair.left.text, pair.right.text) : null;
          row.append(makeAlignedCell(pair.left, 'left', chars && chars.left), makeAlignedCell(pair.right, 'right', chars && chars.right));
          fragment.appendChild(row);
        });
        if (!differences.length) {
          const empty = document.createElement('div'); empty.className = 'diff-empty'; empty.textContent = '没有差异'; fragment.appendChild(empty);
        }
        onlyView.replaceChildren(fragment);
      }
      function compare() {
        clearTimeout(timer);
        const annotations = { left: new Map(), right: new Map() };
        try {
          const lines = window.diffLines(editors.left.value, editors.right.value);
          rows = window.diffLines.align(lines);
          differences = rows.filter(row => !row.left || !row.right || row.left.type !== 'same');
          let added = 0; let removed = 0;
          rows.forEach(row => {
            if (row.left && row.left.type === 'removed') removed++;
            if (row.right && row.right.type === 'added') added++;
            if (row.left && row.left.type === 'same') return;
            const chars = row.left && row.right ? window.diffLines.characters(row.left.text, row.right.text) : null;
            if (row.left) annotations.left.set(row.left.left, { type: 'removed', parts: chars && chars.left });
            if (row.right) annotations.right.set(row.right.right, { type: 'added', parts: chars && chars.right });
          });
          summary.textContent = !editors.left.value && !editors.right.value ? '在左右两侧输入或打开文本' : differences.length ? '左侧 ' + removed + ' 行不同 · 右侧 ' + added + ' 行不同' : '两侧文本相同';
          currentDifference = -1;
          renderEditor('left', annotations.left); renderEditor('right', annotations.right);
          if (onlyDifferences) renderOnly();
          $('.js-diff-prev').disabled = !differences.length; $('.js-diff-next').disabled = !differences.length;
        } catch (error) {
          rows = []; differences = []; currentDifference = -1;
          summary.textContent = error.message || '对比失败';
          renderEditor('left', annotations.left); renderEditor('right', annotations.right);
          if (onlyDifferences) { onlyView.replaceChildren(); const message = document.createElement('div'); message.className = 'diff-empty'; message.textContent = '文本过大，无法显示差异'; onlyView.appendChild(message); }
          $('.js-diff-prev').disabled = true; $('.js-diff-next').disabled = true;
        }
      }
      function switchView(only) {
        clearTimeout(timer); compare();
        onlyDifferences = only;
        sides.left.hidden = only; sides.right.hidden = only; onlyView.hidden = !only;
        $('.js-diff-all').classList.toggle('active', !only);
        $('.js-diff-only').classList.toggle('active', only);
        if (only) renderOnly();
      }
      function navigate(direction) {
        clearTimeout(timer);
        if (!differences.length) return;
        currentDifference = (currentDifference + direction + differences.length) % differences.length;
        const row = differences[currentDifference];
        if (onlyDifferences) {
          onlyView.querySelectorAll('.diff-only-row').forEach(element => element.classList.toggle('current', Number(element.dataset.index) === currentDifference));
          const target = onlyView.querySelector('.diff-only-row.current');
          if (target) target.scrollIntoView({ block: 'nearest' });
        } else {
          ['left', 'right'].forEach(side => {
            const line = row[side];
            if (!line) return;
            const target = mirrors[side].children[line[side] - 1];
            if (target) editors[side].scrollTop = Math.max(0, target.offsetTop - editors[side].clientHeight / 3);
          });
        }
        summary.textContent = '差异 ' + (currentDifference + 1) + ' / ' + differences.length;
      }
      ['left', 'right'].forEach(side => {
        const other = side === 'left' ? 'right' : 'left';
        editors[side].addEventListener('input', () => {
          renderEditor(side, new Map());
          summary.textContent = '正在比较…';
          clearTimeout(timer); timer = setTimeout(compare, 200);
        });
        editors[side].addEventListener('scroll', () => {
          mirrors[side].scrollTop = editors[side].scrollTop;
          mirrors[side].scrollLeft = editors[side].scrollLeft;
          gutters[side].scrollTop = editors[side].scrollTop;
          if (!syncing) { syncing = true; editors[other].scrollTop = editors[side].scrollTop; syncing = false; }
        });
        $('.js-file-input-' + side).addEventListener('change', async event => {
          const file = event.target.files && event.target.files[0];
          if (!file) return;
          try {
            editors[side].value = await file.text();
            $('.js-file-' + side).textContent = file.name;
            $('.js-file-' + side).title = file.name;
            compare();
          } catch (_) { summary.textContent = '读取文件失败，请重试'; }
          event.target.value = '';
        });
      });
      $('.js-diff-all').addEventListener('click', () => switchView(false));
      $('.js-diff-only').addEventListener('click', () => switchView(true));
      $('.js-diff-prev').addEventListener('click', () => navigate(-1));
      $('.js-diff-next').addEventListener('click', () => navigate(1));
      $('.js-diff-swap').addEventListener('click', () => {
        const text = editors.left.value; editors.left.value = editors.right.value; editors.right.value = text;
        const leftName = $('.js-file-left').textContent; $('.js-file-left').textContent = $('.js-file-right').textContent; $('.js-file-right').textContent = leftName;
        compare();
      });
      $('.js-diff-clear').addEventListener('click', () => {
        editors.left.value = ''; editors.right.value = '';
        $('.js-file-left').textContent = '直接输入或粘贴'; $('.js-file-right').textContent = '直接输入或粘贴';
        switchView(false); editors.left.focus();
      });
      compare();
    }
  });
})();
