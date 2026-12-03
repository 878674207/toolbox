/* 本地接口端到端测试：先以 WebView2 远程调试端口 9222 启动工具箱。 */
'use strict';
const assert = require('assert');
const http = require('http');

async function main() {
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => {
      if (req.url === '/large') {
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('x'.repeat(2 * 1024 * 1024 + 16));
      } else if (req.url === '/missing') {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('not found');
      } else {
        res.writeHead(req.method === 'POST' ? 201 : 200, { 'Content-Type': 'application/json', 'X-Test': 'response' });
        res.end(JSON.stringify({ method: req.method, path: req.url, header: req.headers['x-test'], body: Buffer.concat(chunks).toString() }));
      }
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = `http://127.0.0.1:${server.address().port}`;
  let ws;
  try {
    const targets = await (await fetch('http://127.0.0.1:9222/json/list')).json();
    const page = targets.find(target => target.type === 'page');
    assert(page, '未找到 WebView2 页面');
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.addEventListener('open', resolve); ws.addEventListener('error', reject); });
    let seq = 0;
    const pending = new Map();
    ws.addEventListener('message', event => {
      const msg = JSON.parse(event.data);
      if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    });
    function evaluate(expression) {
      return new Promise((resolve, reject) => {
        const id = ++seq;
        pending.set(id, msg => {
          if (msg.error || msg.result.exceptionDetails) reject(new Error(JSON.stringify(msg.error || msg.result.exceptionDetails)));
          else resolve(msg.result.result.value);
        });
        ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }));
      });
    }
    const invoke = request => evaluate(`tauriInvoke('send_http_request', { request: ${JSON.stringify(request)} })`);
    const get = await invoke({ method: 'GET', url: address + '/test?q=1', headers: [], body: '' });
    assert.strictEqual(get.status, 200);
    assert.strictEqual(JSON.parse(get.body).path, '/test?q=1');
    const post = await invoke({ method: 'POST', url: address + '/echo', headers: [['X-Test', 'hello: world'], ['Content-Type', 'application/json']], body: '{"a":1}' });
    assert.strictEqual(post.status, 201);
    assert.deepStrictEqual(JSON.parse(post.body), { method: 'POST', path: '/echo', header: 'hello: world', body: '{"a":1}' });
    assert(post.headers.some(([name, value]) => name === 'x-test' && value === 'response'));
    const missing = await invoke({ method: 'GET', url: address + '/missing', headers: [], body: '' });
    assert.strictEqual(missing.status, 404);
    assert.strictEqual(missing.body, 'not found');
    const large = await invoke({ method: 'GET', url: address + '/large', headers: [], body: '' });
    assert.strictEqual(large.body.length, 2 * 1024 * 1024);
    assert.strictEqual(large.truncated, true);
    const error = await evaluate(`tauriInvoke('send_http_request', { request: { method: 'GET', url: 'ftp://example.com', headers: [], body: '' } }).then(() => '', e => String(e))`);
    assert(error.includes('HTTP 和 HTTPS'));
    console.log('本地 GET、POST、请求头、响应头、404、响应大小限制和非法协议检查通过');
  } finally {
    if (ws) ws.close();
    server.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
