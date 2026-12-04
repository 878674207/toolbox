/* 版本提示行为测试：使用模拟的 GitHub 和 Tauri API，不访问网络 */
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const source = fs.readFileSync(require('path').join(__dirname, '../ui/updates.js'), 'utf8');

async function scenario({ current = '0.2.0', latest = 'v0.3.0', cached, failure = false } = {}) {
  const handlers = {};
  const notice = {
    hidden: true,
    textContent: '',
    addEventListener: (name, callback) => { handlers[name] = callback; }
  };
  let calls = 0;
  let opened = '';
  let stored = cached ? JSON.stringify(cached) : null;
  let tick;
  let now = 10_000_000;
  class FakeDate extends Date { static now() { return now; } }
  const context = {
    window: { __TAURI__: {}, addEventListener: (name, callback) => { handlers[name] = callback; } },
    document: { getElementById: () => notice },
    localStorage: { getItem: () => stored, setItem: (_key, value) => { stored = value; } },
    tauriInvoke: async (cmd, args) => {
      if (cmd === 'get_app_version') return current;
      if (cmd === 'open_url') opened = args.url;
    },
    fetch: async () => {
      calls++;
      if (failure) throw new Error('offline');
      return { ok: true, json: async () => ({ tag_name: latest }) };
    },
    AbortController,
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: callback => { tick = callback; },
    Date: FakeDate
  };
  vm.runInNewContext(source, context);
  await handlers.DOMContentLoaded();
  await new Promise(resolve => setImmediate(resolve));
  return { notice, handlers, updates: context.window.toolboxUpdates, get calls() { return calls; }, get opened() { return opened; },
    get cache() { return JSON.parse(stored); }, tick: () => tick(), advance: ms => { now += ms; } };
}

(async () => {
  const update = await scenario();
  assert.strictEqual(update.notice.hidden, false);
  assert.match(update.notice.textContent, /v0\.3\.0/);
  update.handlers.click();
  assert.strictEqual(update.opened, 'https://github.com/878674207/toolbox/releases/latest');

  for (const latest of ['v0.2.0', 'v0.1.9', 'v0.3.0-beta']) {
    const s = await scenario({ latest });
    assert.strictEqual(s.notice.hidden, true, latest);
  }
  const numeric = await scenario({ current: '0.9.0', latest: 'v0.10.0' });
  assert.strictEqual(numeric.notice.hidden, false);

  const cached = await scenario({ cached: { latest: 'v0.3.0', checkedAt: 9_999_999, success: true } });
  assert.strictEqual(cached.notice.hidden, false);
  assert.strictEqual(cached.calls, 0);
  const manual = await cached.updates.check();
  assert.strictEqual(cached.calls, 1);
  assert.strictEqual(manual.latest, 'v0.3.0');
  assert.strictEqual(manual.newer, true);
  const upgraded = await scenario({ current: '0.3.0', cached: { latest: 'v0.3.0', checkedAt: 9_999_999, success: true } });
  assert.strictEqual(upgraded.notice.hidden, true);

  const offline = await scenario({ failure: true });
  assert.strictEqual(offline.notice.hidden, true);
  assert.strictEqual(offline.cache.success, false);
  await offline.tick();
  assert.strictEqual(offline.calls, 1);
  await assert.rejects(offline.updates.check(), /offline/);
  assert.strictEqual(offline.calls, 2);
  offline.advance(60 * 60 * 1000);
  await offline.tick();
  assert.strictEqual(offline.calls, 3);
  console.log('更新提示、版本比较、缓存、点击和离线重试测试通过');
})().catch(error => { console.error(error); process.exitCode = 1; });
