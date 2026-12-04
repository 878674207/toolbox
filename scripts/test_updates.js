/* 版本提示和设置行为测试：使用模拟的原生发布页检查，不访问网络 */
const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const source = fs.readFileSync(require('path').join(__dirname, '../ui/updates.js'), 'utf8');
const settingsSource = fs.readFileSync(require('path').join(__dirname, '../ui/tools/settings.js'), 'utf8');

async function scenario({ current = '0.2.0', latest = 'v0.3.0', cached, failure = false, nativeError } = {}) {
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
      if (cmd === 'check_latest_release') {
        calls++;
        if (nativeError) throw nativeError;
        if (failure) throw new Error('offline');
        return latest;
      }
    },
    fetch: () => { throw new Error('版本检查不应调用浏览器 fetch 或 GitHub API'); },
    setInterval: callback => { tick = callback; },
    Date: FakeDate
  };
  vm.runInNewContext(source, context);
  await handlers.DOMContentLoaded();
  await new Promise(resolve => setImmediate(resolve));
  return { notice, handlers, updates: context.window.toolboxUpdates, get calls() { return calls; }, get opened() { return opened; },
    get cache() { return JSON.parse(stored); }, tick: () => tick(), advance: ms => { now += ms; } };
}

async function settingsScenario({ result, error } = {}) {
  const nodes = {};
  function element() {
    return { hidden: false, disabled: false, textContent: '', handlers: {}, classList: { add() {}, remove() {}, toggle() {} },
      addEventListener(name, callback) { this.handlers[name] = callback; } };
  }
  const panel = element();
  panel.querySelector = selector => nodes[selector] ||= element();
  let opened = false;
  const context = {
    window: { addEventListener() {}, toolboxUpdates: {
      async check() { if (error) throw error; return result; },
      async openRelease() { opened = true; }
    } },
    document: { createElement: () => panel, getElementById: () => element() },
    localStorage: { getItem: () => null },
    __registry: [],
    hiddenTools: () => new Set(),
    orderedTools: () => [],
    tauriInvoke: async cmd => cmd === 'get_app_version' ? '0.3.0' : false
  };
  vm.runInNewContext(settingsSource, context);
  context.window.__initSettingsEntry({ appendChild() {} });
  await nodes['.js-check-update'].handlers.click();
  return { nodes, get opened() { return opened; } };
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

  const invalid = await scenario({ latest: 'untagged-123' });
  await assert.rejects(invalid.updates.check(), /未能识别/);
  const nativeFailure = await scenario({ nativeError: '连接 GitHub 发布页超时' });
  await assert.rejects(nativeFailure.updates.check(), error => error === '连接 GitHub 发布页超时');

  const available = await settingsScenario({ result: { newer: true, latest: 'v0.4.0' } });
  assert.match(available.nodes['.js-update-hint'].textContent, /发现新版本 v0\.4\.0/);
  assert.strictEqual(available.nodes['.js-download-update'].hidden, false);
  const latest = await settingsScenario({ result: { newer: false, latest: 'v0.4.0' } });
  assert.match(latest.nodes['.js-update-hint'].textContent, /当前已是最新版本/);
  assert.strictEqual(latest.nodes['.js-download-update'].hidden, true);
  for (const error of ['GitHub 暂时限制访问（HTTP 403）', new Error('连接 GitHub 发布页超时')]) {
    const failed = await settingsScenario({ error });
    assert.strictEqual(failed.nodes['.js-update-hint'].textContent, '检查失败：' + (error.message || error));
    assert.strictEqual(failed.nodes['.js-check-update'].disabled, false);
    assert.strictEqual(failed.nodes['.js-download-update'].textContent, '打开发布页');
    assert.strictEqual(failed.nodes['.js-download-update'].hidden, false);
    await failed.nodes['.js-download-update'].handlers.click();
    assert.strictEqual(failed.opened, true);
  }
  console.log('原生版本检查、版本比较、缓存、离线重试和设置页错误提示测试通过');
})().catch(error => { console.error(error); process.exitCode = 1; });
