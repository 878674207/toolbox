'use strict';
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

async function main() {
  const root = path.resolve(__dirname, '../ui');
  const server = http.createServer((request, response) => {
    const file = path.resolve(root, '.' + new URL(request.url, 'http://localhost').pathname);
    if (!file.startsWith(root + path.sep)) { response.writeHead(403).end(); return; }
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
    fs.readFile(file, (error, content) => {
      if (error) { response.writeHead(404).end(); return; }
      response.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }).end(content);
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'toolbox-diff-test-'));
  const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--headless=new', '--disable-gpu', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    'http://127.0.0.1:' + server.address().port + '/index.html#text-diff'
  ], { stdio: 'ignore' });
  let socket;
  try {
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let attempt = 0; attempt < 100 && !fs.existsSync(portFile); attempt++) await new Promise(resolve => setTimeout(resolve, 100));
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    let target;
    for (let attempt = 0; attempt < 100 && !target; attempt++) {
      const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
      target = targets.find(item => item.type === 'page' && item.url.includes('/index.html'));
      if (!target) await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert(target, '未找到文本对比页面');
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
    let sequence = 0;
    const pending = new Map();
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); }
    });
    function command(method, params) {
      return new Promise((resolve, reject) => {
        const id = ++sequence;
        pending.set(id, message => {
          if (message.error || message.result.exceptionDetails) reject(new Error(JSON.stringify(message.error || message.result.exceptionDetails)));
          else resolve(message.result);
        });
        socket.send(JSON.stringify({ id, method, params }));
      });
    }
    async function evaluate(expression) {
      return (await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;
    }
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await evaluate(`location.protocol === 'http:' && !!document.querySelector('.js-edit-left')`)) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    await evaluate(`document.querySelector('.js-edit-left').value='a\\nold 123\\nend'; document.querySelector('.js-edit-right').value='a\\nnew 124\\nend'; document.querySelector('.js-edit-right').dispatchEvent(new Event('input'));`);
    await new Promise(resolve => setTimeout(resolve, 350));
    assert.match(await evaluate(`document.querySelector('.js-diff-summary').textContent`), /左侧 1 行不同/);
    assert.strictEqual(await evaluate(`document.querySelectorAll('.js-mirror-left .diff-removed').length`), 1);
    assert.strictEqual(await evaluate(`document.querySelectorAll('.js-mirror-right .diff-added').length`), 1);
    assert.strictEqual(await evaluate(`document.querySelector('.js-mirror-left .diff-character').textContent`), 'old');
    if (process.env.TOOLBOX_DIFF_SCREENSHOT) {
      const screenshot = await command('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(process.env.TOOLBOX_DIFF_SCREENSHOT, Buffer.from(screenshot.data, 'base64'));
    }
    await evaluate(`document.querySelector('.js-diff-only').click()`);
    assert.strictEqual(await evaluate(`document.querySelectorAll('.diff-only-row').length`), 1);
    assert.strictEqual(await evaluate(`document.querySelector('.js-only-view').hidden`), false);
    await evaluate(`document.querySelector('.js-diff-next').click()`);
    assert.match(await evaluate(`document.querySelector('.js-diff-summary').textContent`), /差异 1 \/ 1/);
    await evaluate(`document.querySelector('.js-diff-all').click(); document.querySelector('.js-diff-swap').click()`);
    assert.strictEqual(await evaluate(`document.querySelector('.js-edit-left').value`), 'a\nnew 124\nend');
    await evaluate(`document.querySelector('.js-diff-clear').click()`);
    assert.strictEqual(await evaluate(`document.querySelector('.js-edit-left').value + document.querySelector('.js-edit-right').value`), '');
    await evaluate(`const fileInput = document.querySelector('.js-file-input-left'); const files = new DataTransfer(); files.items.add(new File(['测试文件\\n第二行'], 'sample.txt', {type:'text/plain'})); fileInput.files = files.files; fileInput.dispatchEvent(new Event('change'));`);
    await new Promise(resolve => setTimeout(resolve, 150));
    assert.strictEqual(await evaluate(`document.querySelector('.js-edit-left').value`), '测试文件\n第二行');
    assert.strictEqual(await evaluate(`document.querySelector('.js-file-left').textContent`), 'sample.txt');
    console.log('直接编辑、自动比较、字符高亮、差异视图、跳转、交换和清空检查通过');
  } finally {
    if (socket) socket.close();
    chrome.kill();
    server.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
