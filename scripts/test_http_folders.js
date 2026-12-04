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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'toolbox-folder-test-'));
  const chrome = spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--headless=new', '--disable-gpu', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    'http://127.0.0.1:' + server.address().port + '/index.html#http-client'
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
    assert(target, '未找到接口请求页面');
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve); socket.addEventListener('error', reject); });
    let sequence = 0;
    const pending = new Map();
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); }
    });
    function evaluate(expression) {
      return new Promise((resolve, reject) => {
        const id = ++sequence;
        pending.set(id, message => {
          if (message.error || message.result.exceptionDetails) reject(new Error(JSON.stringify(message.error || message.result.exceptionDetails)));
          else resolve(message.result.result.value);
        });
        socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }));
      });
    }
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await evaluate(`location.protocol === 'http:' && !!document.querySelector('.js-saved-list')`)) break;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    await evaluate(`localStorage.setItem('toolbox.http.saved.v1', JSON.stringify([{id:'legacy',name:'旧接口',method:'GET',url:'http://example.com',body:{}}])); location.reload();`);
    await new Promise(resolve => setTimeout(resolve, 500));
    assert.strictEqual(await evaluate(`document.querySelector('.http-saved-text strong').textContent`), '旧接口');
    await evaluate(`document.querySelector('.js-folder-add').click(); document.querySelector('.js-dialog-name').value='项目'; document.querySelector('.js-folder-dialog form').requestSubmit();`);
    await evaluate(`document.querySelector('.js-folder-add').click(); document.querySelector('.js-dialog-name').value='测试'; document.querySelector('.js-folder-dialog form').requestSubmit();`);
    assert.strictEqual(await evaluate(`document.querySelectorAll('.http-folder-row').length`), 2);
    await evaluate(`document.querySelector('.http-saved-item .http-tree-action').click(); document.querySelector('.js-dialog-folder').value=JSON.parse(localStorage.getItem('toolbox.http.folders.v1'))[1].id; document.querySelector('.js-folder-dialog form').requestSubmit();`);
    assert.strictEqual(await evaluate(`JSON.parse(localStorage.getItem('toolbox.http.saved.v1'))[0].folderId === JSON.parse(localStorage.getItem('toolbox.http.folders.v1'))[1].id`), true);
    await evaluate(`location.reload()`);
    await new Promise(resolve => setTimeout(resolve, 500));
    assert.strictEqual(await evaluate(`document.querySelectorAll('.http-folder-row').length`), 2);
    assert.strictEqual(await evaluate(`document.querySelector('.http-saved-text strong').textContent`), '旧接口');
    await evaluate(`document.querySelector('.js-search').value='旧接口'; document.querySelector('.js-search').dispatchEvent(new Event('input'));`);
    assert.strictEqual(await evaluate(`document.querySelectorAll('.http-folder-row').length`), 2);
    await evaluate(`window.confirm=()=>true; document.querySelector('.http-folder-row .http-folder-remove').click()`);
    assert.strictEqual(await evaluate(`JSON.parse(localStorage.getItem('toolbox.http.folders.v1')).length`), 2);
    console.log('旧接口兼容、多级目录、移动、重载、搜索和非空目录保护检查通过');
  } finally {
    if (socket) socket.close();
    chrome.kill();
    server.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
